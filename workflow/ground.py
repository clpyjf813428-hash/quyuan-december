from glbio import *
import struct,gzip,copy,json
HERE=Path(__file__).resolve().parent
DREAL=(-182.,156.,-6.7)
HALL=(88.787,199.571,-6.7)
COURT=(-297.238184,-74.631052,-7.)
AXIS=(-185.7,9.1,-6.7)
TD,TH,TS,TA=[local(*q)for q in (DREAL,HALL,COURT,AXIS)]
MAP={'POSITION':'position','NORMAL':'normal','COLOR_0':'color','TEXCOORD_0':'uv'}
def clipbox(d,key,space,low,high,only=None):
    """Subtract a local box. Preserve winding, UV, normal and per-vertex colours at every cut."""
    root=d.ids[key];mat=space@d.world[root];stat=[0,0];out=[]
    low=np.array(low);high=np.array(high)
    for p in d.prims(root):
        attrs=p['attributes'];mn=d.g['materials'][p['material']]['name']
        if only and mn not in only:out.append(p);continue
        old={k:d.arr(ix)for k,ix in attrs.items()}
        v=apply(mat,old['POSITION']);ix=d.arr(p['indices']).reshape(-1,3)
        a,b=v[ix].min(1),v[ix].max(1)
        mask=((a<high)&(b>low)).all(1)
        if not mask.any():out.append(p);continue
        new=[];offs=len(v);fresh=[];step=0
        def cut(poly,axis,sign,dist):
            ia=[];oa=[]
            for k,point in enumerate(poly):
                prev=poly[k-1];d0=(prev[axis]-dist)*sign;d1=(point[axis]-dist)*sign
                if d0*d1<0:
                    edge=prev+(point-prev)*(d0/(d0-d1))
                    ia.append(edge);oa.append(edge)
                if d1>=-1.e-9:ia.append(point)
                if d1<=1.e-9:oa.append(point)
            return ia,oa
        count=len(ix[mask]);inside=((a>=low)&(b<=high)).all(1)
        for orig in ix[mask&~inside]:
            poly=list(np.hstack([v[orig],np.eye(3)]))
            for dim,sgn,lim in [(k,1,low[k]) for k in range(3)]+[(k,-1,high[k]) for k in range(3)]:
                if len(poly)<3:break
                poly,split=cut(poly,dim,sgn,lim)
                if len(split)<3:continue
                split=np.array(split);q=split[:,0:3]
                valid=[]
                for r in range(1,len(q)-1):
                    n=np.cross(q[r]-q[0],q[r+1]-q[0])
                    if n@n>1.e-15:valid.append([offs+step,offs+step+r,offs+step+r+1])
                if valid:
                    new+=valid;step+=len(split);fresh.append((split[:,3:],orig))
        stat[0]+=count;stat[1]+=len(new)
        if not new and mask.all():continue
        if new:
            for k,vs in old.items():
                extra=np.concatenate([a@vs[g]for a,g in fresh])
                if k=='NORMAL':extra/=np.maximum(np.linalg.norm(extra,axis=1)[:,None],1.e-12)
                if np.issubdtype(vs.dtype,np.integer):extra=np.rint(extra)
                d.override(attrs[k],np.vstack([vs,extra]))
        indices=np.vstack([ix[~mask],np.asarray(new,dtype=np.int64).reshape(-1,3)])
        if not indices.size:continue
        check(indices.max()<=np.iinfo(ix.dtype).max,key+' index overflow')
        d.override(p['indices'],indices.ravel());out.append(p)
    d.mesh(root)['primitives']=out
    return stat


def cut(d):
    for k in ('plinth','turf','yards'):
        print('level',k,clipbox(d,k,TD,(-9.525,17.914,-3.5),(30.475,44.8,.53)))
def web(inputs):
    with Document(inputs/'campus.glb') as d:
        old=gzip.decompress((inputs/'grounds-before.bin').read_bytes());n=struct.unpack_from('<I',old)[0]
        config=json.loads(old[4:4+n]);buf=bytearray(old[4+n:]);keys=('plinth','turf','yards')
        oldprims={k:copy.deepcopy(d.prims(d.ids[k])) for k in keys}
        # Load previously deployed attribute edits, including the opening to the south.
        for k,name,ed in config['changes']:
            if k not in keys:continue
            p=next((p for p in oldprims[k] if d.g['materials'][p['material']]['name']==name),None)
            if p is None:raise RuntimeError(f'Missing primitive {k}/{name} in campus.glb')
            if ed is None:
                d.mesh(d.ids[k])['primitives']=[q for q in d.prims(d.ids[k]) if q['indices']!=p['indices']]
                continue
            for a,idx in [*p['attributes'].items(),('index',p['indices'])]:
                if MAP.get(a,a) not in ed:continue
                offset,count=ed[MAP.get(a,a)];orig=d.arr(idx)
                d.override(idx,np.frombuffer(bytes(buf),dtype=orig.dtype,count=count,offset=offset).reshape((-1,)+orig.shape[1:]))
        cut(d)
        recipe=[v for v in config['changes'] if v[0] not in keys]
        for k in keys:
            surviving={q['indices'] for q in d.prims(d.ids[k])}
            for p in oldprims[k]:
                name=d.g['materials'][p['material']]['name']
                if p['indices'] not in surviving:
                    recipe.append([k,name,None])
                    continue
                ed={}
                for key,ix in [*p['attributes'].items(),('index',p['indices'])]:
                    if ix not in d.patches:continue
                    vals=d.arr(ix);offset=len(buf);buf+=vals.tobytes();buf+=b'\0'*(-len(buf)%4)
                    ed[MAP.get(key,key)]=[offset,vals.size]
                if ed:recipe.append([k,name,ed])
        config['changes']=recipe
        header=json.dumps(config,ensure_ascii=False,separators=(',',':')).encode('utf8');header+=b' '*(-len(header)%4)
        (HERE/'grounds.bin').write_bytes(gzip.compress(struct.pack('<I',len(header))+header+buf,compresslevel=7,mtime=0))
