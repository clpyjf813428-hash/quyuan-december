"""Build two polished stylized 3D character skin GLBs for Quyuan Rizhao 3D Web Walk in Blender 5.3:
  1. skin-yellow.glb : Cute chubby golden-yellow pear creature (小黄胖)
  2. skin-girl.glb   : Cute stylized winter bob-hair girl with red scarf & black coat (红围巾女生)

v2 Visual Polish:
  - Smooth rounded dome head, seamless spherical shoulders, richer golden-yellow + properly seated
    cream belly patch on 小黄胖.
  - Continuous silky-smooth single-shell asymmetric chestnut bob hair (no vertical ridges!),
    aspect-corrected HUGE sparkling anime eyes + visible eyebrows + cute rosy cheeks, sleeker scarf
    and rounded coat shoulders on 红围巾女生.
"""
import math
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "campus" / "extras"
WORK_DIR = REPO_ROOT / "build" / "extras"

if "--textures-only" not in sys.argv:
    import bpy
    import bmesh
    from mathutils import Vector
else:
    from PIL import Image, ImageDraw, ImageFilter


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color=(0.8, 0.8, 0.8, 1.0), roughness=0.55, metallic=0.0,
             image_path=None, emission=None, emission_strength=0.0, coat=0.0,
             backface_culling=True):
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = bool(backface_culling)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if image_path is not None:
        img = bpy.data.images.load(str(image_path), check_existing=False)
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def smooth_obj(obj):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def link_obj(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name, location=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = location
    return link_obj(e, parent)


def create_lathe_mesh(name, profile_fn, n_u=48, n_v=40, mat=None, parent=None, loc=(0, 0, 0), front_planar_uv=False):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings = []
    z0, _, _, _, y0 = profile_fn(0.0)
    v_bot = bm.verts.new((0.0, y0, z0))

    for iv in range(1, n_v):
        vf = iv / n_v
        z, rx, ry_f, ry_b, y_off = profile_fn(vf)
        ring = []
        for iu in range(n_u):
            th = (iu / n_u) * 2.0 * math.pi
            cx = math.cos(th)
            sy = math.sin(th)
            ry = ry_f if sy < 0 else ry_b
            ring.append(bm.verts.new((rx * cx, y_off + ry * sy, z)))
        rings.append((vf, ring))

    z1, _, _, _, y1 = profile_fn(1.0)
    v_top = bm.verts.new((0.0, y1, z1))

    _, r0 = rings[0]
    for iu in range(n_u):
        iu2 = (iu + 1) % n_u
        bm.faces.new((v_bot, r0[iu2], r0[iu]))
    for ir in range(len(rings) - 1):
        _, ra = rings[ir]
        _, rb = rings[ir + 1]
        for iu in range(n_u):
            iu2 = (iu + 1) % n_u
            bm.faces.new((ra[iu], ra[iu2], rb[iu2], rb[iu]))
    _, rl = rings[-1]
    for iu in range(n_u):
        iu2 = (iu + 1) % n_u
        bm.faces.new((rl[iu], rl[iu2], v_top))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    if front_planar_uv:
        # Undistorted 1:1 front planar UV for faces (-Y side maps centered in [0.1..0.9], +Y back maps to pure skin edge)
        span = max(1e-5, z1 - z0)
        zc = 0.5 * (z0 + z1)
        for f in bm.faces:
            # Check if face is on front hemisphere (-Y)
            is_front = sum(lp.vert.co.y for lp in f.loops) < 0.02 * len(f.loops)
            for lp in f.loops:
                co = lp.vert.co
                if is_front:
                    u = 0.5 + (co.x / (span * 1.08))
                    v = 0.5 + ((co.z - zc) / (span * 1.08))
                    lp[uv_layer].uv = (max(0.02, min(0.98, u)), max(0.02, min(0.98, v)))
                else:
                    lp[uv_layer].uv = (0.04, 0.04)  # clean pure skin corner
    else:
        for f in bm.faces:
            us = []
            for loop in f.loops:
                co = loop.vert.co
                ang = math.atan2(co.x, -co.y)
                u = 0.5 + ang / (2.0 * math.pi)
                v = (co.z - z0) / max(1e-5, (z1 - z0))
                us.append((loop, u, v))
            u_vals = [u for _, u, _ in us]
            if max(u_vals) - min(u_vals) > 0.5:
                us = [(lp, u + 1.0 if u < 0.5 else u, v) for lp, u, v in us]
            for lp, u, v in us:
                lp[uv_layer].uv = (u, v)

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    smooth_obj(obj)
    return link_obj(obj, parent)


def create_ellipsoid(name, radii=(0.1, 0.1, 0.1), loc=(0, 0, 0), rot=(0, 0, 0),
                     mat=None, parent=None, segs=24, rings=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x *= radii[0]
        v.co.y *= radii[1]
        v.co.z *= radii[2]
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    smooth_obj(obj)
    return link_obj(obj, parent)


def create_tube(name, points, radii, n_u=18, mat=None, parent=None, cap_start=True, cap_end=True,
                round_start=False, closed=False):
    """Smooth tapered tube with optional hemispherical rounded start cap or welded closed loop."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [Vector(p) for p in points]
    rads = [r if isinstance(r, (tuple, list)) else (r, r) for r in radii]

    if closed:
        # Remove duplicated closing endpoint if caller passed pts[-1] == pts[0]
        if len(pts) > 2 and (pts[-1] - pts[0]).length < 1e-6:
            pts = pts[:-1]
            rads = rads[:-1]
        cap_start = False
        cap_end = False
        round_start = False

    # Optionally prepend 3 rounded dome rings at start so shoulder joins seamlessly!
    if round_start and len(pts) >= 2:
        t0 = (pts[1] - pts[0]).normalized()
        rx0, ry0 = rads[0]
        r_avg = 0.5 * (rx0 + ry0)
        extra_pts = []
        extra_rads = []
        for frac in (0.92, 0.65, 0.30):
            ang = frac * math.pi * 0.5
            extra_pts.append(pts[0] - t0 * (r_avg * math.sin(ang)))
            c = max(0.08, math.cos(ang))
            extra_rads.append((rx0 * c, ry0 * c))
        pts = extra_pts + pts
        rads = extra_rads + rads

    n = len(pts)
    tangents = []
    for i in range(n):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(t)

    # Build stable parallel-transport frames so tubes never twist
    t_first = tangents[0]
    ref = Vector((0, 1, 0)) if abs(t_first.y) < 0.85 else Vector((1, 0, 0))
    u_vec = t_first.cross(ref).normalized()
    v_vec = t_first.cross(u_vec).normalized()

    frames = []
    for i in range(n):
        t = tangents[i]
        u_vec = (u_vec - t * u_vec.dot(t)).normalized()
        v_vec = t.cross(u_vec).normalized()
        frames.append((u_vec.copy(), v_vec.copy()))

    # For closed loops, distribute any accumulated parallel-transport holonomy twist cleanly to zero!
    if closed and n >= 3:
        t0 = tangents[0]
        u_end = (u_vec - t0 * u_vec.dot(t0)).normalized()
        u0, v0 = frames[0]
        twist = math.atan2(u_end.dot(v0), u_end.dot(u0))
        if abs(twist) > 1e-9:
            adjusted = []
            for i, (ui, vi) in enumerate(frames):
                ang = -twist * (i / n)
                ca, sa = math.cos(ang), math.sin(ang)
                adjusted.append((ui * ca + vi * sa, -ui * sa + vi * ca))
            frames = adjusted

    rings = []
    for i, p in enumerate(pts):
        ui, vi = frames[i]
        rx, ry = rads[i]
        v_param = i / n if closed else i / max(1, n - 1)
        ring = []
        for k in range(n_u):
            th = (k / n_u) * 2.0 * math.pi
            co = p + ui * (rx * math.cos(th)) + vi * (ry * math.sin(th))
            ring.append(bm.verts.new(co))
        rings.append((v_param, ring))

    seg_count = n if closed else (n - 1)
    for i in range(seg_count):
        vf0, r0 = rings[i]
        if closed and i == n - 1:
            vf1, r1 = 1.0, rings[0][1]
        else:
            vf1, r1 = rings[i + 1]
        for k in range(n_u):
            k2 = (k + 1) % n_u
            u0 = k / n_u
            u1 = (k + 1) / n_u
            f = bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))
            for lp, (u, v) in zip(f.loops, [(u0, vf0), (u1, vf0), (u1, vf1), (u0, vf1)]):
                lp[uv_layer].uv = (u, v)

    if cap_start:
        p0 = bm.verts.new(pts[0])
        for k in range(n_u):
            k2 = (k + 1) % n_u
            f0 = bm.faces.new((p0, rings[0][1][k2], rings[0][1][k]))
            for lp in f0.loops:
                lp[uv_layer].uv = (0.5, 0.0)
    if cap_end:
        p1 = bm.verts.new(pts[-1])
        for k in range(n_u):
            k2 = (k + 1) % n_u
            f1 = bm.faces.new((rings[-1][1][k], rings[-1][1][k2], p1))
            for lp in f1.loops:
                lp[uv_layer].uv = (0.5, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    if mat:
        obj.data.materials.append(mat)
    smooth_obj(obj)
    return link_obj(obj, parent)


# ==============================================================================
# SKIN 1: 小黄胖 (v2 Polished)
# ==============================================================================
def make_yellow_textures():
    W, H = 1024, 1024
    # Vibrant saturated golden-yellow gradient matching reference!
    img = Image.new("RGB", (W, H), (255, 186, 0))
    px = img.load()
    for y in range(H):
        v = 1.0 - y / (H - 1)  # 0 bottom .. 1 top
        for x in range(W):
            r = 255
            # Saturated bright sunshine yellow matching reference
            g = int(154 + 54 * min(1.0, max(0.0, (v - 0.08) / 0.88)))
            b = int(0 + 4 * min(1.0, max(0.0, (v - 0.70) / 0.30)))
            px[x, y] = (r, g, b)

    # Large plump uniform cream belly oval seated naturally on the bulging belly
    belly = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(belly)
    cx, cy = int(W * 0.5), int(H * (1.0 - 0.370))
    rx, ry = int(W * 0.168), int(H * 0.228)
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(252, 240, 222, 255))
    belly = belly.filter(ImageFilter.GaussianBlur(radius=11))
    img = Image.alpha_composite(img.convert("RGBA"), belly).convert("RGB")
    body_tex = WORK_DIR / "yellow_body.png"
    img.save(body_tex, "PNG")

    # Smooth golden -> dark olive-brown paw/ankle gradient
    lim = Image.new("RGB", (128, 256))
    lpx = lim.load()
    for y in range(256):
        v = 1.0 - y / 255.0
        t = max(0.0, min(1.0, (v - 0.66) / 0.28))
        t = t * t * (3 - 2 * t)
        r = int(255 * (1 - t) + 74 * t)
        g = int(172 * (1 - t) + 56 * t)
        b = int(2 * (1 - t) + 28 * t)
        for x in range(128):
            lpx[x, y] = (r, g, b)
    limb_tex = WORK_DIR / "yellow_limb.png"
    lim.save(limb_tex, "PNG")
    return body_tex, limb_tex


def build_skin_yellow():
    clear_scene()
    body_tex = WORK_DIR / "yellow_body.png"
    limb_tex = WORK_DIR / "yellow_limb.png"

    mat_body = make_mat("YellowBody", roughness=0.46, image_path=body_tex)
    mat_limb = make_mat("YellowLimb", roughness=0.48, image_path=limb_tex)
    mat_foot = make_mat("YellowFoot", base_color=(0.11, 0.072, 0.028, 1.0), roughness=0.52)
    mat_iris = make_mat("GreenIris", base_color=(0.13, 0.56, 0.10, 1.0), roughness=0.16, coat=0.7)
    mat_pupil = make_mat("BlackPupil", base_color=(0.012, 0.014, 0.016, 1.0), roughness=0.05, coat=0.95)
    mat_shine = make_mat("EyeShine", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.04,
                         emission=(1.0, 1.0, 1.0, 1.0), emission_strength=1.0)
    mat_mouth = make_mat("MouthDark", base_color=(0.035, 0.022, 0.010, 1.0), roughness=0.42)

    root = make_empty("Root")
    body_pivot = make_empty("Body", (0, 0, 0.34), root)

    # Smooth chubby pear silhouette with ROUNDED dome crown (no pointy egg!)
    def pear_profile(vf):
        z = -0.02 + 1.22 * vf  # world Z: 0.32 .. 1.54
        if vf < 0.14:
            t = vf / 0.14
            s = math.sin(t * math.pi * 0.5)
            rx = 0.03 + 0.34 * (s ** 0.68)
            ry_f = 0.03 + 0.32 * (s ** 0.68)
            ry_b = 0.03 + 0.30 * (s ** 0.68)
            y_off = -0.01 * t
        elif vf < 0.44:
            t = (vf - 0.14) / 0.30
            bump = math.sin(t * math.pi)
            rx = 0.37 + 0.065 * bump - 0.03 * t
            ry_f = 0.35 + 0.080 * bump - 0.04 * t
            ry_b = 0.33 + 0.045 * bump - 0.04 * t
            y_off = -0.015 - 0.022 * bump
        elif vf < 0.84:
            t = (vf - 0.44) / 0.40
            st = t * t * (3 - 2 * t)
            rx = 0.34 * (1 - st) + 0.195 * st
            ry_f = 0.31 * (1 - st) + 0.185 * st
            ry_b = 0.29 * (1 - st) + 0.185 * st
            y_off = -0.015 * (1 - st) - 0.022 * st
        else:
            # Nice round spherical head cap (cosine exponent 0.45 -> soft wide dome!)
            t = (vf - 0.84) / 0.16
            c = max(0.0, math.cos(t * math.pi * 0.5))
            s = c ** 0.46
            rx = 0.195 * s
            ry_f = 0.185 * s
            ry_b = 0.185 * s
            y_off = -0.022
        return (z, rx, ry_f, ry_b, y_off)

    create_lathe_mesh("TorsoMesh", pear_profile, n_u=48, n_v=44, mat=mat_body, parent=body_pivot)

    # Head/Face (embedded gently into rounded head crown; +X = anatomical LEFT facing -Y)
    head = make_empty("Head", (0, 0, 1.00), body_pivot)  # world Z = 1.34
    for side in (1, -1):
        ex = side * 0.106
        ey = -0.186
        ez = 0.045
        ang = side * math.radians(-22)
        eye_g = make_empty(f"Eye_{'L' if side > 0 else 'R'}", (ex, ey, ez), head)
        eye_g.rotation_euler = (math.radians(-8), 0, ang)
        # Embedded smooth green iris ring + glossy black pupil + cute white catchlight
        create_ellipsoid(f"Iris_{side}", (0.048, 0.020, 0.052), (0, 0.008, 0), mat=mat_iris, parent=eye_g, segs=22, rings=14)
        create_ellipsoid(f"Pupil_{side}", (0.030, 0.018, 0.033), (0, -0.004, 0), mat=mat_pupil, parent=eye_g, segs=20, rings=12)
        create_ellipsoid(f"Shine_{side}", (0.010, 0.007, 0.011), (-0.012, -0.019, 0.013), mat=mat_shine, parent=eye_g, segs=12, rings=8)

    # Subtle cute deadpan curved smile
    smile_pts, smile_rads = [], []
    for k in range(11):
        t = (k / 10.0) * 2.0 - 1.0
        smile_pts.append((t * 0.076, -0.214 + 0.018 * (t * t), -0.046 + 0.012 * (t * t)))
        smile_rads.append(0.0062 if abs(t) < 0.85 else 0.0038)
    create_tube("Smile", smile_pts, smile_rads, n_u=10, mat=mat_mouth, parent=head)

    # Articulated Stubby Arms (+X = ArmL, -X = ArmR matching anatomical left & play-extras.js!)
    for side, nm in ((1, "ArmL"), (-1, "ArmR")):
        arm_p = make_empty(nm, (side * 0.255, -0.015, 0.65), body_pivot)  # world Z = 0.99
        pts = [
            (0.0, 0.0, 0.02),
            (side * 0.105, -0.01, -0.05),
            (side * 0.165, -0.02, -0.20),
            (side * 0.175, -0.03, -0.37),
            (side * 0.155, -0.04, -0.47),
        ]
        rads = [0.092, 0.094, 0.084, 0.068, 0.048]
        create_tube(f"{nm}_Mesh", pts, rads, n_u=18, mat=mat_limb, parent=arm_p, round_start=True)
        for fi, (fx, fy, fz) in enumerate([
            (side * 0.135, -0.062, -0.502),
            (side * 0.155, -0.042, -0.518),
            (side * 0.172, -0.020, -0.505),
        ]):
            create_ellipsoid(f"{nm}_F{fi}", (0.017, 0.019, 0.034), (fx, fy, fz),
                             rot=(0.15, side * -0.15, 0), mat=mat_foot, parent=arm_p, segs=12, rings=8)

    # Articulated Chubby Legs & Webbed Feet (+X = LegL, -X = LegR)
    for side, nm in ((1, "LegL"), (-1, "LegR")):
        leg_p = make_empty(nm, (side * 0.170, 0.0, 0.43), root)
        pts = [
            (0.0, 0.0, 0.05),
            (side * 0.022, 0.0, -0.13),
            (side * 0.048, -0.005, -0.28),
            (side * 0.062, -0.010, -0.385),
        ]
        rads = [0.118, 0.094, 0.070, 0.052]
        create_tube(f"{nm}_Mesh", pts, rads, n_u=18, mat=mat_limb, parent=leg_p, round_start=True)
        fx0, fy0, fz0 = side * 0.064, -0.065, -0.404
        create_ellipsoid(f"{nm}_FootMain", (0.078, 0.125, 0.026), (fx0, fy0, fz0),
                         rot=(0, 0, side * -0.16), mat=mat_foot, parent=leg_p, segs=18, rings=10)
        for ti, (dx, dy, ang) in enumerate([(-0.042, -0.085, 0.24), (0.0, -0.105, 0.0), (0.042, -0.085, -0.24)]):
            create_ellipsoid(f"{nm}_Toe{ti}", (0.024, 0.054, 0.018), (fx0 + dx, fy0 + dy, -0.410),
                             rot=(0, 0, ang), mat=mat_foot, parent=leg_p, segs=12, rings=8)

    glb_path = OUT_DIR / "skin-yellow.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
    )
    print(f"[EXPORTED] {glb_path.name} ({glb_path.stat().st_size} B)")
    return glb_path


# ==============================================================================
# SKIN 2: 红围巾女生 (v2 Polished — Smooth Single-Shell Bob + Huge Sparkling Eyes)
# ==============================================================================
def make_girl_textures():
    # 1. Undistorted 1:1 planar front-face texture (1024x1024, maps x/z directly at 1:1!)
    # Head spans z in [0, 0.42], x in [-0.19, +0.19].
    # Planar UV maps u = 0.5 + x/(0.42*1.08), v = 0.5 + (z - 0.21)/(0.42*1.08)
    # PIL y = (1 - v) * 1024 -> head center (z=0.21) is at y=512; head height 0.42 spans 948 px!
    W, H = 1024, 1024
    skin_rgb = (253, 224, 206)
    img = Image.new("RGBA", (W, H), (*skin_rgb, 255))

    # Warm soft rosy cheek blush
    blush = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blush)
    for side in (-1, 1):
        bx = int(W * (0.5 + side * 0.21))
        by = int(H * 0.655)
        bd.ellipse((bx - 76, by - 46, bx + 76, by + 46), fill=(246, 146, 142, 130))
    blush = blush.filter(ImageFilter.GaussianBlur(radius=30))
    img = Image.alpha_composite(img, blush)
    d = ImageDraw.Draw(img)

    # HUGE cute Pixar / blind-box sparkling dark-brown eyes (1:1 undistorted!)
    for side in (-1, 1):
        ex = int(W * (0.5 + side * 0.172))
        ey = int(H * 0.555)
        ew, eh = 82, 74
        # Clean bright sclera
        d.ellipse((ex - ew, ey - eh, ex + ew, ey + eh), fill=(254, 252, 254, 255))
        # Soft top eyelid shadow on upper sclera
        d.pieslice((ex - ew, ey - eh, ex + ew, ey + eh), 192, 348, fill=(228, 214, 218, 255))
        # Rich dark espresso iris (big & adorable!)
        irx, iry = 62, 64
        d.ellipse((ex - irx, ey - iry + 4, ex + irx, ey + iry + 4), fill=(44, 20, 11, 255))
        # Warm amber-chestnut lower iris crescent
        d.ellipse((ex - 44, ey + 8, ex + 44, ey + 58), fill=(134, 70, 36, 255))
        # Deep glossy black pupil
        d.ellipse((ex - 32, ey - 28, ex + 32, ey + 32), fill=(12, 7, 5, 255))
        # Dual crisp specular catchlights (big top-left + cute lower-right sparkle!)
        d.ellipse((ex - 38, ey - 40, ex - 6, ey - 8), fill=(255, 255, 255, 255))
        d.ellipse((ex + 16, ey + 16, ex + 34, ey + 34), fill=(255, 250, 245, 245))
        # Bold curved dark upper eyelash arch + cute outer wing flick
        d.arc((ex - ew - 6, ey - eh - 6, ex + ew + 6, ey + eh - 4), 186, 354, fill=(28, 15, 9, 255), width=18)
        d.arc((ex - ew - 2, ey - eh - 2, ex + ew + 2, ey + eh), 194, 346, fill=(20, 10, 6, 255), width=14)
        d.line([(ex + side * (ew - 8), ey - 18), (ex + side * (ew + 24), ey - 36)], fill=(26, 14, 9, 255), width=12)
        # Cute subtle lower lashes
        d.arc((ex - ew + 10, ey - eh + 14, ex + ew - 10, ey + eh + 6), 25, 155, fill=(116, 72, 58, 185), width=5)
        for lx in (-24, 0, 24):
            d.line([(ex + lx, ey + eh - 2), (ex + lx + (side * 4), ey + eh + 10)], fill=(84, 50, 38, 175), width=4)
        # Clean curved chestnut eyebrow well above the eye
        eb_y = ey - 114
        d.arc((ex - 68, eb_y - 16, ex + 68, eb_y + 42), 205, 335, fill=(84, 48, 32, 248), width=18)

    # Subtle cute nose shade + smiling coral-peach lips
    nx, ny = int(W * 0.5), int(H * 0.675)
    d.ellipse((nx - 14, ny - 7, nx + 14, ny + 7), fill=(234, 176, 154, 140))

    mx, my = int(W * 0.5), int(H * 0.770)
    d.ellipse((mx - 58, my - 12, mx + 58, my + 24), fill=(236, 140, 130, 225))
    d.arc((mx - 64, my - 34, mx + 64, my + 22), 18, 162, fill=(182, 78, 72, 245), width=9)
    d.ellipse((mx - 20, my + 4, mx + 20, my + 16), fill=(254, 210, 202, 180))

    face_tex = WORK_DIR / "girl_face.png"
    img.convert("RGB").save(face_tex, "PNG")

    # 2. Knitted red scarf texture
    sw, sh = 256, 256
    sc = Image.new("RGB", (sw, sh), (198, 22, 28))
    sd = ImageDraw.Draw(sc)
    for y in range(0, sh, 8):
        col = (164, 14, 20) if (y // 8) % 2 == 0 else (218, 36, 42)
        sd.line([(0, y), (sw, y)], fill=col, width=4)
    for x in range(0, sw, 10):
        sd.line([(x, 0), (x, sh)], fill=(146, 12, 18), width=2)
    sc = sc.filter(ImageFilter.GaussianBlur(radius=0.8))
    scarf_tex = WORK_DIR / "girl_scarf.png"
    sc.save(scarf_tex, "PNG")

    # 3. Silky chestnut-brown bob hair texture (smooth gradient + glossy halo highlight)
    hw, hh = 512, 512
    hr = Image.new("RGB", (hw, hh), (74, 44, 30))
    hd = ImageDraw.Draw(hr)
    for x in range(0, hw, 3):
        shade = ((x * 13) % 14) - 7
        hd.line([(x, 0), (x, hh)], fill=(76 + shade, 46 + int(shade * 0.65), 32 + int(shade * 0.5)), width=2)
    sheen = Image.new("RGBA", (hw, hh), (0, 0, 0, 0))
    shd = ImageDraw.Draw(sheen)
    shd.rectangle((0, int(hh * 0.24), hw, int(hh * 0.36)), fill=(154, 102, 74, 82))
    sheen = sheen.filter(ImageFilter.GaussianBlur(radius=18))
    hr = Image.alpha_composite(hr.convert("RGBA"), sheen).convert("RGB")
    hair_tex = WORK_DIR / "girl_hair.png"
    hr.save(hair_tex, "PNG")

    return face_tex, scarf_tex, hair_tex


def create_smooth_bob_hair(mat, parent):
    """Build ONE silky-smooth sculpted asymmetric bob hair shell (zero vertical ridges!)
    with watertight consistent outward winding, true inward normal offset (no crown inversion),
    valid UVs everywhere including front rims, crown-aligned V-axis specular halo, smooth
    C1 hem curve (no 27mm step), and clean clearance around EarL (+X).
    """
    def smoothstep(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Parameterize angle phi around head:
    # phi = 0 is BACK (+Y), phi = -pi/2 is -X (viewer's left / character's right, long sweeping curtain),
    # phi = +pi/2 is +X (viewer's right / character's EarL, tucked cleanly behind & over EarL!),
    # phi = ±pi is FRONT (-Y).
    n_u = 52
    n_v = 24
    phi_min = math.radians(-172.0)
    phi_max = math.radians(172.0)

    crown_outer_co = Vector((0.0, 0.012, 0.448))
    crown_inner_co = Vector((0.0, 0.012, 0.428))

    # 1. Sample smooth outer shell positions first so inner shell can be offset smoothly inward
    outer_pts = []
    crown_rs = []
    vfs = []
    for iv in range(1, n_v + 1):
        vf = iv / n_v  # 0 = crown top -> 1 = bottom hem
        vfs.append(vf)
        crown_r = math.sin(min(1.0, vf * 2.4) * math.pi * 0.5) ** 0.72
        crown_rs.append(crown_r)
        hem_curl = 1.0 - 0.10 * (max(0.0, vf - 0.72) / 0.28) ** 1.5
        row_pts = []
        for iu in range(n_u):
            uf = iu / (n_u - 1)
            phi = phi_min + uf * (phi_max - phi_min)
            sx = math.sin(phi)
            cy = math.cos(phi)  # +1 at back (+Y), -1 at front (-Y)

            # Smooth C1 hem height z_hem(phi):
            # - Front-left forehead curve (-172..-115 deg): rises smoothly to hairline z=0.335 over brow
            # - Long curtain (-115..-65 deg) transitions smoothly across -65..-35 deg to back bob (0.032)
            # - EarL side (+54..+82 deg) arches smoothly behind and over EarL (Z_max=0.225, Y<=0.029)
            #   reaching Z >= 0.248 before phi = 82 deg (behind EarL) and rising to hairline 0.340 over brow.
            if phi < math.radians(-115):
                t_edge = (-math.radians(115) - phi) / math.radians(57)
                z_hem = 0.005 + 0.330 * smoothstep(t_edge)
            elif phi < math.radians(-65):
                z_hem = 0.005
            elif phi < math.radians(-35):
                z_hem = 0.005 + 0.027 * smoothstep((phi - math.radians(-65)) / math.radians(30))
            elif phi < math.radians(54):
                z_hem = 0.032
            elif phi < math.radians(82):
                z_hem = 0.032 + 0.216 * smoothstep((phi - math.radians(54)) / math.radians(28))
            else:
                z_hem = 0.248 + 0.092 * smoothstep((phi - math.radians(82)) / math.radians(90))

            z = 0.448 - (0.448 - z_hem) * (vf ** 1.08)
            left_full = 1.05 - 0.05 * smoothstep((phi - math.radians(-60)) / math.radians(30))
            rx = 0.224 * crown_r * hem_curl * left_full
            ry = 0.214 * crown_r * hem_curl
            y_off = 0.012 - 0.010 * max(0.0, (-phi - 1.2) / 1.8)
            row_pts.append(Vector((rx * sx, y_off + ry * cy, z)))
        outer_pts.append(row_pts)

    # 2. Offset inner shell strictly inward along convex capsule normal around head center (0, 0.012, 0.21):
    #    - Above z=0.21: outward sphere direction from (0, 0.012, 0.21) (always points +Z at crown -> inner goes -Z!)
    #    - Below z=0.21: horizontal radial outward direction (clean cylinder inset, flat hem, zero caustic folds!)
    crown_outer = bm.verts.new(crown_outer_co)
    crown_inner = bm.verts.new(crown_inner_co)
    outer_grid = []
    inner_grid = []
    for iv in range(n_v):
        vf = vfs[iv]
        crown_r = crown_rs[iv]
        thick = 0.018 * (0.65 + 0.35 * crown_r)
        o_row = []
        i_row = []
        for iu in range(n_u):
            p = outer_pts[iv][iu]
            d_out = Vector((p.x, p.y - 0.012, max(0.0, p.z - 0.21)))
            if d_out.length_squared > 1e-12:
                d_out.normalize()
            else:
                d_out = Vector((0.0, 0.0, 1.0))
            pi = p - d_out * thick
            o_row.append(bm.verts.new(p))
            i_row.append(bm.verts.new(pi))
        outer_grid.append((vf, o_row))
        inner_grid.append((vf, i_row))

    def set_uvs(face, coords):
        for lp, uv in zip(face.loops, coords):
            lp[uv_layer].uv = uv

    # 3. Outer surface faces (wound OUTWARD: T_u x T_v; V = 1 - vf so PIL top halo sits at upper crown!)
    vf_first, o0 = outer_grid[0]
    v_first = 1.0 - vf_first
    for iu in range(n_u - 1):
        u0 = iu / (n_u - 1)
        u1 = (iu + 1) / (n_u - 1)
        f = bm.faces.new((crown_outer, o0[iu + 1], o0[iu]))
        set_uvs(f, [(0.5 * (u0 + u1), 1.0), (u1, v_first), (u0, v_first)])
    for iv in range(n_v - 1):
        vf0, ra = outer_grid[iv]
        vf1, rb = outer_grid[iv + 1]
        v0, v1 = 1.0 - vf0, 1.0 - vf1
        for iu in range(n_u - 1):
            u0 = iu / (n_u - 1)
            u1 = (iu + 1) / (n_u - 1)
            f = bm.faces.new((ra[iu], ra[iu + 1], rb[iu + 1], rb[iu]))
            set_uvs(f, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    # 4. Inner surface faces (wound INWARD into head cavity = outward from solid hair volume)
    _, i0 = inner_grid[0]
    for iu in range(n_u - 1):
        u0 = iu / (n_u - 1)
        u1 = (iu + 1) / (n_u - 1)
        f = bm.faces.new((crown_inner, i0[iu], i0[iu + 1]))
        set_uvs(f, [(0.5 * (u0 + u1), 0.12), (u0, 0.10), (u1, 0.10)])
    for iv in range(n_v - 1):
        vf0, ra = inner_grid[iv]
        vf1, rb = inner_grid[iv + 1]
        v0, v1 = 0.02 + 0.16 * (1.0 - vf0), 0.02 + 0.16 * (1.0 - vf1)
        for iu in range(n_u - 1):
            u0 = iu / (n_u - 1)
            u1 = (iu + 1) / (n_u - 1)
            f = bm.faces.new((ra[iu], rb[iu], rb[iu + 1], ra[iu + 1]))
            set_uvs(f, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)])

    # 5. Bottom hem rim (wound DOWNWARD = outward from solid hair volume)
    _, olast = outer_grid[-1]
    _, ilast = inner_grid[-1]
    for iu in range(n_u - 1):
        u0 = iu / (n_u - 1)
        u1 = (iu + 1) / (n_u - 1)
        f = bm.faces.new((olast[iu], olast[iu + 1], ilast[iu + 1], ilast[iu]))
        set_uvs(f, [(u0, 0.02), (u1, 0.02), (u1, 0.06), (u0, 0.06)])

    # 6. Left front rim (iu = 0) and Right front rim (iu = n_u - 1) with valid UVs & outward winding!
    f_lt = bm.faces.new((crown_outer, outer_grid[0][1][0], inner_grid[0][1][0], crown_inner))
    set_uvs(f_lt, [(0.02, 1.0), (0.02, v_first), (0.06, v_first), (0.06, 1.0)])
    f_rt = bm.faces.new((crown_outer, crown_inner, inner_grid[0][1][-1], outer_grid[0][1][-1]))
    set_uvs(f_rt, [(0.98, 1.0), (0.94, 1.0), (0.94, v_first), (0.98, v_first)])
    for iv in range(n_v - 1):
        v0 = 1.0 - outer_grid[iv][0]
        v1 = 1.0 - outer_grid[iv + 1][0]
        f_l = bm.faces.new((outer_grid[iv][1][0], outer_grid[iv + 1][1][0], inner_grid[iv + 1][1][0], inner_grid[iv][1][0]))
        set_uvs(f_l, [(0.02, v0), (0.02, v1), (0.06, v1), (0.06, v0)])
        f_r = bm.faces.new((outer_grid[iv][1][-1], inner_grid[iv][1][-1], inner_grid[iv + 1][1][-1], outer_grid[iv + 1][1][-1]))
        set_uvs(f_r, [(0.98, v0), (0.94, v0), (0.94, v1), (0.98, v1)])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("BobHairShell")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("BobHairShell", me)
    obj.data.materials.append(mat)
    smooth_obj(obj)
    return link_obj(obj, parent)


def build_skin_girl():
    clear_scene()
    face_tex = WORK_DIR / "girl_face.png"
    scarf_tex = WORK_DIR / "girl_scarf.png"
    hair_tex = WORK_DIR / "girl_hair.png"

    mat_face = make_mat("GirlFace", roughness=0.45, image_path=face_tex)
    mat_skin = make_mat("GirlSkin", base_color=(0.985, 0.77, 0.65, 1.0), roughness=0.46)
    mat_hair = make_mat("GirlHair", roughness=0.52, coat=0.10, image_path=hair_tex)
    mat_scarf = make_mat("GirlScarf", roughness=0.80, image_path=scarf_tex)
    mat_coat = make_mat("GirlCoat", base_color=(0.028, 0.030, 0.036, 1.0), roughness=0.74)
    mat_lapel = make_mat("GirlLapel", base_color=(0.044, 0.046, 0.054, 1.0), roughness=0.68)
    mat_btn = make_mat("GirlButton", base_color=(0.015, 0.015, 0.018, 1.0), roughness=0.20, coat=0.6)
    mat_pants = make_mat("GirlPants", base_color=(0.020, 0.022, 0.026, 1.0), roughness=0.82)
    mat_shoe = make_mat("GirlShoe", base_color=(0.94, 0.95, 0.97, 1.0), roughness=0.40)
    mat_sole = make_mat("GirlSole", base_color=(0.78, 0.80, 0.84, 1.0), roughness=0.58)

    root = make_empty("Root")
    body_pivot = make_empty("Body", (0, 0, 0.66), root)

    # --- Long Black Winter Overcoat ---
    def coat_profile(vf):
        z = -0.34 + 0.78 * vf  # world Z 0.32 .. 1.10
        if vf < 0.05:
            t = vf / 0.05
            s = max(0.01, math.sin(t * math.pi * 0.5))
            return (z, 0.22 * s, 0.16 * s, 0.17 * s, 0.0)
        elif vf < 0.58:
            t = (vf - 0.05) / 0.53
            return (z, 0.22 * (1 - t) + 0.142 * t, 0.16 * (1 - t) + 0.112 * t, 0.17 * (1 - t) + 0.115 * t, 0.0)
        elif vf < 0.90:
            t = (vf - 0.58) / 0.32
            st = t * t * (3 - 2 * t)
            return (z, 0.142 * (1 - st) + 0.180 * st, 0.112 * (1 - st) + 0.108 * st, 0.115 * (1 - st) + 0.108 * st, 0.0)
        else:
            t = (vf - 0.90) / 0.10
            c = math.cos(t * math.pi * 0.5)
            return (z, 0.180 * (c ** 0.55), 0.108 * (c ** 0.55), 0.108 * (c ** 0.55), 0.0)

    create_lathe_mesh("CoatMesh", coat_profile, n_u=38, n_v=34, mat=mat_coat, parent=body_pivot)

    for side in (-1, 1):
        create_ellipsoid(f"Lapel_{side}", (0.042, 0.015, 0.112),
                         (side * 0.068, -0.108, 0.320),
                         rot=(0.10, side * 0.24, side * -0.30), mat=mat_lapel, parent=body_pivot, segs=14, rings=10)
    for bi, bz in enumerate((0.17, 0.05, -0.07)):
        create_ellipsoid(f"Btn_{bi}", (0.012, 0.008, 0.012), (0.018, -0.120 - bi * 0.008, bz),
                         mat=mat_btn, parent=body_pivot, segs=12, rings=8)

    # --- Sleeker Cozy Knitted Red Scarf (welded closed loops, 0mm seam gap!) ---
    for ri, (rz, rad_x, rad_y, tube_r) in enumerate([
        (0.425, 0.112, 0.104, 0.034),
        (0.460, 0.104, 0.098, 0.032),
    ]):
        pts, rads = [], []
        for k in range(24):
            th = (k / 24.0) * 2.0 * math.pi
            pts.append((rad_x * math.cos(th), rad_y * math.sin(th) - 0.005, rz + math.sin(th) * 0.008 * (1 if ri == 0 else -1)))
            rads.append((tube_r, tube_r * 0.82))
        create_tube(f"ScarfWrap_{ri}", pts, rads, n_u=14, mat=mat_scarf, parent=body_pivot, closed=True)

    create_tube("ScarfTailA", [
        (-0.022, -0.112, 0.425),
        (-0.010, -0.130, 0.340),
        (0.014, -0.136, 0.235),
        (0.020, -0.138, 0.160),
    ], [(0.040, 0.016), (0.044, 0.016), (0.046, 0.015), (0.042, 0.012)], n_u=14, mat=mat_scarf, parent=body_pivot)
    create_tube("ScarfTailB", [
        (0.030, -0.106, 0.415),
        (0.042, -0.124, 0.320),
        (0.048, -0.128, 0.220),
    ], [(0.034, 0.014), (0.036, 0.014), (0.032, 0.012)], n_u=14, mat=mat_scarf, parent=body_pivot)

    # --- Head Pivot (world Z = 1.13 -> local Z = 0.47) ---
    head = make_empty("Head", (0, 0, 0.47), body_pivot)

    def head_profile(vf):
        z = 0.00 + 0.42 * vf
        t = vf * 2.0 - 1.0
        base = math.sqrt(max(0.0, 1.0 - t * t))
        chin_taper = 0.87 + 0.13 * min(1.0, vf / 0.40)
        cheek_plump = 1.0 + 0.06 * math.exp(-((vf - 0.36) / 0.18) ** 2)
        return (z, 0.186 * base * chin_taper * cheek_plump,
                0.178 * base * chin_taper * cheek_plump,
                0.182 * base * (0.94 + 0.06 * vf), 0.0)

    # Undistorted front planar UV -> huge adorable anime eyes!
    create_lathe_mesh("HeadMesh", head_profile, n_u=48, n_v=40, mat=mat_face, parent=head, front_planar_uv=True)

    # Cute tiny nose & exposed ear on viewer's right (+X)
    create_ellipsoid("Nose", (0.014, 0.018, 0.012), (0.0, -0.181, 0.155), mat=mat_skin, parent=head, segs=12, rings=8)
    create_ellipsoid("EarL", (0.030, 0.025, 0.043), (0.184, 0.004, 0.182), rot=(0, 0.15, -0.10), mat=mat_skin, parent=head, segs=14, rings=10)
    create_ellipsoid("EarR", (0.026, 0.022, 0.040), (-0.180, 0.004, 0.182), rot=(0, -0.15, 0.10), mat=mat_skin, parent=head, segs=14, rings=10)

    # Silky-smooth continuous single-shell asymmetric chestnut bob hair!
    create_smooth_bob_hair(mat_hair, head)

    # Flush diagonal side-part framing strand (tucked smoothly under crown silhouette!)
    create_tube("HairPartAccent", [
        (0.068, -0.095, 0.398),
        (-0.025, -0.158, 0.376),
        (-0.125, -0.158, 0.326),
        (-0.192, -0.106, 0.220),
        (-0.196, -0.070, 0.100),
        (-0.174, -0.052, 0.015),
    ], [(0.030, 0.022), (0.036, 0.024), (0.042, 0.028), (0.044, 0.032), (0.040, 0.030), (0.026, 0.020)],
    n_u=16, mat=mat_hair, parent=head, round_start=True)

    # --- Articulated Arms with Rounded Seamless Coat Shoulders (+X = ArmL, -X = ArmR) ---
    for side, nm in ((1, "ArmL"), (-1, "ArmR")):
        arm_p = make_empty(nm, (side * 0.158, 0.0, 0.395), body_pivot)
        pts = [
            (0.0, 0.0, 0.0),
            (side * 0.048, -0.004, -0.14),
            (side * 0.086, -0.010, -0.31),
            (side * 0.110, -0.014, -0.44),
        ]
        rads = [0.056, 0.048, 0.043, 0.039]
        create_tube(f"{nm}_Sleeve", pts, rads, n_u=18, mat=mat_coat, parent=arm_p, round_start=True)
        create_ellipsoid(f"{nm}_Hand", (0.032, 0.026, 0.044),
                         (side * 0.120, -0.016, -0.484),
                         rot=(0.05, side * -0.18, 0), mat=mat_skin, parent=arm_p, segs=14, rings=10)

    # --- Articulated Legs & Crisp White Sneakers (+X = LegL, -X = LegR) ---
    for side, nm in ((1, "LegL"), (-1, "LegR")):
        leg_p = make_empty(nm, (side * 0.086, 0.0, 0.60), root)
        pts = [
            (0.0, 0.0, 0.02),
            (0.0, 0.0, -0.24),
            (0.0, -0.005, -0.47),
        ]
        rads = [0.066, 0.055, 0.045]
        create_tube(f"{nm}_Pants", pts, rads, n_u=16, mat=mat_pants, parent=leg_p, round_start=True)
        create_ellipsoid(f"{nm}_Sole", (0.056, 0.102, 0.022), (0.0, -0.032, -0.578),
                         mat=mat_sole, parent=leg_p, segs=18, rings=10)
        create_ellipsoid(f"{nm}_ShoeUpper", (0.052, 0.094, 0.046), (0.0, -0.028, -0.538),
                         mat=mat_shoe, parent=leg_p, segs=18, rings=12)
        create_ellipsoid(f"{nm}_ShoeToe", (0.048, 0.058, 0.036), (0.0, -0.072, -0.556),
                         mat=mat_shoe, parent=leg_p, segs=16, rings=10)

    glb_path = OUT_DIR / "skin-girl.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
    )
    print(f"[EXPORTED] {glb_path.name} ({glb_path.stat().st_size} B)")
    return glb_path


def render_qa_sheet(glb_yellow, glb_girl):
    clear_scene()
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 720
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"

    w = bpy.data.worlds.new("Studio")
    sc.world = w
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.86, 0.90, 0.94, 1.0)
    bg.inputs["Strength"].default_value = 0.95

    for name, loc, rot, energy, size in [
        ("Key", (-3.5, -5.0, 4.2), (math.radians(52), 0, math.radians(-35)), 460, 2.8),
        ("Fill", (4.0, -4.0, 2.6), (math.radians(66), 0, math.radians(45)), 200, 3.2),
        ("Rim", (0.0, 4.5, 3.6), (math.radians(55), 0, math.radians(180)), 220, 2.4),
    ]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        sc.collection.objects.link(lo)

    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.data.materials.append(make_mat("Floor", (0.78, 0.82, 0.85, 1.0), roughness=0.75))

    placements = [
        (glb_yellow, -2.55, 0.0, 0.0),
        (glb_yellow, -1.55, 0.0, math.radians(50)),
        (glb_yellow, -0.55, 0.0, math.radians(180)),
        (glb_girl,    0.65, 0.0, 0.0),
        (glb_girl,    1.60, 0.0, math.radians(50)),
        (glb_girl,    2.55, 0.0, math.radians(180)),
    ]
    for idx, (path, x, y, rz) in enumerate(placements):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        new_objs = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in new_objs if o.parent is None]
        holder = make_empty(f"Inst_{idx}", (x, y, 0))
        holder.rotation_euler = (0, 0, rz)
        for r in roots:
            r.parent = holder

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Cam", cam_data)
    cam.location = (0.0, -8.8, 1.25)
    direction = Vector((0.0, 0.0, 0.82)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam

    qa_png = WORK_DIR / "qa_skins_turnaround.png"
    sc.render.filepath = str(qa_png)
    bpy.ops.render.render(write_still=True)
    print(f"[QA RENDER] {qa_png}")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    if "--textures-only" in sys.argv:
        make_yellow_textures()
        make_girl_textures()
        print("[TEXTURES OK]")
    else:
        gy = build_skin_yellow()
        gg = build_skin_girl()
        if "--no-qa" not in sys.argv:
            render_qa_sheet(gy, gg)


if __name__ == "__main__":
    main()
