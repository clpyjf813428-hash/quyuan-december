"""No Blender required. Check the delivered master in metres at the D building passage."""
import sys
from pathlib import Path
import numpy as np
from glbio import Document, apply, local

# Matches the web engine's non-collidable material list so wall-gap regressions (e.g. QF_relief) cannot pass silently.
SKIP_PHYSICS=frozenset({
    'QF_frame','QF_rod','QF_light','QF_trim','QF_copper',
    'QF_detail','QF_window','QF_stripe','QF_metal','QF_relief',
})

def require(flag,msg):
    if not flag:
        raise ValueError(msg)

def cast_ray(tri,origin,direction):
    p=tri-origin
    u,v,w=np.moveaxis(p,1,0)
    e=v-u; f=w-u; a=np.cross(direction,f)
    det=(e*a).sum(1)
    inv=np.divide(1.,det,out=np.zeros_like(det),where=abs(det)>1e-10)
    aux=np.cross(-u,e)
    b=(-u*a).sum(1)*inv; c=(aux*direction).sum(1)*inv
    t=(aux*f).sum(1)*inv
    return t[(b>=-1e-7)&(c>=-1e-7)&(b+c<=1+1e-7)&(t>1e-6)]

def check_lateral_walls(wall_tri):
    checked=0
    for y in np.linspace(0.5,17.5,35):
        for z in (0.55,0.95,1.50,2.20):
            for dx in (-1.0,1.0):
                hit=cast_ray(wall_tri,[10.475,y,z],[dx,0.,0.])
                require(hit.size and 1.9<hit.min()<2.7,
                        f'D-hall lateral wall collision gap/encroachment at y={y:.2f}, z={z:.2f}, dx={dx:+.0f}')
                checked+=1
    return checked

def inspect(out):
    d=Document(out/'QFNU-Rizhao-v3.1.glb')
    require(len(d.roots)==154 and len(d.nodes)==len(d.world),'Changed root count or detached nodes')
    require(all('uri' not in o for k in ('buffers','images') for o in d.g[k]),'External file dependency')
    for k in ['d','art','b','sun','f']:
        require(d.nodes[d.ids[k]].get('children'),f'Missing survey branch {k}')
    frame=local(-182.,156.,-6.7)
    batch=[];wall_batch=[]
    def visit(i,branch):
        node=d.nodes[i]
        if 'mesh' in node:
            for p in d.prims(i):
                pts=apply(frame@d.world[i],d.arr(p['attributes']['POSITION']))
                require(np.isfinite(pts).all(),'Non-finite vertex')
                tri=pts[d.arr(p['indices']).reshape(-1,3)]
                hit=((tri.min(1)<[13.6,46.50,2.6])&(tri.max(1)>[7.4,-2.51,-.22])).all(1)
                if hit.any():
                    sel=tri[hit]
                    batch.append(sel)
                    mat=d.g['materials'][p['material']]['name'] if 'material' in p else ''
                    skip=mat in SKIP_PHYSICS and not (branch=='d' and mat=='QF_window')
                    if not skip:
                        wall_batch.append(sel)
        for child in node.get('children',[]):visit(child,branch)
    for k in ['d','sun','yards','turf','plinth','retaining']:visit(d.ids[k],k)
    require(batch,'No floor triangles')
    require(wall_batch,'No collidable passage triangles')
    tri=np.concatenate(batch)
    wall_tri=np.concatenate(wall_batch)
    # Test floor elevation, north seam continuity (44.80+), head-height clearance, and lateral D-hall walls.
    zs=[];seam_zs=[]
    for x in (9.24,10.47,11.13):
        for y in np.linspace(-2.50,44.75,190):
            hit=cast_ray(tri,[x,y,2.0],[0,0,-1.])
            require(hit.size and abs(1.965-hit.min())<.025,f'Floor discontinuity at {x}, {y}')
            zs.append(2.0-hit.min())
        for y in (44.80,44.85,45.00,45.25,45.50,46.00):
            hit=cast_ray(tri,[x,y,2.0],[0,0,-1.])
            require(hit.size and abs((2.0-hit.min())-.035)<.05,f'North seam floor discontinuity at {x}, {y}')
            seam_zs.append(2.0-hit.min())
        for z in (.18,.95,1.72):
            hit=cast_ray(tri,[x,-2.50,z],[0.,1.,0.])
            require(not (hit<48.50).any(),f'Passage obstructed at {x}, {z}')
    wall_rays=check_lateral_walls(wall_tri)
    print(f'154 roots. D passage: {len(zs)} floor + {len(seam_zs)} north-seam samples (floor {min(zs):.3f} to {max(zs):.3f} m, seam {min(seam_zs):.3f} to {max(seam_zs):.3f} m), 9 clear rays, {wall_rays} lateral wall rays.')
if __name__=='__main__':
    inspect(Path(sys.argv[1]))
