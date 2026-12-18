"""No Blender required. Check the delivered master in metres at the D building passage."""
import sys
from pathlib import Path
import numpy as np
from glbio import Document, apply, local

def require(flag,msg):
    if not flag:
        raise ValueError(msg)

def inspect(out):
    d=Document(out/'QFNU-Rizhao-v3.1.glb')
    require(len(d.roots)==154 and len(d.nodes)==len(d.world),'Changed root count or detached nodes')
    require(all('uri' not in o for k in ('buffers','images') for o in d.g[k]),'External file dependency')
    for k in ['d','art','b','sun','f']:
        require(d.nodes[d.ids[k]].get('children'),f'Missing survey branch {k}')
    frame=local(-182.,156.,-6.7)
    batch=[]
    def visit(i):
        node=d.nodes[i]
        if 'mesh' in node:
            for p in d.prims(i):
                pts=apply(frame@d.world[i],d.arr(p['attributes']['POSITION']))
                require(np.isfinite(pts).all(),'Non-finite vertex')
                tri=pts[d.arr(p['indices']).reshape(-1,3)]
                hit=((tri.min(1)<[11.8,44.81,2.2])&(tri.max(1)>[9,-2.51,-.22])).all(1)
                if hit.any():
                    batch.append(tri[hit])
        for child in node.get('children',[]):visit(child)
    for k in ['d','sun','yards','turf','plinth','retaining']:visit(d.ids[k])
    require(batch,'No floor triangles')
    tri=np.concatenate(batch)
    # Test floor elevation and head-height clearance. X, Y, Z are local east, north, up.
    def ray(origin,direction):
        p=tri-origin
        u,v,w=np.moveaxis(p,1,0)
        e=v-u; f=w-u; a=np.cross(direction,f)
        det=(e*a).sum(1)
        inv=np.divide(1.,det,out=np.zeros_like(det),where=abs(det)>1e-10)
        aux=np.cross(-u,e)
        b=(-u*a).sum(1)*inv; c=(aux*direction).sum(1)*inv
        t=(aux*f).sum(1)*inv
        return t[(b>=-1e-7)&(c>=-1e-7)&(b+c<=1+1e-7)&(t>1e-6)]
    zs=[]
    for x in (9.24,10.47,11.13):
        for y in np.linspace(-2.50,44.75,190):
            hit=ray([x,y,2.0],[0,0,-1.])
            require(hit.size and abs(1.965-hit.min())<.025,f'Floor discontinuity at {x}, {y}')
            zs.append(2.0-hit.min())
        for z in (.18,.95,1.72):
            hit=ray([x,-2.50,z],[0.,1.,0.])
            require(not (hit<47.25).any(),f'Passage obstructed at {x}, {z}')
    print(f'154 roots. D passage: {len(zs)} samples, floor {min(zs):.3f} to {max(zs):.3f} m, 9 clear rays.')
if __name__=='__main__':
    inspect(Path(sys.argv[1]))
