"""Build an iconic drivable Dayun Heavy Truck (大运重卡) GLB in Blender 5.3 for Quyuan 3D Web Walk.

Conventions:
  - Blender -Y forward -> Three.js +Z forward
  - Blender +Z up      -> Three.js +Y up
  - Tires rest flat at Z = 0 -> Y = 0 on campus roads
  - Real-world heavy truck scale: ~7.4m long x 2.52m wide x 3.45m tall
  - Articulated hierarchy for Three.js animation:
      TruckRoot
        ├── ChassisGroup (suspension pitch/roll!)
        │     ├── Cab + Wind Fairing + Sun Visor + Mirrors + Chrome Grille + DAYUN Badge
        │     ├── Tinted Semi-Transparent Windshield (so driver skin is clearly visible inside!)
        │     ├── CabInterior (dashboard, steering wheel, seats, DriverSeat empty anchor!)
        │     ├── HeadlightL / HeadlightR (emissive meshes toggleable in JS)
        │     ├── TaillightL / TaillightR (brighten on brake/reverse)
        │     ├── LadderFrame + FuelTank + Exhaust + Mudguards + LicensePlate 「鲁L·QFNU66」
        │     └── Corrugated Cargo Box with crisp 「大运重卡 · 曲园专车」 side graphic
        ├── SteerFL -> WheelFL (steering + spinning)
        ├── SteerFR -> WheelFR (steering + spinning)
        ├── WheelRL1 / WheelRR1 (spinning dual rear axle 1)
        └── WheelRL2 / WheelRR2 (spinning dual rear axle 2)
"""
import math
import os
import shutil
import subprocess
import sys
import warnings
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "campus" / "extras"
WORK_DIR = REPO_ROOT / "build" / "extras"

if "--textures-only" not in sys.argv:
    import bpy
    import bmesh
    from mathutils import Vector
else:
    from PIL import Image, ImageDraw, ImageFont


# ==============================================================================
# CRISP DECAL TEXTURES (PIL)
# ==============================================================================
_FONT_WARNED = False


def _discover_cn_font_paths(bold=True):
    env_font = os.environ.get("DAYUN_CN_FONT")
    paths = []
    if env_font:
        paths.append(env_font)
    # Windows
    paths.extend([
        r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\simsun.ttc",
        r"C:\Windows\Fonts\Dengb.ttf" if bold else r"C:\Windows\Fonts\Deng.ttf",
    ])
    # macOS
    paths.extend([
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
    ])
    # Linux
    paths.extend([
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf",
    ])
    return paths


