"""Meter-space exterior meshes. Procedural patina, physical frames and open stairs, no photo cards."""
from cuts import *
from math import pi,cos,sin,sqrt,atan2,radians,ceil,hypot
from functools import lru_cache
from types import SimpleNamespace
from random import Random
from PIL import Image
import io,json

rng=Random(1898)
def sub(a,b):return a[0]-b[0],a[1]-b[1],a[2]-b[2]
def plus(a,b):return a[0]+b[0],a[1]+b[1],a[2]+b[2]
def cross(a,b):return a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]
def dot(a,b):return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def mul(a,r):return a[0]*r,a[1]*r,a[2]*r
def norm(a):
    g=sqrt(dot(a,a))
    return mul(a,1./g) if g>1.e-10 else (0.,0.,0.)
def y_up(a):return (a[0],a[2],-a[1])
def mix(a,b,t):return plus(mul(a,1.-t),mul(b,t))
@lru_cache(None)
def lin(key):
    return tuple((((int(key[k:k+2],16)/255)+.055)/1.055)**2.4 for k in range(0,6,2))
def srgb(color,g=1.):
    if isinstance(color,str):return mul(lin(color.lstrip('#')),g)
    return mul(color,g)
def noise(n,kx,ky,r):
    z=r.standard_normal((ky,kx),dtype='f')
    xx=np.arange(n,dtype='f')*(kx/n);yy=np.arange(n,dtype='f')*(ky/n)
    def easing(y):return y*y*(3-2*y)
    x0=xx.astype('i');x=easing(xx-x0)
    y0=yy.astype('i');y=easing(yy-y0)[:,None]
    q=z[:,x0%kx]*(1.-x)+z[:,(x0+1)%kx]*x
    return q[y0%ky,:]*(1.-y)+q[(y0+1)%ky,:]*y
@lru_cache(None)
def bitmap(kind):
    # Seamless, deterministic synthesised mineral and painted-panel microstructure.
    n=512
    r=np.random.default_rng(178+len(kind))
    x=np.arange(n,dtype='f')[None,:]/n;y=x.T
    def field(sc,scy=None):return noise(n,sc,scy or sc,r)
    grain=r.standard_normal((n,n),dtype='f')
    sig=field(8)*.56+field(22)*.33+field(62)*.23
    mineral=field(141)*.5+field(196)*.33+grain*.64
    def stack(v):return np.repeat(v[:,:,None],3,axis=2)
    extra=None
    if kind=='wash':
        abrasion=np.clip((field(13)*.56+field(61)*.24+field(147)*.34-1.12)*2.,0,1)
        streak=field(36,2)*.41+field(92,3)*.41+field(152,2)*.22
        salt=np.clip((streak+sig*.35-.79)*2.1,0,1)*np.clip(.3+field(5)*.38,0,1)
        tone=225+grain*5.5+sig*12+field(3)*6-streak*8
        pix=stack(tone)+np.array([3,13,14])*salt[:,:,None]+np.array([8,14,15])*abrasion[:,:,None]
        topo=grain*.17+mineral*.48+sig*.15+abrasion
    elif kind=='tiles':
        # Thin horizontal clay courses. A straight seam every fourth brick.
        x1=(x*12+(np.floor(y*24)%2)*.5);y1=y*24
        a=x1%1;b=y1%1;seam=np.minimum(np.minimum(a,1-a)*2,np.minimum(b,1-b))
        gp=np.clip(.88-seam*20.+grain*.08,0,.95)
        face=219+sig*8+field(5)*5+grain*6+r.standard_normal((24,12))[np.floor(y1).astype(int),np.floor(x1).astype(int)%12]*8
        pix=stack(face)+np.array([-32,9,12])*gp[:,:,None];topo=grain*.21+mineral*.31-gp*4
    elif kind=='slate':
        m=np.clip((field(3)*.52+field(9)*.38+field(17)*.2+field(57)*.12-.27)*1.65,0,1)
        flea=np.clip(mineral*-1.9-1.85,0,1)
        tone=224+mineral*13+grain*5.5+sig*9+field(4)*6-flea*29-m*17
        pix=stack(tone)+np.array([0,2,6])*m[:,:,None]
        topo=grain*.37+mineral*.49-flea*.46
    elif kind=='tread':
        a=np.clip(.85-(y*32%1)*10,0,1)
        pix=stack(225+mineral*12+sig*10-a*41)
        topo=grain*.2-a*1.8
    elif kind=='road':
        pix=stack(216+grain*15+sig*7+mineral*11+field(3)*6);topo=grain*.3+mineral*.26
    elif kind=='pavers':
        a=x*6%1;b=y*12%1;edge=np.minimum(np.minimum(a,1-a)*2,np.minimum(b,1-b))
        gp=np.clip(.92-edge*17+grain*.05,0,1)
        tone=224+mineral*10+sig*9+r.standard_normal((12,6))[np.floor(y*12).astype(int),np.floor(x*6).astype(int)]*9
        pix=stack(tone-gp*53);topo=grain*.21+mineral*.29-gp*2
    else:raise KeyError(kind)
    dx=(np.roll(topo,-1,1)-np.roll(topo,1,1));dy=(np.roll(topo,-1,0)-np.roll(topo,1,0))
    normal=np.stack((-dx,dy,np.full_like(dx,3.7)),axis=-1);normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    def jpg(arr,q=83):
        f=io.BytesIO();Image.fromarray(np.clip(arr,0,255).astype('uint8')).save(f,format='JPEG',quality=q,optimize=True)
        return f.getvalue()
    return jpg(pix,87),jpg((normal+1.)*127.5,79)
