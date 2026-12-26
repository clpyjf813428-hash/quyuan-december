"""Build an editable master and a camera index. Run with Blender 5.3 in background mode."""
import math, json, argparse, sys, struct, hashlib
from pathlib import Path
import bpy
from mathutils import Vector
P=Path(__file__).resolve().parent
G=P/'QFNU-Rizhao-v3.1.glb'
name='曲园十二月 · 日照校区'
A=(-185.7,9.1,-6.7)
S=(-297.238184,-74.631052,-7)
D=(-182,156,-6.7)
H=(88.787,199.571,-6.7)
C=(-185,112,-5.5)
L=(-545,-97,-5.5)
E=(-305.0356,81.8758,-6.7)
Y=(-89.4884044,-214.4575977,-6.7)
W=(0,0,0)
# Positions are ENU metres expressed in each local survey frame. Cameras are independent, not an animated path.
SHOTS=[
 ('overview','日照校区 · 西南鸟瞰',W,(-538,-1180,800),(15,49,-2),33.4),
 ('words','我爱曲园 · 草地一侧',A,(-1.5,19.88,2.16),(-30.65,19.88,1.73),46.3),
 ('arc','我爱曲园 · 弧线',A,(-12.45,5.91,7.72),(-30.13,18.65,1.02),32.5),
 ('sail','师说 · 铭牌',A,(-23.85,3.11,1.82),(-35.97,2.94,3.66),30.2),
 ('bridge','音乐厅 · 跨路连廊',H,(16.86,-23.46,1.73),(-9.35,-22.4,6.70),21.8),
 ('hall','音乐厅 · 门前',H,(21.87,-33.84,1.72),(-2.17,-10.66,9),21.5),
 ('music','音乐学院 · 东入口',H,(26.45,-42.61,1.81),(6.64,-60.28,9.68),20.1),
 ('sun','阳光会场 · 环形看台',D,(8.18,-18.27,5.41),(8.34,0,.03),22.5),
 ('stage','阳光会场 · 圆台回望',D,(-4.32,-4.42,1.83),(9.5,-25.36,5.69),19.4),
 ('steps','C 楼 · 正门台阶',C,(26.65,-35.71,2.48),(2.892,-14.882,7.34),28.8),
 ('facade','C 楼 · 日月广场',C,(73.93,-98.541,2.102),(9.168,-11.2,21.633),23.62),
 ('crest','校徽石 · 北广场',S,(-72.91,97.96,1.78),(-64.9,99.02,1.26),40.8),
 ('s','S 楼 · 北入口',S,(-22.85,83.9,1.77),(-25.5,66.18,4.48),23.7),
 ('e','E 楼 · 南廊檐下',E,(-2.192,-32.648,1.847),(-6.914,-26.248,3.724),22.1),
 ('lib','图书馆 · 水岸连桥',L,(54,17.5,3.8),(17,-2,11.7),24.0),
 ('no1','南区 · 外廊楼',Y,(-63.715,14.685,1.762),(-48.12,2.411,8.586),19.97),
 ('ball','西篮球场 · 步道入口',W,(-411,118.28,1.76),(-402.8,117.38,.98),23),
 ('center','日月广场 · 中轴俯视',C,(-91,-177,132),(0,-35,11),33),
 ('north','图书馆 · 临水北翼',L,(6.5,126.7,3.25),(.15,43.64,10.24),28.3),
 ('plan','全校 · 正北总平面',W,(-15,175.5,1450),(-15,175.5,0),35),
]
GROUPS={
 'Terrain':'01   地形与水面','Paths':'02   道路与广场','Teaching':'03   教学区与连廊','Landmarks':'04   校门与地标',
 'Sports':'05   运动场','Residence':'06   生活区','Housing':'07   周边建筑','Trees':'08   林木','Details':'09   街道与小品',
 'Camera':'10   取景机位','Light':'11   日光'}
FOCUS={'e':'E 楼','s':'S 楼','c':'C 楼与南阶','lib':'图书馆','no1':'南区外廊楼','quyuan':'我爱曲园与师说',
 's_landings':'北广场与校徽石','music':'音乐学院','sun':'阳光会场','north_facility':'音乐厅与连廊'}
