"""Read the saved .blend independently, check registration, and optionally render a list of named stills."""
from pathlib import Path
import argparse, json, math, struct, time, sys, hashlib, zlib
try:
    import bpy
    from mathutils import Vector
except ImportError:
    bpy = None
    Vector = None
P=Path(__file__).resolve().parent
PNG_SIG=b'\x89PNG\r\n\x1a\n'
META_KEY=b'quyuan_render'

def inspect_png(path):
    """Safely inspect a PNG for signature, IHDR size, IEND termination, and render metadata."""
    try:
        data=path.read_bytes()
    except OSError:
        return False,None,None,{}
    if len(data)<33 or not data.startswith(PNG_SIG):
        return False,None,None,{}
    pos=8;width=height=None;has_iend=False;meta={}
    while pos+12<=len(data):
        length=struct.unpack_from('>I',data,pos)[0]
        ctype=data[pos+4:pos+8]
        end=pos+12+length
        if end>len(data):
            return False,None,None,{}
        payload=data[pos+8:pos+8+length]
        if ctype==b'IHDR' and length==13 and width is None:
            width,height=struct.unpack_from('>II',payload,0)
        elif ctype==b'tEXt' and payload.startswith(META_KEY+b'\x00'):
            try:
                meta=json.loads(payload[len(META_KEY)+1:].decode('utf8'))
            except Exception:
                meta={}
        elif ctype==b'IEND' and length==0:
            has_iend=True
            break
        pos=end
    return bool(has_iend and width and height),width,height,meta

def stamp_png_meta(path,meta):
    """Insert a standard PNG tEXt chunk after IHDR recording render parameters."""
    data=path.read_bytes()
    if len(data)<33 or not data.startswith(PNG_SIG):
        return
    pos=8;insert_pos=None;has_iend=False
    while pos+12<=len(data):
        length=struct.unpack_from('>I',data,pos)[0]
        ctype=data[pos+4:pos+8]
        end=pos+12+length
        if end>len(data):
            return
        if ctype==b'IHDR' and insert_pos is None:
            insert_pos=end
        elif ctype==b'IEND':
            has_iend=True
            break
        pos=end
    if insert_pos is None or not has_iend:
        return
    payload=META_KEY+b'\x00'+json.dumps(meta,separators=(',',':'),sort_keys=True).encode('utf8')
    chunk=struct.pack('>I',len(payload))+b'tEXt'+payload+struct.pack('>I',zlib.crc32(b'tEXt'+payload)&0xffffffff)
    path.write_bytes(data[:insert_pos]+chunk+data[insert_pos:])

def check_cached_png(dest,width,height,samples,blend_mtime,blend_sha256=None,force=False):
    if force:
        return False,'forced'
    if not dest.exists():
        return False,'missing'
    valid,w,h,meta=inspect_png(dest)
    if not valid:
        return False,'corrupt'
    if w!=width or h!=height:
        raise FileExistsError('Use a separate output directory for another resolution (or pass --force)')
    if dest.stat().st_mtime<blend_mtime:
        return False,'stale_mtime'
    if meta:
        if meta.get('samples')!=samples:
            return False,'stale_samples'
        if blend_sha256 and meta.get('blend_sha256') and meta.get('blend_sha256')!=blend_sha256:
            return False,'stale_source'
    return True,'keep'

def audit_images(all_images,expected_glb_images):
    images=[img for img in all_images if img.source=='FILE' and img.users]
    broken=[img.name for img in images if not img.packed_file]
    if broken:
        raise RuntimeError(f"Unpacked or missing image files: {broken}")
    sky=[img for img in images if img.name=='sky.hdr' or Path(getattr(img,'filepath','') or '').name=='sky.hdr']
    glb_images=[img for img in images if img not in sky]
    if len(glb_images)<expected_glb_images:
        raise RuntimeError(f"GLB image count below source GLB (excluding {len(sky)} sky.hdr): found={len(glb_images)}, expected>={expected_glb_images}")
    return images,glb_images,broken

def run():
    if bpy is None:raise RuntimeError('Run this script inside Blender')
    parser=argparse.ArgumentParser()
    parser.add_argument('--device',choices=['cpu','gpu'],default='cpu')
    parser.add_argument('--stills',nargs='*',default=[])
    parser.add_argument('--width',type=int,default=2560)
    parser.add_argument('--samples',type=int,default=96)
    parser.add_argument('--out','--output',dest='out',type=Path,default=P/'renders')
    parser.add_argument('--audit',type=Path)
    parser.add_argument('--force',action='store_true',help='Re-render even if a matching cached PNG exists')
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
    images,glb_images,broken=audit_images(bpy.data.images,glb['counts']['images'])
    def digest(p):
        with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
    blend_sha=digest(loaded)
    summary=dict(blender=bpy.app.version_string,file=loaded.name,sha256=blend_sha,source=scene['glb_sha256'],
                 packed=len(images),glbImages=len(glb_images),missingFiles=broken,cameras=len(records),roots=len(roots),meshObjects=len(meshes),
                 meshes=len(unique),triangles=sum(tri.values()),instances=total,materials=len(bpy.data.materials))
    print('REOPENED',summary,flush=True)
    if a.audit:
        a.audit.parent.mkdir(exist_ok=True,parents=True)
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
    height=2*round(a.width*9/32)
    scene.render.resolution_x=a.width;scene.render.resolution_y=height
    scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
    a.out.mkdir(exist_ok=True,parents=True)
    blend_mtime=loaded.stat().st_mtime
    for k in shots:
        dest=a.out/(k+'.png')
        tmp=a.out/(k+'.partial.png')
        keep,reason=check_cached_png(dest,a.width,height,a.samples,blend_mtime,blend_sha,force=a.force)
        if keep:
            print('KEEP',dest,flush=True);continue
        if dest.exists():
            print('REBUILD',dest,reason,flush=True)
        scene.frame_set(rec[k]['frame'])
        print('SHOT',k,scene.camera.name,scene.render.resolution_x,scene.cycles.samples,flush=True)
        scene.render.filepath=str(tmp.resolve())
        start=time.monotonic()
        bpy.ops.render.render(write_still=True)
        stamp_png_meta(tmp,{'samples':a.samples,'blend_sha256':blend_sha})
        tmp.replace(dest)
        print('SAVED',k,round(time.monotonic()-start,2),dest.stat().st_size,flush=True)
if __name__=='__main__':run()