# Material, roughness, metalness, UV period (m), normal strength, auxiliary
FNS={
    'sand':('slate',.64,.0,2.95,.62),
    'terra':('wash',.82,0,4.43,.54),
    'terraBrick':('tiles',.88,0,2.53,.8),
    'rose':('slate',.53,0.,3.37,.66),
    'rib':('tread',.62,0.,.72,.93),
    'darkstage':('road',.79,0,2.25,.5),
    'lane':('road',.85,0,2.4,.55),
    'redwalk':('pavers',.77,0,2.05,.68),
    'frame':(None,.41,.21,1.,0),
    'metal':(None,.31,.42,1.,0),
    'bar':(None,.25,.36,1.,0),
    'copper':(None,.32,.32,1.,0),
    'wall':(None,.81,0,1.,0),
    'glass':(None,.245,.23,1.,0),
    'window':(None,.24,.08,1.,0),
    'stripe':(None,.61,0,1,0),
    'light':(None,.36,0,1.,0),
    'inside':(None,.94,0,1.,0),
    'trim':(None,.54,.08,1.,0),
    'handrail':(None,.25,.43,1.,0),
    'detail':(None,.68,.05,1.,0),
    'relief':('wash',.79,0,5.77,.34),
}
class Model:
    def __init__(self,title,site,asset):
        self.title=title;self.site=site;self.asset=asset;self.geo=defaultdict(lambda:[[],[],[],[],[]])
        self.w=Writer(SimpleNamespace(g=dict(asset=dict(version='2.0'),scenes=[{}])))
        self.tex={}
        self.w.g['asset']['generator']='Quyuan | Surveyed exterior studies'
        self.w.g['scenes'][0]['name']=title
    def material(self,name):
        kind,rough,metal,scale,height=FNS[name]
        pbr={'metallicFactor':metal,'roughnessFactor':rough}
        mat={'name':'QF_'+name,'pbrMetallicRoughness':pbr}
        if kind:
            if kind not in self.tex:
                tv=[]
                for typ,blob in zip(('grain','normal'),bitmap(kind)):
                    view=self.w.chunk({},blob,0,len(blob))
                    im=self.w.add('images',dict(bufferView=view,mimeType='image/jpeg',name=kind+'_'+typ))
                    tv.append(self.w.add('textures',dict(source=im)))
                self.tex[kind]=tv
            diffuse,normal=self.tex[kind]
            pbr['baseColorTexture']={'index':diffuse}
            mat['normalTexture']={'index':normal,'scale':height}
        if name=='window':
            pbr['baseColorFactor']=[1.,1.,1.,.30]
            mat['alphaMode']='BLEND'
        if name=='light':mat['emissiveFactor']=[.82,.89,.78]
        if name=='copper':pbr['metallicFactor']=.08
        if name in ('wall','terra','terraBrick','relief','rose','sand','glass','detail','frame','trim','window','inside','light','stripe','rib','metal','bar','redwalk','lane','handrail'):mat['doubleSided']=True
        return self.w.add('materials',mat)
    def face(self,pts,color,kind='wall',shade=1.,uv=None,normal=None,hint=None,ao=None):
        # Input in metres, local east, north, height.
        e0=sub(pts[1],pts[0]);e1=sub(pts[2],pts[0]);n=norm(cross(e0,e1))
        if n==(0.,0.,0.):return
        flip=hint and dot(n,hint)<0
        if flip:n=mul(n,-1.)
        p,ns,cs,us,ix=self.geo[kind];q=len(p);p.extend(map(y_up,pts))
        if normal is None:ns.extend([y_up(n)]*len(pts))
        else:ns.extend(map(y_up,normal))
        if not ao:cs.extend([srgb(color,shade)]*len(pts))
        else:cs.extend(srgb(color,shade*val)for val in ao)
        if FNS[kind][0] is not None:
            period=FNS[kind][3]
            if uv is None:
                u,v=(0,1)if abs(n[2])>.62 else ((1,2)if abs(n[0])>.7 else(0,2))
                us.extend((x[u]/period,-x[v]/period)for x in pts)
            else:us.extend(uv)
        for j in range(1,len(pts)-1):ix.extend([q,q+j+1,q+j]if flip else [q,q+j,q+j+1])
    def box(self,x,y,z,w,b,h,c,k='wall',angle=0.,g=1.,skip=''):
        if min(w,b,h)<=0:return
        u=w*.5;v=b*.5;cs,ss=cos(angle),sin(angle)
        a=[(x+cs*i-ss*j,y+ss*i+cs*j,z+l)for l in (0,h)for i,j in ((-u,-v),(u,-v),(u,v),(-u,v))]
        for t,ids,f in [('s',(0,1,5,4),1),('e',(1,2,6,5),.96),('n',(2,3,7,6),.95),('w',(3,0,4,7),.95),('t',(4,5,6,7),1.02),('b',(3,2,1,0),.71)]:
            if t not in skip:self.face([a[i]for i in ids],c,k,g*f)
    def rod(self,a,b,r,c='b5b1a5',k='metal',sides=6,g=1.,caps=False,r2=None):
        d=norm(sub(b,a));u=norm(cross(d,(0,0,1)if abs(d[2])<.95 else(1,0,0)));v=cross(d,u)
        alp=[plus(mul(u,cos(2*pi*t/sides)),mul(v,sin(2*pi*t/sides)))for t in range(sides)]
        a0=[plus(a,mul(l,r))for l in alp];b0=[plus(b,mul(l,r if r2 is None else r2))for l in alp]
        for i in range(sides):
            self.face([a0[i-1],a0[i],b0[i],b0[i-1]],c,k,g,normal=[alp[i-1],alp[i],alp[i],alp[i-1]])
        if caps:self.face(a0[::-1],c,k,g);self.face(b0,c,k,g)
    def strip(self,a,b,z,width,h,col,k='wall',g=1.,skip=''):
        du,dv=b[0]-a[0],b[1]-a[1]
        self.box((a[0]+b[0])*.5,(a[1]+b[1])*.5,z,hypot(du,dv),width,h,col,k,atan2(dv,du),g,skip)
    def glyph(self,text,center,axis,size,pitch,dep=.057,vert=False,font=None,col=None):
        """Place a finished sign. To redesign the lettering, supply a new artwork mesh."""
        key=self.asset+'/'+text
        art=json.loads((HERE/'signs.json').read_text('utf8'))[key]
        delta=sub(center,art['center'])
        for points,base,brightness,hint in art['faces']:
            pts=[plus(p,delta) for p in points] if any(delta) else points
            self.face(pts,col if col and hint else base,'copper',brightness,hint=hint)
    def save(self,filename,web=False):
        children=[];triangles=0
        w=self.w
        for kind,(p,n,c,uv,idx)in self.geo.items():
            if not p:continue
            assert len(p)==len(n)==len(c) and (not uv or len(uv)==len(p))
            acc=dict(POSITION=w.data(np.array(p)[:,[0,1,2]],True),NORMAL=w.data(n))
            if uv:acc['TEXCOORD_0']=w.data(uv)
            color=np.empty((len(c),4),dtype='uint8');color[:,3]=255;color[:,:3]=np.clip(np.rint(np.asarray(c)*255),0,255).astype('uint8')
            view=w.chunk(dict(target=34962),color,0,color.nbytes)
            acc['COLOR_0']=w.add('accessors',dict(bufferView=view,componentType=5121,type='VEC4',normalized=True,count=len(color)))
            mesh=w.add('meshes',dict(name=self.title+' / '+kind,primitives=[dict(attributes=acc,indices=w.data(idx,index=True),material=self.material(kind))]))
            kids=w.add('nodes',dict(name='QF_'+kind,mesh=mesh));children.append(kids);triangles+=len(idx)//3
        x,y,a=self.site;ang=radians(a)/2
        j=w.add('nodes',dict(name=self.title,rotation=[0,sin(ang),0,cos(ang)],children=children,extras={'campus_id':self.asset,'placement_enu_m':[x,y,0.],'azimuth_degrees':a,'scale':'metre'}))
        w.g['scenes'][0]['nodes']=[j]
        f=C/(filename+'.glb');w.save(f)
        print(filename,'meshes',len(children),'triangles',triangles,'bytes',f.stat().st_size,flush=True)
        return f