ds=(-182.,156.,-6.7);bs=(-56.2257,148.28,-6.7);ms=(18.0768,94.2856,-6.7);fs=(-296.0059,151.2148,-6.7)
SHOTS.extend([
 ('dEnd','D 楼 · 端墙顶框',ds,(75,26,2.1),(53,10,9.4),23),
 ('dEntry','阳光会场 · 北穿廊',ds,(11.25,26.4,1.67),(10.45,12.6,1.73),24),
 ('underD','阳光会场 · 平穿廊',ds,(10.67,13,1.708),(10.35,-.95,1.848),21),
 ('northD','阳光会场 · 向北',ds,(10.57,3,1.718),(10.47,19,1.74),23),
 ('bDoor','B 楼 · 门前',bs,(-9,-27,1.8),(3,-11.5,5),24),
 ('bGlass','B 楼 · 玻璃梯间',bs,(16,-31,2.35),(27,-11.5,8.7),23),
 ('artDoor','艺术馆 · 入口',ms,(-8.72,15.4,1.63),(-2.65,6.1,3.02),26),
 ('artSky','艺术馆 · 圆形采光格栅',ms,(-7.6,20.52,5.28),(-7.78,11.9,17.3),18),
 ('artCourt','艺术馆 · 内院',ms,(12,33.35,2.02),(-10,11.6,7.3),21),
 ('gCourt','西北院 · 架空廊',fs,(7,-7,1.84),(-17,7,7.55),23),
 ('gEnd','西北院 · 梯间',fs,(-6,-2,1.87),(-12,16,8.94),22)])
def enu(site,p):
    x,y,a=site;c=math.cos(math.radians(a));s=math.sin(math.radians(a))
    return Vector((x+c*p[0]-s*p[1],y+s*p[0]+c*p[1],p[2]))
def add_collection(parent,name,k):
    c=bpy.data.collections.new(name);parent.children.link(c);c.color_tag='COLOR_%02d'%(k%8+1);return c
def setup(scene):
    scene.name=name
    scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1.;scene.unit_settings.length_unit='METERS'
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=96;scene.cycles.use_adaptive_sampling=True
    scene.cycles.adaptive_threshold=.014;scene.cycles.adaptive_min_samples=12
    scene.cycles.max_bounces=7;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3
    scene.cycles.transparent_max_bounces=10
    scene.cycles.use_denoising=True;scene.cycles.denoiser='OPENIMAGEDENOISE'
    scene.cycles.denoising_use_gpu=False;scene.cycles.sample_clamp_indirect=6
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.render.resolution_x=2560;scene.render.resolution_y=1440;scene.render.resolution_percentage=100
    scene.render.film_transparent=False;scene.render.filepath='//stills/curve-'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=.34
    scene['coordinate_system']='X east, Y north, Z up / 1 unit = 1 m'
    scene['scope']='曲阜师范大学日照校区，按实拍估绘。非官方测绘。'
    scene['glb_sha256']=json.loads(G.with_suffix('.json').read_text('utf8'))['sha256']
    with G.open('rb')as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=scene['glb_sha256']:raise RuntimeError('GLB checksum mismatch')
def organize(scene):
    with G.open('rb')as f:
        f.seek(12);sl=int.from_bytes(f.read(4),'little');f.seek(20);src=json.loads(f.read(sl))
    top=src['scenes'][src.get('scene',0)]['nodes']
    sem={src['nodes'][i]['name']:src['nodes'][i]for i in top}
    roots={o.name:o for o in scene.objects if o.parent is None}
    print('ROOT',len(roots),'OBJECTS',len(scene.objects),'TEX',len(bpy.data.images),flush=True)
    if set(roots)!=set(sem):raise RuntimeError(('GLB hierarchy',sorted(set(sem)-set(roots))[:15],sorted(set(roots)-set(sem))[:15]))
    old=list(scene.collection.children)
    groups={k:add_collection(scene.collection,v,i)for i,(k,v)in enumerate(GROUPS.items())}
    links={}
    for key,root in roots.items():
        district=sem[key]['extras']['district']
        col=groups[district]
        if key in FOCUS:col=add_collection(col,FOCUS[key]+' / '+key,3)
        tree=[root]+list(root.children_recursive)
        for obj in tree:
            if obj.name in links:raise RuntimeError('Duplicate object '+obj.name)
            links[obj.name]=col
            if obj.type=='EMPTY':obj.empty_display_type='PLAIN_AXES';obj.empty_display_size=.22
    if len(links)!=len(scene.objects):raise RuntimeError('Unowned geometry')
    for key,col in links.items():
        obj=bpy.data.objects[key]
        for old_col in list(obj.users_collection):old_col.objects.unlink(obj)
        col.objects.link(obj)
    for c in old:
        if len(c.all_objects)==0:bpy.data.collections.remove(c)
    return groups
