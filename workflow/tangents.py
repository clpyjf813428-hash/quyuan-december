"""Export UV-aligned tangents for normal-mapped faces, including mirrored stone/brick UVs.
Every face in these three studies owns its own vertices and planar UVs.
"""
from glbio import *
def vectors(p,n,t,triangles):
    a,b,c=triangles.T
    e=p[b]-p[a];f=p[c]-p[a]
    u=t[b]-t[a];v=t[c]-t[a]
    det=u[:,0]*v[:,1]-u[:,1]*v[:,0]
    valid=(abs(det)>1.e-13)
    w=np.divide(1.,det,where=valid,out=np.zeros_like(det))[:,None]
    lt=(v[:,1:]*e-u[:,1:]*f)*w
    bt=(u[:,:1]*f-v[:,:1]*e)*w
    T=np.zeros_like(p);B=T.copy()
    for j in (a,b,c):
        np.add.at(T,j,lt);np.add.at(B,j,bt)
    n=n.copy()
    n_len=np.linalg.norm(n,axis=1,keepdims=True)
    zero_n=(n_len[:,0]<1.e-12)|(~np.all(np.isfinite(n),axis=1))
    if zero_n.any():
        fn=np.zeros_like(p)
        face_n=np.cross(e,f)
        for j in (a,b,c):
            np.add.at(fn,j,face_n)
        n[zero_n]=fn[zero_n]
        n_len=np.linalg.norm(n,axis=1,keepdims=True)
        still_zero=(n_len[:,0]<1.e-12)|(~np.all(np.isfinite(n),axis=1))
        if still_zero.any():
            n[still_zero]=np.array([0.,1.,0.],dtype=n.dtype)
            n_len[still_zero]=1.
    n=n/n_len
    T-=(T*n).sum(1)[:,None]*n
    bad=(np.linalg.norm(T,axis=1)<1.e-9)|(~np.all(np.isfinite(T),axis=1))
    if bad.any():T[bad]=np.cross(n[bad],np.eye(3)[abs(n[bad]).argmin(1)])
    t_len=np.linalg.norm(T,axis=1,keepdims=True)
    T=np.divide(T,t_len,where=t_len>1.e-12,out=np.zeros_like(T))
    sign=np.where((np.cross(n,T)*B).sum(1)<0.,-1.,1.)
    out=np.column_stack([T,sign]).astype('<f4')
    check(np.all(np.isfinite(out)) and abs((out[:,:3]*n).sum(1)).max()<1.e-6,'Tangent basis')
    return out
def correct(path,target):
    with Document(path) as d:
        w=Writer(d)
        w.g['scenes'][0]['nodes']=[w.node(d,i)for i in d.roots]
        added=0
        for i,m in enumerate(d.g['meshes']):
            for j,pr in enumerate(m['primitives']):
                a=pr['attributes']
                if 'TANGENT' in a or 'normalTexture' not in d.g['materials'][pr['material']]:continue
                p,n,t=[d.arr(a[k]).astype('f8') for k in ('POSITION','NORMAL','TEXCOORD_0')]
                tan=vectors(p,n,t,d.arr(pr['indices']).reshape(-1,3))
                ident=w.get(d,'meshes',i)
                w.g['meshes'][ident]['primitives'][j]['attributes']['TANGENT']=w.data(tan)
                added+=1
        check(added>0,'No mapped primitives found')
        w.save(target);print('TANGENTS',target.name,added)