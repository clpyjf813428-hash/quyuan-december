"""Small static GLB 2.0 utilities. Source buffers are mapped read-only."""
import os, math, copy, hashlib, json, struct, mmap
from pathlib import Path
for var in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS','NUMEXPR_NUM_THREADS'):
    os.environ[var]='1'
import numpy as np

TYPES={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
DIMS={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def check(ok,message):
    if not ok: raise ValueError(message)

def digest(f):
    h=hashlib.sha256()
    with open(f,'rb') as fp:
        for chunk in iter(lambda:fp.read(1024**2),b''): h.update(chunk)
    return h.hexdigest()

def matrix(node):
    """glTF local transform expressed as a 4 x 4 column-vector matrix."""
    if 'matrix' in node: return np.array(node['matrix']).reshape((4,4)).T.copy()
    x,y,z,w=node.get('rotation',(0.,0.,0.,1.))
    R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    a=np.eye(4)
    a[:3,:3]=R*np.asarray(node.get('scale',[1,1,1]))
    a[:3,3]=node.get('translation',[0,0,0])
    return a

def local(cx,cy,deg):
    """glTF world [east,up,-north] -> local [east,north,up]."""
    a=math.radians(deg); c,s=math.cos(a),math.sin(a)
    return np.array([[c,0.,-s,-cx*c-cy*s],[-s,0.,-c,cx*s-cy*c],[0.,1.,0.,0.],[0.,0.,0.,1.]])

def apply(t,x):
    return np.asarray(x)@t[:3,:3].T+t[:3,3]

class Document:
    def __init__(self,path):
        self.path=Path(path)
        self.data=None
        with self.path.open('rb') as f:
            magic,ver,total,js,tag=struct.unpack('<4sIII4s',f.read(20))
            check((magic,ver,tag)==(b'glTF',2,b'JSON') and self.path.stat().st_size==total, f'Invalid or incomplete GLB {path}')
            self.g=json.loads(f.read(js))
            size,tag=struct.unpack('<I4s',f.read(8))
            self.offset=28+js
            check(tag==b'BIN\0' and self.offset+size==total,'Expected one embedded buffer')
            self.data=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
        try:
            g=self.g
            check(len(g['buffers'])==1 and 'uri' not in g['buffers'][0] and 0<=size-g['buffers'][0]['byteLength']<=3,'Buffer length')
            self.bin_size=g['buffers'][0]['byteLength']
            for idx,bv in enumerate(g.get('bufferViews',[])):
                check(bv.get('buffer',0)==0,f'Unsupported buffer index in bufferView {idx}')
                bv_off=bv.get('byteOffset',0);bv_len=bv.get('byteLength',-1)
                check(isinstance(bv_off,int) and isinstance(bv_len,int) and bv_off>=0 and bv_len>=0 and bv_off+bv_len<=self.bin_size and self.offset+bv_off+bv_len<=len(self.data),f'bufferView {idx} out of bounds')
            check(len(g['scenes'])==1 and not any(g.get(k) for k in ('animations','skins','cameras','extensions')),'Expected one static mesh scene')
            self.roots=g['scenes'][0]['nodes']; self.nodes=g['nodes'];self.patches={}
            self.world={};self.parent={}
            def walk(i,t,p=None):
                check(i not in self.world,f'Cycle or repeated child {i}')
                self.parent[i]=p
                n=self.nodes[i]
                self.world[i]=tt=t@matrix(n)
                for j in n.get('children',[]):walk(j,tt,i)
            for i in self.roots:walk(i,np.eye(4))
            self.ids={self.nodes[i]['name']:i for i in self.roots}
        except Exception:
            self.close()
            raise

    def close(self):
        if self.data is not None and not self.data.closed:
            try:
                self.data.close()
            except BufferError:
                pass
    def __enter__(self):return self
    def __exit__(self,*exc):self.close()
    def __del__(self):self.close()

    def mesh(self,i):return self.g['meshes'][self.nodes[i]['mesh']]
    def prims(self,i):return self.mesh(i)['primitives']
    def arr(self,i):
        if i in self.patches:return self.patches[i]
        a=self.g['accessors'][i]; view=self.g['bufferViews'][a['bufferView']]
        check('sparse' not in a and 'byteStride' not in view and not a.get('byteOffset',0),'Expected tightly packed accessors')
        bv_off=view.get('byteOffset',0);bv_len=view['byteLength']
        check(bv_off>=0 and bv_len>=0 and bv_off+bv_len<=self.bin_size and self.offset+bv_off+bv_len<=len(self.data),'bufferView out of bounds')
        count=a['count']; dim=DIMS[a['type']]
        dtype=np.dtype(TYPES[a['componentType']])
        check(bv_len>=count*dim*dtype.itemsize,'Accessor runs beyond end of view')
        shape=(count,dim) if dim>1 else (count,)
        return np.ndarray(shape,dtype,buffer=self.data,offset=self.offset+bv_off)
    def override(self,idx,x):
        a=self.g['accessors'][idx]
        self.patches[idx]=x=np.ascontiguousarray(x,dtype=TYPES[a['componentType']])
        a['count']=len(x)
        if 'min' in a:a['min']=np.atleast_1d(x.min(axis=0)).tolist()
        if 'max' in a:a['max']=np.atleast_1d(x.max(axis=0)).tolist()
    def clip(self,prim,keep):
        idx=prim['indices']
        sel=self.arr(idx).reshape(-1,3)[keep].ravel()
        if not sel.size:return False
        used,ix=np.unique(sel,return_inverse=True)
        self.override(idx,ix)
        for a in prim['attributes'].values():self.override(a,self.arr(a)[used])
        return True


class Writer:
    """Copy only reachable resources. Stream each view directly from its source."""
    keys=('nodes','meshes','materials','textures','samplers','images','accessors','bufferViews')
    def __init__(self,base):
        self.g={k:[] for k in self.keys}
        asset=copy.deepcopy(base.g['asset'])
        asset['generator']='QFNU Rizhao / exterior assembly (static glTF 2.0)'
        scene=copy.deepcopy(base.g['scenes'][0]);scene['nodes']=[]
        self.g.update(asset=asset,scenes=[scene],scene=0)
        self.cache={};self.imgs={};self.reused=0;self.parts=[];self.size=0;self.ext=set();self.required=set()
    def add(self,kind,obj):
        xs=self.g[kind]; xs.append(obj);return len(xs)-1
    def chunk(self,b,src,offset,size):
        with memoryview(src) as mv:
            src_len=mv.nbytes
        check(isinstance(offset,int) and isinstance(size,int) and offset>=0 and size>=0 and offset+size<=src_len,f'bufferView slice out of bounds: offset={offset}, size={size}, source={src_len}')
        offset0=self.size; n=(size+3)&~3
        self.parts.append((src,offset,size,n-size));self.size+=n
        return self.add('bufferViews',dict(b,byteOffset=offset0,byteLength=size,buffer=0))
    def data(self,x,ispos=False,index=False):
        x=np.ascontiguousarray(x,dtype='<u4' if index else '<f4')
        typ='SCALAR' if x.ndim==1 else 'VEC'+str(x.shape[1])
        v=self.chunk(dict(target=34963 if index else 34962),x,0,x.nbytes)
        obj=dict(bufferView=v,count=len(x),componentType=5125 if index else 5126,type=typ)
        if ispos:obj.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        return self.add('accessors',obj)
    def get(self,d,k,i):
        key=(d,k,i)
        if key in self.cache:return self.cache[key]
        obj=copy.deepcopy(d.g[k][i])
        def number(z,t,field):
            if field in z:z[field]=self.get(d,t,z[field])
        def textures(o):
            if not isinstance(o,dict):return
            for ex in o.get("extensions",{}):
                check(ex.startswith("KHR_materials_") or ex=="KHR_texture_transform","Unexpected extension "+ex)
                self.ext.add(ex)
                if ex in d.g.get("extensionsRequired",[]):self.required.add(ex)
            for name,value in o.items():
                if name.endswith('Texture') and isinstance(value,dict):
                    number(value,'textures','index')
                    textures(value)
                elif name!='extras':textures(value)
        if k=='meshes':
            for p in obj['primitives']:
                check(not p.get('extensions') and not p.get('targets') and p.get('mode',4)==4,'Mesh compression, morphs and non-triangles are unsupported')
                number(p,'materials','material');number(p,'accessors','indices')
                for field in p['attributes']:number(p['attributes'],'accessors',field)
        elif k=='materials':
            textures(obj)

        elif k=='textures':
            check('extensions' not in obj,'Unexpected texture extension')
            number(obj,'images','source');number(obj,'samplers','sampler')
        elif k=='images':
            check('uri' not in obj and 'bufferView' in obj,'External image')
            bv=d.g['bufferViews'][obj['bufferView']]
            bv_off=bv.get('byteOffset',0)
            length=bv['byteLength']
            check(bv_off>=0 and length>=0 and bv_off+length<=d.bin_size and d.offset+bv_off+length<=len(d.data),'Image bufferView out of bounds')
            start=d.offset+bv_off
            with memoryview(d.data) as mv:
                fingerprint=(obj['mimeType'],hashlib.sha256(mv[start:start+length]).digest())
            if fingerprint in self.imgs:
                self.cache[key]=self.imgs[fingerprint];self.reused+=length
                return self.cache[key]
            self.imgs[fingerprint]=len(self.g['images'])
            number(obj,'bufferViews','bufferView')
        elif k=='accessors':
            check('sparse' not in obj,'Sparse accessor')
            if i in d.patches:
                b=d.g['bufferViews'][obj['bufferView']]
                x=d.patches[i]
                obj['bufferView']=self.chunk(b,x,0,x.nbytes)
            else:number(obj,'bufferViews','bufferView')
        elif k=='bufferViews':
            bv_off=obj.get('byteOffset',0);bv_len=obj['byteLength']
            check(bv_off>=0 and bv_len>=0 and bv_off+bv_len<=d.bin_size and d.offset+bv_off+bv_len<=len(d.data),'Source bufferView out of bounds')
            j=self.chunk(obj,d.data,d.offset+bv_off,bv_len)
            self.cache[key]=j;return j
        else:check(k=='samplers','Unexpected resource '+k)
        j=self.add(k,obj);self.cache[key]=j;return j

    def node(self,d,i,omit=(),source_root=False,flat=False):
        n=copy.deepcopy(d.nodes[i])
        check(not any(x in n for x in ('skin','camera','extensions')),'Non-mesh node extension')
        ch=n.pop('children',[])
        if 'mesh' in n:n['mesh']=self.get(d,'meshes',n['mesh'])
        if source_root and 'campus_id' in n.get('extras',{}):
            # Only the campus wrapper owns the old lookup key.
            n['extras']['source_campus_id']=n['extras'].pop('campus_id')
        j=self.add('nodes',n)
        if ch and not flat:
            kids=[self.node(d,k,omit,source_root)for k in ch if k not in omit]
            if kids:n['children']=kids
        return j
    def save(self,path):
        check(self.size%4==0,'Misaligned GLB')
        if self.ext:self.g['extensionsUsed']=sorted(self.ext)
        if self.required:self.g['extensionsRequired']=sorted(self.required)
        self.g['buffers']=[{'byteLength':self.size}]
        desc=json.dumps({k:v for k,v in self.g.items() if v!=[]},ensure_ascii=False,allow_nan=False,separators=(',',':')).encode('utf-8')
        desc+=b' '*(-len(desc)%4)
        with open(path,'wb') as f:
            f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+self.size,len(desc),b'JSON'))
            f.write(desc)
            f.write(struct.pack('<I4s',self.size,b'BIN\0'))
            written=0
            for src,i,size,pad in self.parts:
                with memoryview(src) as raw_mv:
                    with raw_mv.cast('B') as mv:
                        check(0<=i and 0<=size and i+size<=len(mv),'bufferView slice out of bounds during save')
                        chunk=mv[i:i+size]
                        check(len(chunk)==size,'Truncated bufferView slice during save')
                        f.write(chunk)
                written+=size
                if pad:
                    f.write(b'\0'*pad)
                    written+=pad
            check(written==self.size,f'GLB BIN size mismatch: wrote {written}, expected {self.size}')