def sun(scene,groups):
    world=bpy.data.worlds.new('日照 · 午后');scene.world=world
    if (getattr(bpy.app,'version',(0,0,0))<(5,0,0) or world.node_tree is None) and hasattr(world,'use_nodes'):
        world.use_nodes=True
    nt=world.node_tree;nt.nodes.clear()
    def node(kind,x,y,label):
        n=nt.nodes.new('ShaderNode'+kind);n.location=x,y;n.label=label;return n
    coord=node('TexCoord',-980,50,'天空');rot=node('Mapping',-770,50,'方位')
    tex=node('TexEnvironment',-540,50,'Kloofendal 48d / Poly Haven')
    hdr=P/'sky.hdr'
    tex.image=bpy.data.images.load(str(hdr));tex.image.pack();tex.image.filepath='//sky.hdr'
    bg=node('Background',-140,50,'天空散射');out=node('OutputWorld',100,50,'环境')
    az=-42;alt=33
    rot.inputs['Rotation'].default_value.z=math.radians(-34.19-az)
    bg.inputs['Strength'].default_value=.672
    nt.links.new(coord.outputs['Generated'],rot.inputs['Vector'])
    nt.links.new(rot.outputs['Vector'],tex.inputs['Vector'])
    nt.links.new(tex.outputs['Color'],bg.inputs['Color'])
    nt.links.new(bg.outputs[0],out.inputs[0])
    src=Vector((math.cos(math.radians(az)),math.sin(math.radians(az)),math.tan(math.radians(alt))))
    light=bpy.data.lights.new('日光','SUN')
    light.angle=math.radians(1.29);light.energy=3.22;light.color=(1.,.855,.71)
    lamp=bpy.data.objects.new('午后 · 主光',light)
    groups['Light'].objects.link(lamp);lamp.location=(150,-240,150)
    lamp.rotation_euler=(-src).to_track_quat('-Z','Y').to_euler()
    # Keyed lights let each still use the time of day appropriate for its facade.
    lp=node('LightPath',-920,-375,'摄影背景')
    gate=node('Math',-665,-382,'只在总平面和鸟瞰中使用');gate.operation='MULTIPLY'
    try:
        mix=node('Mix',-340,-170,'深色画板')
        mix.data_type='RGBA'
        mix_fac=mix.inputs[0]
        rgba_in=[s for s in mix.inputs if s.type=='RGBA']
        mix_a,mix_b=rgba_in[0],rgba_in[1]
        mix_out=next(s for s in mix.outputs if s.type=='RGBA')
    except RuntimeError:
        mix=node('MixRGB',-340,-170,'深色画板')
        mix_fac,mix_a,mix_b,mix_out=mix.inputs[0],mix.inputs[1],mix.inputs[2],mix.outputs[0]
    mix_b.default_value=(.044,.055,.066,1)
    nt.links.new(lp.outputs['Is Camera Ray'],gate.inputs[0])
    nt.links.new(gate.outputs[0],mix_fac)
    nt.links.new(tex.outputs['Color'],mix_a)
    nt.links.new(mix_out,bg.inputs['Color'])
    for i,(tag,*_)in enumerate(SHOTS,1):
        az,alt,lightpower,intensity={
            'overview':(-63,38,3.34,.69),'plan':(-49,56,3.15,.72),
            's':(125,27,2.66,.665),'e':(-67,31,3.01,.685),'no1':(151,19,2.2,.57),
            'crest':(151,24,1.74,.445),'north':(105,28,2.33,.612),
            'words':(-65,29,1.94,.597),'arc':(-69,31,2.65,.661),'sail':(-63,39,2.71,.666),
            'ball':(148,28,2.65,.673),'stage':(135,42,2.15,.966),'sun':(-42,33,2.26,.898),
            'bridge':(-54,28,3.25,.821),'hall':(-40,33,3.55,.672),'music':(-41,32,2.83,.641),
            'steps':(-40,28,2.87,.728),'facade':(-56,29,3.46,.687),'lib':(-21,28,3.28,.715),
        }.get(tag,(-42,33,3.22,.672))
        src=Vector((math.cos(math.radians(az)),math.sin(math.radians(az)),math.tan(math.radians(alt))))
        lamp.rotation_euler=(-src).to_track_quat('-Z','Y').to_euler()
        lamp.keyframe_insert(data_path='rotation_euler',frame=i)
        light.energy=lightpower;light.keyframe_insert(data_path='energy',frame=i)
        for sock,val in [(rot.inputs['Rotation'],(0,0,math.radians(-34.19-az))),(bg.inputs['Strength'],intensity),(gate.inputs[1],float(tag in ('plan','overview')))]:
            sock.default_value=val;sock.keyframe_insert(data_path='default_value',frame=i)
    # Indoor light strips on the actual underside of the through passage (6th strip centered in bay 6, clear of the y>=17.495 overhang).
    for i,(y,z,watts)in enumerate([(1.19,-1.825,48),(4.06,-1.074,157),(6.14,-.069,183),(9.78,1.055,156),(13.58,2.18,139),(16.04,3.34,165)]):
        strip=bpy.data.lights.new('D 楼 · 穿堂灯 %02d'%(i+1),'AREA')
        strip.energy=watts;strip.color=(.913,.959,1.)
        strip.shape='RECTANGLE';strip.size=2.54;strip.size_y=.65
        o=bpy.data.objects.new(strip.name,strip);groups['Light'].objects.link(o)
        o.location=enu(D,(10.473,y,3.47));o.rotation_euler.z=math.radians(-6.7)
    # Keep the tilted fill disc fully beneath the Art Hall portico coffered ceiling beams (z < 6.18 m).
    fill=bpy.data.lights.new('艺术馆 · 廊下反光','AREA')
    fill.energy=620;fill.shape='DISK';fill.size=3.0;fill.color=(1,.954,.894)
    ob=bpy.data.objects.new(fill.name,fill);groups['Light'].objects.link(ob)
    ob.location=enu(ms,(-3,12.9,4.60))
    ob.rotation_euler=(enu(ms,(-3,6,2.75))-ob.location).to_track_quat('-Z','Y').to_euler()
