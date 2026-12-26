"""Read the saved .blend independently, check registration, and optionally render a list of named stills."""
from pathlib import Path
import argparse, json, math, time, sys, hashlib
import bpy
from mathutils import Vector
P=Path(__file__).resolve().parent
def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('--device',choices=['cpu','gpu'],default='cpu')
    parser.add_argument('--stills',nargs='*',default=[])
    parser.add_argument('--width',type=int,default=2560)
    parser.add_argument('--samples',type=int,default=96)
    parser.add_argument('--out',type=Path,default=P/'renders')
    parser.add_argument('--audit',type=Path)
    a=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not bpy.data.filepath:raise RuntimeError('Load the master .blend before running this file')
    loaded=Path(bpy.data.filepath)
    scene=bpy.context.scene
    records=json.loads((loaded.parent/'cameras.json').read_text('utf8'))
    glb=json.loads((P/'QFNU-Rizhao-v3.1.json').read_text('utf8'))
    if not (scene['glb_sha256']==glb['sha256'] and scene.unit_settings.system=='METRIC' and scene.unit_settings.scale_length==1):
        raise RuntimeError(f"Scene SHA256 or metric unit mismatch: sha={scene.get('glb_sha256')}, units={scene.unit_settings.system}/{scene.unit_settings.scale_length}")
    if len(records)!=len(scene.timeline_markers):
        raise RuntimeError(f"Timeline marker count mismatch: records={len(records)}, markers={len(scene.timeline_markers)}")
    for r in records:
        scene.frame_set(r['frame'])
        cam=scene.camera
        if not (cam['shot_code']==r['code'] and (cam.location-Vector(r['blender_xyz_m'])).length<.0005):
            raise RuntimeError(f"Camera registration mismatch for shot {r}")
        direction=cam.matrix_world.to_quaternion()@Vector((0.,0.,-1.))
        if not (direction.dot((Vector(r['target_xyz_m'])-cam.location).normalized())>.99999):
            raise RuntimeError(f"Camera aiming mismatch for shot {r}")
    roots={o.name:o for o in scene.objects if o.parent is None and o.type in {'MESH','EMPTY'}}
    if len(roots)!=154:
        raise RuntimeError(f"Expected 154 scene roots, found {len(roots)}")
    meshes=[o for o in scene.objects if o.type=='MESH']
    unique={o.data.name:o.data for o in meshes}
    tri={n:sum(max(0,k.loop_total-2)for k in me.polygons) for n,me in unique.items()}
    layout=json.loads((P/'validation/layout.json').read_text('utf8'))
    total=sum(tri[o.data.name]for o in meshes)
    if total!=layout['triangles_with_instances']:
        raise RuntimeError(f"Triangle count mismatch: total={total}, expected={layout['triangles_with_instances']}")
    anchors=json.loads((P/'placements.json').read_text('utf8'))['parts']
    for part in anchors:
        root=roots[part['group']]
        pts=[root]+list(root.children_recursive)
        delta=min((o.matrix_world.translation-Vector(part['blender_xyz_m'])).length for o in pts)
        if not (delta<.0005):
            raise RuntimeError(f"Placement anchor drift for {part['label']}: delta={delta}")
    images=[img for img in bpy.data.images if img.source=='FILE' and img.users]
    broken=[img.name for img in images if not img.packed_file]
    if broken:
        raise RuntimeError(f"Unpacked or missing image files: {broken}")
    if len(images)<glb['counts']['images']:
        raise RuntimeError(f"Image count below source GLB: found={len(images)}, expected>={glb['counts']['images']}")
    def digest(p):
        with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
    summary=dict(blender=bpy.app.version_string,file=loaded.name,sha256=digest(loaded),source=scene['glb_sha256'],
                 packed=len(images),missingFiles=broken,cameras=len(records),roots=len(roots),meshObjects=len(meshes),
                 meshes=len(unique),triangles=sum(tri.values()),instances=total,materials=len(bpy.data.materials))
    print('REOPENED',summary,flush=True)
    if a.audit:
        a.audit.write_text(json.dumps(summary,ensure_ascii=False,indent=2),'utf8')
    if not a.stills:return
    rec={r['code']:r for r in records}
    shots=list(rec)if a.stills==['all'] else a.stills
    if not set(shots)<=set(rec):raise ValueError('Unknown shot. Valid codes: '+', '.join(rec))
    if not (128<=a.width<=8192 and 1<=a.samples<=2048):
        raise RuntimeError(f"Invalid render settings: width={a.width}, samples={a.samples}")
    if a.device=='gpu':
        pref=bpy.context.preferences.addons['cycles'].preferences
        for backend in ['OPTIX','CUDA']:
            try:
                pref.compute_device_type=backend;pref.refresh_devices()
                dev=[d for d in pref.devices if d.type==backend]
                if not dev:continue
                for d in pref.devices:d.use=d.type==backend
                scene.cycles.device='GPU'
                print('DEVICE',backend,dev[0].name,flush=True);break
            except Exception as exc:print(backend,exc,flush=True)
        else:raise RuntimeError('No compatible NVIDIA GPU. Use --device cpu.')
    else:scene.cycles.device='CPU'
    scene.render.threads_mode='FIXED';scene.render.threads=3
    scene.cycles.use_denoising=True;scene.cycles.denoising_use_gpu=False
    scene.render.use_persistent_data=True
    scene.cycles.adaptive_min_samples=min(14,max(1,a.samples//5))
    scene.cycles.samples=a.samples
    scene.cycles.adaptive_threshold=.012 if a.samples>=80 else .03
    scene.render.resolution_x=a.width;scene.render.resolution_y=2*round(a.width*9/32)
    scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
    a.out.mkdir(exist_ok=True,parents=True)
    for k in shots:
        dest=a.out/(k+'.png')
        tmp=a.out/(k+'.partial.png')
        if dest.exists():
            with dest.open('rb') as f:
                f.seek(-12,2);tail=f.read(12);f.seek(16);w=int.from_bytes(f.read(4),'big')
            if b'IEND'in tail and w==a.width:
                print('KEEP',dest,flush=True);continue
            raise FileExistsError('Use a separate output directory for another resolution')
        scene.frame_set(rec[k]['frame'])
        print('SHOT',k,scene.camera.name,scene.render.resolution_x,scene.cycles.samples,flush=True)
        scene.render.filepath=str(tmp.resolve())
        start=time.monotonic()
        bpy.ops.render.render(write_still=True)
        tmp.rename(dest)
        print('SAVED',k,round(time.monotonic()-start,2),dest.stat().st_size,flush=True)
if __name__=='__main__':run()