def load_cn_font(size, bold=True):
    global _FONT_WARNED
    for c in _discover_cn_font_paths(bold=bold):
        p = Path(c)
        if p.is_file():
            try:
                return ImageFont.truetype(str(p), size)
            except OSError:
                continue
    # Cross-platform fontconfig fallback on Linux/macOS
    fc_match = shutil.which("fc-match")
    if fc_match:
        pattern = "sans-serif:lang=zh:weight=bold" if bold else "sans-serif:lang=zh"
        try:
            out = subprocess.check_output([fc_match, "-f", "%{file}", pattern], text=True, timeout=3).strip()
            if out and Path(out).is_file():
                return ImageFont.truetype(out, size)
        except Exception:
            pass
    if not _FONT_WARNED:
        _FONT_WARNED = True
        msg = (
            "No Chinese TrueType/OpenType font found (checked Windows/macOS/Linux CJK paths and fc-match). "
            "Set DAYUN_CN_FONT=/path/to/cjk-font.ttc to render crisp Chinese truck decals; "
            "falling back to Pillow default font which cannot render Chinese glyphs properly."
        )
        warnings.warn(msg, RuntimeWarning, stacklevel=2)
        print(f"[WARN] {msg}", file=sys.stderr)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def make_truck_textures():
    # 1. Front Brow Badge: 「大运  DAYUN」 metallic red strip + bold chrome-white letters + iconic Dayun wing mark
    im = Image.new("RGB", (1024, 256), (186, 18, 22))
    d = ImageDraw.Draw(im)
    # Subtle top/bottom chrome trim lines
    d.rectangle((0, 0, 1024, 14), fill=(224, 228, 234))
    d.rectangle((0, 242, 1024, 256), fill=(224, 228, 234))
    # Subtle silver wing chevron behind center emblem
    d.polygon([(512, 32), (610, 72), (576, 86), (512, 58), (448, 86), (414, 72)], fill=(236, 240, 246))
    f_cn = load_cn_font(122, bold=True)
    f_en = load_cn_font(62, bold=True)
    # Draw 「大 运」 centered left & right of emblem, or bold 「大 运   DAYUN」
    txt = "大 运   DAYUN"
    bb = d.textbbox((0, 0), txt, font=f_cn)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    tx, ty = (1024 - tw) // 2, (256 - th) // 2 - 12
    d.text((tx + 4, ty + 4), txt, font=f_cn, fill=(85, 8, 12))
    d.text((tx, ty), txt, font=f_cn, fill=(246, 248, 252))
    brow_tex = WORK_DIR / "dayun_brow.png"
    im.save(brow_tex, "PNG")

    # 2. Cargo Box Side Panel: crisp corrugated light-silver container + iconic Dayun red/gold stripe & 「大运重卡 · 曲园专车」
    cw, ch = 1024, 512
    box = Image.new("RGB", (cw, ch), (236, 240, 244))
    bd = ImageDraw.Draw(box)
    # Vertical corrugated sheet metal ribs
    for x in range(0, cw, 28):
        bd.rectangle((x, 0, x + 7, ch), fill=(214, 220, 226))
        bd.rectangle((x + 7, 0, x + 12, ch), fill=(246, 248, 250))
    # Bold crimson & gold diagonal speed stripes
    bd.rectangle((0, 355, cw, 432), fill=(192, 22, 26))
    bd.rectangle((0, 432, cw, 452), fill=(244, 196, 62))
    # Red-white reflective safety strip along bottom edge
    for x in range(0, cw, 64):
        bd.rectangle((x, ch - 34, x + 32, ch - 8), fill=(224, 24, 28))
        bd.rectangle((x + 32, ch - 34, x + 64, ch - 8), fill=(248, 250, 252))
    # Main crisp bold lettering
    f_big = load_cn_font(124, bold=True)
    f_sub = load_cn_font(54, bold=True)
    title = "大 运 重 卡"
    tbb = bd.textbbox((0, 0), title, font=f_big)
    ttw = tbb[2] - tbb[0]
    bd.text(((cw - ttw) // 2 + 4, 96), title, font=f_big, fill=(140, 146, 154))
    bd.text(((cw - ttw) // 2, 92), title, font=f_big, fill=(186, 20, 24))

    sub = "DAYUN HEAVY TRUCK  ·  曲园日照专车"
    f_sub = load_cn_font(42, bold=True)
    sbb = bd.textbbox((0, 0), sub, font=f_sub)
    stw = sbb[2] - sbb[0]
    bd.text(((cw - stw) // 2, 255), sub, font=f_sub, fill=(38, 48, 56))

    tagline = "日照曲园直达  ·  安全驾驶  ·  百吨王体验版"
    f_tag = load_cn_font(40, bold=True)
    gbb = bd.textbbox((0, 0), tagline, font=f_tag)
    gtw = gbb[2] - gbb[0]
    bd.text(((cw - gtw) // 2, 368), tagline, font=f_tag, fill=(255, 248, 232))

    side_tex = WORK_DIR / "dayun_side.png"
    box.save(side_tex, "PNG")

    # 3. License Plate: Chinese yellow commercial heavy truck plate 「鲁L · QFNU66」!
    pl = Image.new("RGB", (512, 160), (242, 188, 18))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle((8, 8, 504, 152), radius=14, outline=(22, 22, 24), width=8)
    f_pl = load_cn_font(86, bold=True)
    ptxt = "鲁L·QFNU66"
    pbb = pd.textbbox((0, 0), ptxt, font=f_pl)
    ptw, pth = pbb[2] - pbb[0], pbb[3] - pbb[1]
    pd.text(((512 - ptw) // 2, (160 - pth) // 2 - 10), ptxt, font=f_pl, fill=(16, 16, 20))
    plate_tex = WORK_DIR / "dayun_plate.png"
    pl.save(plate_tex, "PNG")

    # 4. Rear Cargo Doors Decal: 「大运重卡」 + 「保持车距」 safety chevron
    rw, rh = 512, 512
    rear = Image.new("RGB", (rw, rh), (234, 238, 242))
    rd = ImageDraw.Draw(rear)
    # Center vertical door seam + latch rods
    rd.line([(256, 0), (256, rh)], fill=(120, 128, 136), width=6)
    rd.rectangle((226, 20, 234, rh - 40), fill=(155, 162, 170))
    rd.rectangle((278, 20, 286, rh - 40), fill=(155, 162, 170))
    # Top red banner
    rd.rectangle((0, 24, rw, 120), fill=(190, 22, 26))
    f_r1 = load_cn_font(66, bold=True)
    rtxt = "大 运 重 卡"
    rbb = rd.textbbox((0, 0), rtxt, font=f_r1)
    rd.text(((rw - (rbb[2] - rbb[0])) // 2, 34), rtxt, font=f_r1, fill=(252, 250, 246))
    # Big warning text
    f_r2 = load_cn_font(56, bold=True)
    wtxt = "曲园专送 · 保持车距"
    wbb = rd.textbbox((0, 0), wtxt, font=f_r2)
    rd.text(((rw - (wbb[2] - wbb[0])) // 2, 220), wtxt, font=f_r2, fill=(186, 20, 24))
    # Bottom red-white reflective chevrons
    for x in range(0, rw, 48):
        rd.rectangle((x, rh - 46, x + 24, rh - 14), fill=(224, 24, 28))
        rd.rectangle((x + 24, rh - 46, x + 48, rh - 14), fill=(250, 250, 252))
    rear_tex = WORK_DIR / "dayun_rear.png"
    rear.save(rear_tex, "PNG")

    return brow_tex, side_tex, plate_tex, rear_tex


# ==============================================================================
# BLENDER 5.3 HEAVY TRUCK GEOMETRY HELPERS
# ==============================================================================
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link_obj(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name, location=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = location
    return link_obj(e, parent)


def make_mat(name, base_color=(0.8, 0.8, 0.8, 1.0), roughness=0.45, metallic=0.0,
             image_path=None, emission=None, emission_strength=0.0, coat=0.0, alpha=1.0,
             backface_culling=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = (alpha >= 1.0) if backface_culling is None else bool(backface_culling)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.surface_render_method = "BLENDED"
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


def add_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, mat=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        for p in obj.data.polygons:
            p.use_smooth = False
    return link_obj(obj, parent)


def add_decal_quad(name, width, height, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    """Single clean UV-mapped rectangular decal quad facing -Y by default (width along X, height along Z)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    hw, hh = width * 0.5, height * 0.5
    v0 = bm.verts.new((-hw, 0, -hh))
    v1 = bm.verts.new((hw, 0, -hh))
    v2 = bm.verts.new((hw, 0, hh))
    v3 = bm.verts.new((-hw, 0, hh))
    f = bm.faces.new((v0, v1, v2, v3))
    for lp, coord in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        lp[uv].uv = coord
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    return link_obj(obj, parent)


def add_cyl(name, radius, depth, segs=24, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return link_obj(obj, parent)


def build_wheel(name, loc, side_sign=None, dual=False, parent=None, mat_tire=None, mat_rim=None, mat_hub=None):
    """Build realistic heavy truck tire + steel wheel rim + hub bolts (radius = 0.54m, center Z = 0.54m).

    side_sign: +1 for left (+X) wheels, -1 for right (-X) wheels. Passing side_sign explicitly
    prevents WheelFL/WheelFR (whose X offset lives on parent SteerFL/SteerFR) from placing
    hubcaps and lug nuts on the inner tire face.
    """
    w_root = make_empty(name, loc, parent)
    # Axle along X (rotate cylinder 90 deg around Y)
    rot_x = (0, math.pi * 0.5, 0)
    offsets = [-0.18, 0.18] if dual else [0.0]
    for i, ox in enumerate(offsets):
        # Rubber tire
        add_cyl(f"{name}_Tire{i}", 0.54, 0.31, segs=28, loc=(ox, 0, 0), rot=rot_x, mat=mat_tire, parent=w_root)
        # Sidewall bevel ring
        add_cyl(f"{name}_Wall{i}", 0.48, 0.335, segs=24, loc=(ox, 0, 0), rot=rot_x, mat=mat_tire, parent=w_root)
        # Chrome/silver steel rim
        add_cyl(f"{name}_Rim{i}", 0.31, 0.35, segs=22, loc=(ox, 0, 0), rot=rot_x, mat=mat_rim, parent=w_root)
    # Center hub cap + lug bolts visible on outer face
    if side_sign is None:
        ref_x = loc[0] + (parent.location.x if parent is not None else 0.0)
        sign = 1 if ref_x >= 0 else -1
    else:
        sign = 1 if side_sign >= 0 else -1
    outer_x = sign * (0.36 if dual else 0.185)
    add_cyl(f"{name}_Hub", 0.14, 0.08, segs=16, loc=(outer_x, 0, 0), rot=rot_x, mat=mat_hub, parent=w_root)
    # 6 lug nuts for crisp wheel spin visibility!
    for k in range(6):
        ang = k * math.pi / 3.0
        add_cyl(f"{name}_Lug{k}", 0.025, 0.05, segs=8,
                loc=(outer_x + sign * 0.01, 0.21 * math.cos(ang), 0.21 * math.sin(ang)),
                rot=rot_x, mat=mat_hub, parent=w_root)
    return w_root


def build_dayun_truck():
    clear_scene()
    brow_tex = WORK_DIR / "dayun_brow.png"
    side_tex = WORK_DIR / "dayun_side.png"
    plate_tex = WORK_DIR / "dayun_plate.png"
    rear_tex = WORK_DIR / "dayun_rear.png"

    # Materials
    mat_red = make_mat("DayunRed", base_color=(0.68, 0.045, 0.045, 1.0), roughness=0.22, metallic=0.35, coat=0.85)
    mat_red_dark = make_mat("DayunRedDark", base_color=(0.44, 0.030, 0.032, 1.0), roughness=0.32, metallic=0.25)
    mat_white = make_mat("CargoWhite", base_color=(0.86, 0.88, 0.90, 1.0), roughness=0.42, metallic=0.10)
    mat_chrome = make_mat("Chrome", base_color=(0.85, 0.88, 0.92, 1.0), roughness=0.12, metallic=0.95)
    mat_alu = make_mat("Aluminum", base_color=(0.68, 0.72, 0.76, 1.0), roughness=0.30, metallic=0.82)
    mat_steel = make_mat("ChassisDark", base_color=(0.045, 0.050, 0.058, 1.0), roughness=0.58, metallic=0.45)
    mat_grille = make_mat("GrilleBlack", base_color=(0.025, 0.028, 0.032, 1.0), roughness=0.48, metallic=0.20)
    mat_tire = make_mat("TireRubber", base_color=(0.028, 0.030, 0.033, 1.0), roughness=0.86, metallic=0.0)
    mat_interior = make_mat("CabInterior", base_color=(0.08, 0.085, 0.095, 1.0), roughness=0.72)
    mat_seat = make_mat("SeatDark", base_color=(0.14, 0.09, 0.08, 1.0), roughness=0.78)
    mat_glass = make_mat("WindshieldGlass", base_color=(0.18, 0.28, 0.34, 1.0), roughness=0.08, metallic=0.15, coat=0.9, alpha=0.36)
    mat_headlight = make_mat("HeadlightLED", base_color=(1.0, 0.97, 0.88, 1.0), roughness=0.10,
                             emission=(1.0, 0.95, 0.82, 1.0), emission_strength=2.4)
    mat_amber = make_mat("AmberMarker", base_color=(1.0, 0.58, 0.05, 1.0), roughness=0.18,
                         emission=(1.0, 0.52, 0.02, 1.0), emission_strength=1.8)
    mat_taillight = make_mat("TailRedLED", base_color=(0.95, 0.06, 0.05, 1.0), roughness=0.18,
                             emission=(0.95, 0.06, 0.04, 1.0), emission_strength=1.4)
    mat_brow = make_mat("DayunBrowDecal", roughness=0.26, metallic=0.15, image_path=brow_tex)
    mat_side = make_mat("DayunSideDecal", roughness=0.38, metallic=0.08, image_path=side_tex)
    mat_plate = make_mat("LicensePlate", roughness=0.35, image_path=plate_tex)
    mat_rear = make_mat("DayunRearDecal", roughness=0.40, metallic=0.08, image_path=rear_tex)

    root = make_empty("TruckRoot")
    chassis = make_empty("ChassisGroup", (0, 0, 0), root)

    # Coordinate layout (truck length ~7.5m: front bumper at Y = -3.72, rear bumper at Y = +3.78, width = 2.48m):
    # Front axle: Y = -2.35, Rear axle 1: Y = +1.55, Rear axle 2: Y = +2.85, Wheel radius = 0.54m

    # --- 1. Heavy Steel Ladder Chassis Frame ---
    for sx in (-0.48, 0.48):
        add_box(f"Rail_{sx}", (0.14, 7.15, 0.24), (sx, 0.08, 0.78), mat=mat_steel, parent=chassis)
    for cy in (-3.2, -1.6, 0.2, 1.55, 2.85, 3.60):
        add_box(f"Cross_{cy}", (1.12, 0.14, 0.20), (0, cy, 0.78), mat=mat_steel, parent=chassis)
    # Large silver aluminum fuel tank (right side +X) & battery/air tank (left side -X)
    add_box("FuelTank", (0.56, 1.48, 0.54), (0.86, -0.35, 0.76), bevel=0.05, mat=mat_alu, parent=chassis)
    add_box("AirTankBox", (0.52, 1.10, 0.48), (-0.84, -0.45, 0.74), bevel=0.04, mat=mat_steel, parent=chassis)
    # Vertical chrome exhaust pipe behind cab
    add_cyl("ExhaustPipe", 0.075, 2.55, segs=16, loc=(1.12, -1.06, 2.08), mat=mat_chrome, parent=chassis)
    # Rear safety underrun guard bar + wheel mudguards
    add_box("RearBumper", (2.36, 0.14, 0.16), (0, 3.74, 0.52), bevel=0.02, mat=mat_steel, parent=chassis)
    for sx in (-1.04, 1.04):
        add_box(f"RearFender_{sx}", (0.64, 2.48, 0.08), (sx, 2.20, 1.15), mat=mat_steel, parent=chassis)
        add_box(f"Mudflap_{sx}", (0.58, 0.04, 0.42), (sx, 3.44, 0.54), mat=mat_tire, parent=chassis)

    # --- 2. Iconic Dayun Cab-Over Heavy Truck Cab (Y = -3.65 .. -1.20, Z = 0.92 .. 3.10) ---
    # Wheel-cleared lower cab assembly (front tires span Y = -2.89..-1.81, Z = 0.00..1.08, X = ±0.885..±1.235):
    # Upper beltline sits cleanly above front tires (Z = 1.15 .. 1.98 -> +7cm clearance!)
    add_box("CabLower", (2.44, 2.38, 0.83), (0, -2.42, 1.565), bevel=0.07, mat=mat_red, parent=chassis)
    # Lower front apron ahead of front wheels (Y = -3.61 .. -2.99 -> +10cm ahead of front tires)
    add_box("CabLowerFront", (2.44, 0.62, 0.30), (0, -3.30, 1.07), bevel=0.05, mat=mat_red, parent=chassis)
    # Lower rear skirt behind front wheels (Y = -1.71 .. -1.23 -> +10cm behind front tires)
    add_box("CabLowerRear", (2.44, 0.48, 0.30), (0, -1.47, 1.07), bevel=0.04, mat=mat_red, parent=chassis)
    # Inner engine tunnel between front wheels (X = -0.60 .. +0.60 -> +28.5cm lateral clearance to tires)
    add_box("CabEngineTunnel", (1.20, 1.40, 0.28), (0, -2.35, 1.06), bevel=0.03, mat=mat_red_dark, parent=chassis)
    # Cab back wall (solid behind driver: Y = -1.32, Z = 1.92 .. 3.04)
    add_box("CabBack", (2.42, 0.30, 1.14), (0, -1.38, 2.49), bevel=0.06, mat=mat_red, parent=chassis)
    # Cab roof (Z = 2.94 .. 3.12)
    add_box("CabRoof", (2.42, 2.32, 0.20), (0, -2.42, 3.00), bevel=0.07, mat=mat_red, parent=chassis)
    # Sleek aerodynamic roof wind fairing (connects cab roof smoothly up to cargo box height Z = 3.68!)
    add_box("RoofFairing", (2.34, 1.55, 0.62), (0, -1.96, 3.32), rot=(math.radians(17), 0, 0), bevel=0.08, mat=mat_red, parent=chassis)
    # Sun visor brow over windshield (+X rot tilts forward -Y edge downward over windshield!) + 3 amber lights
    add_box("SunVisor", (2.40, 0.26, 0.14), (0, -3.62, 2.93), rot=(math.radians(16), 0, 0), bevel=0.03, mat=mat_red_dark, parent=chassis)
    for mx in (-0.75, 0.0, 0.75):
        add_box(f"RoofMarker_{mx}", (0.14, 0.06, 0.055), (mx, -3.57, 3.08), mat=mat_amber, parent=chassis)

    # A-pillars & B-pillars framing the wide panoramic windshield & side windows (hollow cab so driver is visible!)
    for sx in (-1.14, 1.14):
        add_box(f"APillar_{sx}", (0.13, 0.16, 1.08), (sx, -3.48, 2.47), rot=(math.radians(-5), 0, 0), bevel=0.02, mat=mat_red, parent=chassis)
        add_box(f"BPillar_{sx}", (0.13, 0.24, 1.08), (sx, -1.92, 2.47), bevel=0.02, mat=mat_red, parent=chassis)
        # Side door entry step behind front wheel arch (Y = -1.68..-1.24 -> +13cm clear of front tire rear -1.81)
        add_box(f"DoorStep_{sx}", (0.18, 0.44, 0.24), (sx * 1.01, -1.46, 0.78), mat=mat_steel, parent=chassis)
        add_box(f"DoorHandle_{sx}", (0.06, 0.22, 0.06), (sx * 1.08, -2.08, 1.62), mat=mat_grille, parent=chassis)
        # Tall iconic heavy-truck dual side mirrors on chrome arms!
        add_box(f"MirrorArmTop_{sx}", (0.34, 0.04, 0.04), (sx * 1.18, -3.30, 2.72), mat=mat_steel, parent=chassis)
        add_box(f"MirrorArmBot_{sx}", (0.34, 0.04, 0.04), (sx * 1.18, -3.30, 2.15), mat=mat_steel, parent=chassis)
        add_box(f"MirrorHead_{sx}", (0.11, 0.14, 0.56), (sx * 1.32, -3.32, 2.44), bevel=0.025, mat=mat_grille, parent=chassis)
        # Front wheel arch fenders (Z = 1.12..1.26 -> +4cm clear above front tire top 1.08)
        add_box(f"FrontArch_{sx}", (0.28, 1.34, 0.14), (sx * 1.04, -2.35, 1.19), bevel=0.03, mat=mat_grille, parent=chassis)

    # Semi-transparent tinted panoramic windshield & side door glass
    add_box("Windshield", (2.18, 0.04, 0.96), (0, -3.50, 2.46), rot=(math.radians(-5), 0, 0), mat=mat_glass, parent=chassis)
    for sx in (-1.18, 1.18):
        add_box(f"SideGlass_{sx}", (0.03, 1.36, 0.90), (sx, -2.72, 2.46), mat=mat_glass, parent=chassis)

    # Cab Interior (dashboard, steering wheel, seats, and DriverSeat anchor at left-hand drive X = +0.56!)
    # Note: In Blender -Y forward, +Z up -> Right = Forward x Up = (-1, 0, 0) = -X, LEFT = +X.
    # In Three.js after glTF export (x' = x, y' = z, z' = -y): Forward = +Z, Up = +Y, LEFT = +X.
    # Chinese Left-Hand Drive (左舵) driver sits on the LEFT side = +X = +0.56.
    add_box("Dashboard", (2.14, 0.52, 0.34), (0, -3.22, 1.88), mat=mat_interior, parent=chassis)
    # Steering column & wheel on Left-Hand Drive side (+X = +0.56):
    # -X rotation tilts local +Z backward (+Y) and up (+Z) toward driver, connecting dashboard to wheel coaxially!
    steer_tilt = math.radians(-51)
    col_loc = (0.56, -3.02, 2.02)
    col_half = 0.21
    add_cyl("SteerColumn", 0.035, col_half * 2.0, segs=12, loc=col_loc, rot=(steer_tilt, 0, 0), mat=mat_steel, parent=chassis)
    # Steering wheel rim mounted cleanly at the top end of SteerColumn facing the driver
    sw_loc = (
        col_loc[0],
        col_loc[1] - col_half * math.sin(steer_tilt),
        col_loc[2] + col_half * math.cos(steer_tilt),
    )
    sw_c = make_empty("SteeringWheel", sw_loc, chassis)
    sw_c.rotation_euler = (steer_tilt, 0, 0)
    for k in range(12):
        ang = k * (2 * math.pi / 12)
        add_box(f"SWRim_{k}", (0.045, 0.095, 0.04), (0.22 * math.cos(ang), 0.22 * math.sin(ang), 0),
                rot=(0, 0, ang), mat=mat_grille, parent=sw_c)
    add_cyl("SWHub", 0.065, 0.05, segs=12, loc=(0, 0, 0), mat=mat_grille, parent=sw_c)

    # Driver seat (+X = +0.56) and Passenger seat (-X = -0.56): -X rotation reclines seatback slightly backward (+Y)
    for sx, nm in ((0.56, "DriverSeat"), (-0.56, "PassSeat")):
        add_box(f"{nm}_Base", (0.54, 0.52, 0.14), (sx, -2.28, 1.72), bevel=0.03, mat=mat_seat, parent=chassis)
        add_box(f"{nm}_Back", (0.52, 0.14, 0.72), (sx, -2.00, 2.10), rot=(math.radians(-8), 0, 0), bevel=0.03, mat=mat_seat, parent=chassis)
    # Exact empty anchor where Three.js mounts the player's chosen 3D skin when driving!
    make_empty("DriverSeatAnchor", (0.56, -2.32, 1.38), chassis)

    # --- 3. Iconic Dayun Heavy Truck Front Fascia (Grille, Brow Badge, Bumper, LED Lights, Plate) ---
    # Front 「大运 DAYUN」 brow plaque right beneath windshield (facing -Y)
    add_decal_quad("DayunBrowBadge", 2.06, 0.38, loc=(0, -3.625, 1.84), rot=(0, 0, 0), mat=mat_brow, parent=chassis)
    # Matte black recessed radiator grille housing
    add_box("GrilleRecess", (1.92, 0.12, 0.68), (0, -3.59, 1.34), bevel=0.03, mat=mat_grille, parent=chassis)
    # Bold chrome horizontal grille slats (iconic Dayun V-style heavy truck grill!)
    for gi, gz in enumerate((1.56, 1.44, 1.32, 1.20, 1.08)):
        w_slat = 1.84 - gi * 0.10
        add_box(f"ChromeSlat_{gi}", (w_slat, 0.08, 0.052), (0, -3.64, gz), bevel=0.012, mat=mat_chrome, parent=chassis)
    # Heavy front steel bumper (Z = 0.56 .. 0.96)
    add_box("FrontBumper", (2.48, 0.34, 0.38), (0, -3.62, 0.76), bevel=0.05, mat=mat_red_dark, parent=chassis)
    add_box("BumperTrim", (1.42, 0.08, 0.12), (0, -3.77, 0.78), bevel=0.02, mat=mat_chrome, parent=chassis)
    # Front license plate 「鲁L·QFNU66」!
    add_decal_quad("PlateFront", 0.56, 0.175, loc=(0, -3.818, 0.67), rot=(0, 0, 0), mat=mat_plate, parent=chassis)
    # Dual Bright LED Headlights & Turn Signals (named clearly so Three.js can toggle glow!)
    for sx, side_nm in ((0.96, "HeadlightL"), (-0.96, "HeadlightR")):
        add_box(f"{side_nm}_Frame", (0.44, 0.10, 0.24), (sx, -3.75, 0.82), bevel=0.02, mat=mat_grille, parent=chassis)
        add_box(side_nm, (0.36, 0.06, 0.17), (sx, -3.79, 0.82), bevel=0.01, mat=mat_headlight, parent=chassis)
        add_box(f"TurnSig_{side_nm}", (0.12, 0.06, 0.16), (sx * 1.18, -3.77, 0.82), mat=mat_amber, parent=chassis)

    # --- 4. Large Corrugated Cargo Box Container (Y = -0.96 .. +3.68, Z = 1.18 .. 3.68) ---
    add_box("CargoBox", (2.48, 4.64, 2.50), (0, 1.36, 2.43), bevel=0.04, mat=mat_white, parent=chassis)
    # Red top corner rails along cargo box
    add_box("CargoTopRail", (2.52, 4.68, 0.10), (0, 1.36, 3.66), mat=mat_red, parent=chassis)
    # Crisp side graphics on BOTH left (+X) and right (-X) faces of cargo box!
    # Facing +X (left side): rotate Z by +90 deg (Wait: default quad faces -Y; rot Z +90 turns -Y -> +X!)
    add_decal_quad("CargoDecalLeft", 4.56, 2.34, loc=(1.248, 1.36, 2.40), rot=(0, 0, math.pi * 0.5), mat=mat_side, parent=chassis)
    # Facing -X (right side): rot Z -90 turns -Y -> -X!
    add_decal_quad("CargoDecalRight", 4.56, 2.34, loc=(-1.248, 1.36, 2.40), rot=(0, 0, -math.pi * 0.5), mat=mat_side, parent=chassis)
    # Rear cargo doors decal facing +Y (rot Z 180 deg)
    add_decal_quad("CargoDecalRear", 2.38, 2.36, loc=(0, 3.688, 2.40), rot=(0, 0, math.pi), mat=mat_rear, parent=chassis)
    # Rear license plate & dual glowing LED brake/tail lights
    add_decal_quad("PlateRear", 0.52, 0.165, loc=(0, 3.815, 0.54), rot=(0, 0, math.pi), mat=mat_plate, parent=chassis)
    for sx, side_nm in ((0.92, "TaillightL"), (-0.92, "TaillightR")):
        add_box(f"{side_nm}_Frame", (0.48, 0.08, 0.18), (sx, 3.74, 0.88), mat=mat_grille, parent=chassis)
        add_box(side_nm, (0.42, 0.05, 0.13), (sx, 3.775, 0.88), mat=mat_taillight, parent=chassis)

    # --- 5. Six Heavy Truck Wheels (2 Steerable Front + 4 Dual-Axle Rear!) ---
    # Wheel center Z = 0.54 -> tire bottom rests cleanly at Z = 0.00!
    steer_fl = make_empty("SteerFL", (1.06, -2.35, 0.54), root)
    build_wheel("WheelFL", (0, 0, 0), side_sign=1, dual=False, parent=steer_fl, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)

    steer_fr = make_empty("SteerFR", (-1.06, -2.35, 0.54), root)
    build_wheel("WheelFR", (0, 0, 0), side_sign=-1, dual=False, parent=steer_fr, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)

    build_wheel("WheelRL1", (0.94, 1.55, 0.54), side_sign=1, dual=True, parent=root, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)
    build_wheel("WheelRR1", (-0.94, 1.55, 0.54), side_sign=-1, dual=True, parent=root, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)
    build_wheel("WheelRL2", (0.94, 2.85, 0.54), side_sign=1, dual=True, parent=root, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)
    build_wheel("WheelRR2", (-0.94, 2.85, 0.54), side_sign=-1, dual=True, parent=root, mat_tire=mat_tire, mat_rim=mat_chrome, mat_hub=mat_steel)

    glb_path = OUT_DIR / "dayun-truck.glb"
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


def render_truck_qa(glb_truck):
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
    bg.inputs["Color"].default_value = (0.82, 0.88, 0.94, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    for name, loc, rot, energy, size in [
        ("Key", (-9, -12, 10), (math.radians(48), 0, math.radians(-35)), 3800, 6.0),
        ("Fill", (10, -8, 6), (math.radians(65), 0, math.radians(48)), 1400, 7.0),
        ("Rim", (0, 12, 8), (math.radians(52), 0, math.radians(180)), 1600, 6.0),
    ]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        sc.collection.objects.link(lo)

    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.data.materials.append(make_mat("Asphalt", (0.28, 0.30, 0.32, 1.0), roughness=0.78))

    # Place front 3/4 hero view (left) + rear 3/4 view (right) + 小黄胖 standing beside it for scale!
    for idx, (path, x, y, rz) in enumerate([
        (glb_truck, -3.0, 0.0, math.radians(38)),
        (glb_truck,  4.4, 1.2, math.radians(-142)),
        (OUT_DIR / "skin-yellow.glb", -0.2, -3.2, math.radians(15)),
        (OUT_DIR / "skin-girl.glb",    0.7, -3.2, math.radians(-15)),
    ]):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        new_objs = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in new_objs if o.parent is None]
        holder = make_empty(f"Inst_{idx}", (x, y, 0))
        holder.rotation_euler = (0, 0, rz)
        for r in roots:
            r.parent = holder

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 38
    cam = bpy.data.objects.new("Cam", cam_data)
    cam.location = (0.6, -13.2, 3.2)
    direction = Vector((0.6, 0.2, 1.55)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam

    qa_png = WORK_DIR / "qa_dayun_truck.png"
    sc.render.filepath = str(qa_png)
    bpy.ops.render.render(write_still=True)
    print(f"[QA RENDER] {qa_png}")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    if "--textures-only" in sys.argv:
        make_truck_textures()
        print("[TRUCK TEXTURES OK]")
    else:
        gt = build_dayun_truck()
        if "--no-qa" not in sys.argv:
            render_truck_qa(gt)


if __name__ == "__main__":
    main()