def cameras(scene,groups):
    records=[]
    scene.frame_start=1;scene.frame_end=len(SHOTS)
    for i,(tag,label,site,at,to,mm) in enumerate(SHOTS,1):
        pos,target=enu(site,at),enu(site,to)
        title=f'{i:02}  {label}'
        data=bpy.data.cameras.new(title);data.lens=mm;data.sensor_width=36;data.sensor_fit='HORIZONTAL'
        data.clip_start=.06 if tag not in ('overview','center') else 1.
        data.clip_end=4500;data.display_size=.78
        cam=bpy.data.objects.new(title,data);groups['Camera'].objects.link(cam)
        cam.location=pos;cam.rotation_euler=(target-pos).to_track_quat('-Z','Y').to_euler()
        if tag=='overview':data.shift_x=-.005;data.shift_y=-.039
        if tag=='plan':
            cam.rotation_euler=(0,0,0);data.type='ORTHO';data.ortho_scale=2048
        cam['shot_code']=tag;cam['target_m']=list(target);cam['label_zh']=label
        mark=scene.timeline_markers.new(title,frame=i);mark.camera=cam
        if i==1:scene.camera=cam
        records.append(dict(code=tag,title=label,frame=i,blender_xyz_m=list(pos),target_xyz_m=list(target),lens_mm=mm if data.type=='PERSP'else None,projection=data.type,ortho_width_m=data.ortho_scale if data.type=='ORTHO'else None))
    scene.frame_set(1)
    return records
def create(dst):
    if dst.exists():raise FileExistsError('Choose a new output .blend file')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene;setup(scene)
    print('IMPORT',G,flush=True)
    r=bpy.ops.import_scene.gltf(filepath=str(G),import_pack_images=True,merge_vertices=False,import_shading='NORMALS')
    if 'FINISHED'not in r:raise RuntimeError('glTF import failed')
    groups=organize(scene)
    sun(scene,groups)
    records=cameras(scene,groups)
    for im in bpy.data.images:
        if im.source=='FILE' and im.users:
            if not im.packed_file:im.pack()
            if not im.packed_file:raise RuntimeError(('Missing texture',im.name))
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=None
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active;v.clip_end=5500;v.clip_start=.08
                v.overlay.show_overlays=False;v.shading.type='SOLID';v.shading.color_type='TEXTURE'
                v.shading.light='STUDIO';v.shading.show_cavity=True;v.shading.cavity_type='WORLD'
                v.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
                v.region_3d.view_location=Vector((-145,112,0));v.region_3d.view_distance=1230
                v.region_3d.view_perspective='CAMERA';v.region_3d.view_camera_zoom=2
    note=bpy.data.texts.new('00 · 先读这里')
    note.write('曲园十二月 / 曲阜师范大学日照校区 · 第三版\n\n场景米制，X 东、Y 北、Z 上。时间轴每一帧切换到一台相机，可直接 F12 渲染当前画面。\n单独编辑时在大纲里按分区选择。物件会共享网格和材质，请按需转为单用户副本。\n模型按实拍估绘，楼名、尺寸与未见立面未逐项实测。非官方作品。地理数据 © OpenStreetMap contributors，天空 Poly Haven。详细资料见随附 README 与 credits.txt。\n\n'+'\n'.join('%02d   %s'%(r['frame'],r['title'])for r in records))
    bpy.context.preferences.filepaths.save_version=0
    print('PACK',len(bpy.data.images),len(scene.objects),len(bpy.data.meshes),flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(dst),compress=True)
    dst.with_name('cameras.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),'utf8')
    print('SAVED',dst,dst.stat().st_size,flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',type=Path,default=P/'QFNU-Rizhao-v3.1.blend')
    opt=parser.parse_args(sys.argv[sys.argv.index('--')+1:]if '--' in sys.argv else [])
    create(opt.output.resolve())
