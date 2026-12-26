"""Idempotently inject minimal, clean runtime bridge hooks (V2) into campus/walk-7727ab04059a.js
so campus/play-extras.js can power:
  - Custom 3D character skins (skin-yellow.glb, skin-girl.glb, extensible registry)
  - Smooth Third-Person (3P) campus walk + 1P/3P toggle + mouse-wheel zoom
  - Drivable Dayun Heavy Truck (dayun-truck.glb) with steering, lights, horn & building demolition
  - V2 fixes: parked-truck idle sleep eye-height hook, me() demolished-building guard,
    fine-LOD hotel/no1 visibility guard, C-building journey floor fallback & error guard,
    Matrix4 + resetFineMask host exports.
"""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
WALK_JS = REPO_ROOT / "campus" / "walk-7727ab04059a.js"
MARKER_V1 = "/*QUYUAN_EXTRAS_BRIDGE_V1*/"
MARKER_V2 = "/*QUYUAN_EXTRAS_BRIDGE_V2*/"


def patch_once(src: str, old: str, new: str, label: str) -> str:
    n = src.count(old)
    if n != 1:
        raise RuntimeError(f"[{label}] expected 1 occurrence, found {n}: {old[:80]!r}")
    return src.replace(old, new, 1)


def patch_v0_or_v1(src: str, old_v0: str, old_v1: str, new_v2: str, label: str) -> str:
    if old_v1 in src:
        return patch_once(src, old_v1, new_v2, f"{label}(v1->v2)")
    return patch_once(src, old_v0, new_v2, f"{label}(v0->v2)")


def apply_bridge_v2(txt: str) -> tuple[str, bool]:
    """Apply V2 bridge patches idempotently on either unpatched (V0) or V1 source.
    Returns (new_text, changed).
    """
    if MARKER_V2 in txt:
        return txt, False

    is_v1 = MARKER_V1 in txt

    if not is_v1:
        # 1. Spot jump notification in ge(te)
        txt = patch_once(
            txt,
            'w.value="",w.blur(),j=0,o.focus({preventScroll:!0}),g()}function me(te=0){',
            'w.value="",w.blur(),j=0,o.focus({preventScroll:!0}),window.__quyuanExtras?.onSpotJump?.({x:X,z:R,foot:B,yaw:C,pitch:O,stop:ee}),g()}function me(te=0){',
            "ge_spot_jump",
        )

        # 2. Walk enter / exit notifications in me(te) & ne(te)
        txt = patch_once(
            txt,
            'l.shadow.normalBias=window.quyuanMid?.097:.067,ge(te)}function ne(te=!1){if(E){',
            'l.shadow.normalBias=window.quyuanMid?.097:.067,ge(te),window.__quyuanExtras?.onWalkEnter?.()}function ne(te=!1){if(E){window.__quyuanExtras?.onWalkExit?.(),',
            "walk_enter_exit",
        )

        # 3. Clean driving branch + afterStep camera/avatar/truck hook in ot(te)
        old_ot_body = (
            'let Ee=j?Su((te-j)/1e3,0,.085):.016;j=te;'
            'let Z=Sn=>Number(_.has(Sn)),Ye=Z("ArrowRight")-Z("ArrowLeft");'
            'C+=Ye*Ee*1.8,P&&G&&Math.hypot(yc[G][0]-X,yc[G][1]-R)<.72&&++G===yc.length&&(G=0,se(),q=k=0),Ye&&(I=te+1800);'
            'let Fe=C;if(P&&G){let[Sn,zr]=yc[G];if(Fe=Math.atan2(Sn-X,R-zr),te>I&&!J){let zi=Fe-C;C+=Math.atan2(Math.sin(zi),Math.cos(zi))*(1-Math.exp(-Ee*3.2)),O+=((G>=11?.16:.04)-O)*(1-Math.exp(-Ee*1.4))}}'
            'let Ce=Z("KeyW")-Z("KeyS")+Z("ArrowUp")-Z("ArrowDown")-H+Number(P),xt=Z("KeyD")-Z("KeyA")+L,'
            'dt=(window.quyuanRunning||_.has("ShiftLeft")||_.has("ShiftRight")?10.8:P&&G?3.35:U&&Math.abs(H)>.94?4.1:2.3)/Math.max(1,Math.hypot(Ce,xt)),'
            '$t=1-Math.exp(-Ee*17);q+=((Math.sin(Fe)*Ce+Math.cos(Fe)*xt)*dt-q)*$t,k+=((-Math.cos(Fe)*Ce+Math.sin(Fe)*xt)*dt-k)*$t,S&&(q=k=0);'
            'let mn=Math.hypot(q,k)>.009;if(mn){let Sn=Math.ceil(Ee*Math.hypot(q,k)/.082)||1;for(let zr=0;zr<Sn;zr++){let zi=q*Ee/Sn,ai=k*Ee/Sn;if(!Ke(zi,ai)&&(te-Te>12e3&&Ae()&&(Te=te,r?.atMapEdge?.()),!(Math.abs(zi)>.002&&Ke(zi,0)||Math.abs(ai)>.002&&Ke(0,ai)))){P&&se();break}}}'
            'ye||(F=Le.tick(F,B+(S?1.19:1.64),Ee,14)),a.position.set(X,F,R),a.rotation.set(O,-C,0,"YXZ");'
        )
        new_ot_body = (
            'let Ee=j?Su((te-j)/1e3,0,.085):.016;j=te;'
            'let _ex=window.__quyuanExtras,_exDrv=!ye&&!S&&!!_ex?.isDriving?.(),Ye=0,Ce=0,xt=0,mn=!1;'
            'if(_exDrv){'
            'q=k=0,P&&se(),G=0;'
            'let _dr=_ex.tickDrive({dt:Ee,now:te,x:X,z:R,foot:B,yaw:C,pitch:O,keys:_,padX:L,padY:H,floor:V,running:!!(window.quyuanRunning||_.has("ShiftLeft")||_.has("ShiftRight")),drag:!!J||A});'
            '_dr&&(X=_dr.x,R=_dr.z,B=_dr.foot,F=_dr.eye,C=_dr.yaw,O=_dr.pitch);'
            '}else{'
            'let Z=Sn=>Number(_.has(Sn));Ye=Z("ArrowRight")-Z("ArrowLeft");'
            'C+=Ye*Ee*1.8,P&&G&&Math.hypot(yc[G][0]-X,yc[G][1]-R)<.72&&++G===yc.length&&(G=0,se(),q=k=0),Ye&&(I=te+1800);'
            'let Fe=C;if(P&&G){let[Sn,zr]=yc[G];if(Fe=Math.atan2(Sn-X,R-zr),te>I&&!J){let zi=Fe-C;C+=Math.atan2(Math.sin(zi),Math.cos(zi))*(1-Math.exp(-Ee*3.2)),O+=((G>=11?.16:.04)-O)*(1-Math.exp(-Ee*1.4))}}'
            'Ce=Z("KeyW")-Z("KeyS")+Z("ArrowUp")-Z("ArrowDown")-H+Number(P),xt=Z("KeyD")-Z("KeyA")+L;'
            'let dt=(window.quyuanRunning||_.has("ShiftLeft")||_.has("ShiftRight")?10.8:P&&G?3.35:U&&Math.abs(H)>.94?4.1:2.3)/Math.max(1,Math.hypot(Ce,xt)),'
            '$t=1-Math.exp(-Ee*17);q+=((Math.sin(Fe)*Ce+Math.cos(Fe)*xt)*dt-q)*$t,k+=((-Math.cos(Fe)*Ce+Math.sin(Fe)*xt)*dt-k)*$t,S&&(q=k=0);'
            'mn=Math.hypot(q,k)>.009;if(mn){let Sn=Math.ceil(Ee*Math.hypot(q,k)/.082)||1;for(let zr=0;zr<Sn;zr++){let zi=q*Ee/Sn,ai=k*Ee/Sn;if(!Ke(zi,ai)&&(te-Te>12e3&&Ae()&&(Te=te,r?.atMapEdge?.()),!(Math.abs(zi)>.002&&Ke(zi,0)||Math.abs(ai)>.002&&Ke(0,ai)))){P&&se();break}}}'
            'ye||(F=Le.tick(F,B+(S?1.19:1.64),Ee,14));'
            '}'
            'a.position.set(X,F,R),a.rotation.set(O,-C,0,"YXZ");'
            'let _exKeep=!!_ex?.afterStep?.({dt:Ee,now:te,x:X,z:R,foot:B,eye:F,yaw:C,pitch:O,vx:q,vz:k,sit:S,story:!!ye,running:!!(window.quyuanRunning||_.has("ShiftLeft")||_.has("ShiftRight")),floor:V,camera:a,keys:_,padX:L,padY:H,setPose:(nx,nz,nb,nyaw,npitch)=>{X=nx,R=nz,B=nb,F=nb+1.64,nyaw!==void 0&&(C=nyaw),npitch!==void 0&&(O=npitch),N=-9999},stopAuto:()=>{P&&se(),G=0},invalidate:g});'
        )
        txt = patch_once(txt, old_ot_body, new_ot_body, "ot_body")

        # 5. Keyboard interception hook (preserving original comma-expression if-statement cleanly!)
        txt = patch_once(
            txt,
            'if((iv.has(te.code)||te.code==="Space")&&r?.takeOver?.(),te.stopImmediatePropagation(),te.code==="Escape"){',
            'if((iv.has(te.code)||te.code==="Space")&&r?.takeOver?.(),te.stopImmediatePropagation(),window.__quyuanExtras?.onKeyDown?.(te,_))return;if(te.code==="Escape"){',
            "keydown_hook",
        )

        # 6. Expose setPose on walk controller return object so UI button clicks can teleport cleanly even when idle
        txt = patch_once(
            txt,
            'get view(){return[X,R,B,C,O].map(te=>+te.toFixed(3))}}}',
            'setPose(nx,nz,nb,nyaw,npitch){Le.reset(),X=nx,R=nz,B=nb,F=nb+1.64,nyaw!==void 0&&(C=nyaw),npitch!==void 0&&(O=npitch),N=-9999,j=0,g()},get view(){return[X,R,B,C,O].map(te=>+te.toFixed(3))}}}',
            "walk_setpose",
        )

    # V2-A: Keep demolished buildings hidden when re-entering walk mode via me()
    txt = patch_once(
        txt,
        'for(let ye of t.values())for(let Ee of ye.nodes)Ee.visible||(T.hidden.push(Ee),Ee.visible=!0);',
        'for(let ye of t.values()){if(window.__quyuanExtras?.isDemolished?.(ye.id))continue;for(let Ee of ye.nodes)Ee.visible||(T.hidden.push(Ee),Ee.visible=!0)}',
        "me_demolished_guard",
    )

    # V2-B: Keep render loop alive when extras animate, and compare eye height against active driving target (2.55m) so parked truck sleeps cleanly
    txt = patch_v0_or_v1(
        txt,
        'Le.busy||mn||Ye||Ce||xt||Math.abs(F-B-(S?1.19:1.64))>5e-4?g():j=0}',
        'Le.busy||mn||Ye||Ce||xt||_exKeep||Math.abs(F-B-(S?1.19:1.64))>5e-4?g():j=0}',
        'Le.busy||mn||Ye||Ce||xt||_exKeep||Math.abs(F-B-(_exDrv?_ex?.getEyeHeight?.()??2.55:S?1.19:1.64))>5e-4?g():j=0}',
        "ot_keepalive_v2",
    )

    # V2-C: Guard fine-building LOD toggle so demolished buildings stay hidden without falsely hiding/resurrecting hotel
    txt = patch_v0_or_v1(
        txt,
        'for(let g of ur)g.shell=r.getObjectByName(g.id);function f(g,v){g.active!==v&&(g.active=v,wu[dm(g.id)]=+v,g.shell.visible=!v,g.id==="no1"&&s&&(s.visible=!v),g.loaded.visible=v,e.shadowMap.needsUpdate=!0)}',
        'for(let g of ur)g.shell=r.getObjectByName(g.id);function f(g,v){if(window.__quyuanExtras?.isDemolished?.(g.id)){g.active=!1,wu[dm(g.id)]=0,g.shell&&(g.shell.visible=!1),g.id==="no1"&&s&&(s.visible=!1),g.loaded&&(g.loaded.visible=!1);return}g.active!==v&&(g.active=v,wu[dm(g.id)]=+v,g.shell.visible=!v,g.id==="no1"&&s&&(s.visible=!v),g.loaded.visible=v,e.shadowMap.needsUpdate=!0)}',
        'for(let g of ur)g.shell=r.getObjectByName(g.id);function f(g,v){let _ex=window.__quyuanExtras;if(_ex?.isDemolished?.(g.id)){g.active=!1,wu[dm(g.id)]=0,g.shell&&(g.shell.visible=!1),g.id==="no1"&&s&&(s.visible=!_ex.isDemolished("hotel")),g.loaded&&(g.loaded.visible=!1);return}g.active!==v&&(g.active=v,wu[dm(g.id)]=+v,g.shell.visible=!v,g.id==="no1"&&s&&(s.visible=!v&&!_ex?.isDemolished?.("hotel")),g.loaded.visible=v,e.shadowMap.needsUpdate=!0)}',
        "fine_demolish_guard_v2",
    )

    # V2-D: Safe elevation & spiral floor fallback in w3() + try/catch guard in lv() for C-building "最后一次下课"
    txt = patch_once(
        txt,
        'function w3(r){return M3.map((e,t)=>{let[n,i,a]=e.from,[s,o]=e.to,c=Math.max(1,Math.ceil(Math.hypot(s-n,o-i)*12)),l=[],h=a;for(let d=0;d<=c;d++){let p=qs(n,s,d/c),f=qs(i,o,d/c);if(h=r(p,f,h),!Number.isFinite(h))throw Error(e.label+" \\u9644\\u8FD1\\u8DEF\\u7EBF\\u53D7\\u963B "+p.toFixed(2)+" "+f.toFixed(2));l.push(h)}',
        'function w3(r){let k=(x,z,y)=>{let v=r(x,z,y);if(Number.isFinite(v))return v;for(let o of[.45,.9,1.35,1.8,-.45,-.9,-1.35,-1.8]){v=r(x,z,y+o);if(Number.isFinite(v))return v}for(let d of[.5,1.1,2,3.2])for(let j=0;j<12;j++){let a=j*Math.PI/6,nx=x+Math.sin(a)*d,nz=z+Math.cos(a)*d;for(let o of[0,.45,.9,-.45,-.9]){v=r(nx,nz,y+o);if(Number.isFinite(v))return v}}return NaN};return M3.map((e,t)=>{let[n,i,a]=e.from,[s,o]=e.to,c=Math.max(1,Math.ceil(Math.hypot(s-n,o-i)*12)),l=[],h=a;for(let d=0;d<=c;d++){let p=qs(n,s,d/c),f=qs(i,o,d/c),nh=k(p,f,h);h=Number.isFinite(nh)?nh:h;l.push(h)}',
        "journey_w3_fallback",
    )
    txt = patch_once(
        txt,
        'function m(){r.clearMotion(),l??=w3(r.floor),u=-1,h=!0,s.classList.add("story"),a.setAttribute("aria-pressed","true"),b(0),t.focus({preventScroll:!0}),n()}',
        'function m(){try{r.clearMotion(),l??=w3(r.floor)}catch(g){console.warn("journey:",g);return}if(!l||!l.length)return;u=-1,h=!0,s.classList.add("story"),a.setAttribute("aria-pressed","true"),b(0),t.focus({preventScroll:!0}),n()}',
        "journey_lv_guard",
    )

    # V2-E: Expose window.quyuanHost (with Matrix4 + resetFineMask) and dynamically load campus/play-extras.js
    host_v1 = (
        f'{MARKER_V1}'
        'window.quyuanHost={'
        'scene:Fi,camera:Ot,renderer:fn,canvas:Ua,walk:Zs,invalidate:Bn,sun:Qt,skyDome:Em,assets:Br,fineBuildings:ur,'
        'THREE:{Group:lt,Vector3:D,Quaternion:ft,Euler:Wn,Box3:ht,Raycaster:sc,Mesh:Ue,Color:de,'
        'SpotLight:As,PointLight:Es,MeshBasicMaterial:Mt,MeshStandardMaterial:_n,BoxGeometry:Yt,SphereGeometry:$o,'
        'CircleGeometry:gh,CylinderGeometry:Ci,ConeGeometry:bh,PlaneGeometry:kt,DoubleSide:Mn,CanvasTexture:ti,'
        'GLTFLoader:kr,gltfLoader:a3}'
        '};'
        'import("./play-extras.js?v=2").catch(e=>console.warn("quyuan extras:",e));'
    )
    host_v2 = (
        f'{MARKER_V2}'
        'window.quyuanHost={'
        'scene:Fi,camera:Ot,renderer:fn,canvas:Ua,walk:Zs,invalidate:Bn,sun:Qt,skyDome:Em,assets:Br,fineBuildings:ur,'
        'resetFineMask:id=>{let k=dm(id);k>0&&(wu[k]=0)},'
        'THREE:{Group:lt,Vector3:D,Quaternion:ft,Euler:Wn,Box3:ht,Matrix4:_e,Raycaster:sc,Mesh:Ue,Color:de,'
        'SpotLight:As,PointLight:Es,MeshBasicMaterial:Mt,MeshStandardMaterial:_n,BoxGeometry:Yt,SphereGeometry:$o,'
        'CircleGeometry:gh,CylinderGeometry:Ci,ConeGeometry:bh,PlaneGeometry:kt,DoubleSide:Mn,CanvasTexture:ti,'
        'GLTFLoader:kr,gltfLoader:a3}'
        '};'
        'import("./play-extras.js?v=7").catch(e=>console.warn("quyuan extras:",e));'
    )
    txt = patch_v0_or_v1(
        txt,
        'window.quyuanFit();Uv.begin();Lu(100);',
        'window.quyuanFit();Uv.begin();Lu(100);' + host_v1,
        'window.quyuanFit();Uv.begin();Lu(100);' + host_v2,
        "host_export_v2",
    )

    # V2-F: Safari/iOS WebKit fullscreen & AudioContext compatibility
    old_fs = 'Lv(document.fullscreenEnabled);Se("fullscreen").onclick=async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{Lv(!1)}};document.addEventListener("fullscreenchange",()=>{let r=!!document.fullscreenElement;for(let e of["fullscreen","walkBig"])Se(e).querySelector("use").setAttribute("href",r?"#exitIcon":"#fullIcon"),Se(e).title=r?"\\u9000\\u51FA\\u5168\\u5C4F":"\\u5168\\u5C4F",Se(e).setAttribute("aria-label",Se(e).title)});'
    new_fs = 'Lv(!!(document.fullscreenEnabled||document.webkitFullscreenEnabled));Se("fullscreen").onclick=async()=>{try{let r=document.fullscreenElement||document.webkitFullscreenElement,e=document.exitFullscreen||document.webkitExitFullscreen,t=document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen;r?e&&await Promise.resolve(e.call(document)):t&&await Promise.resolve(t.call(document.documentElement))}catch{Lv(!1)}};let _fsSync=()=>{let r=!!(document.fullscreenElement||document.webkitFullscreenElement);for(let e of["fullscreen","walkBig"])Se(e).querySelector("use").setAttribute("href",r?"#exitIcon":"#fullIcon"),Se(e).title=r?"\\u9000\\u51FA\\u5168\\u5C4F":"\\u5168\\u5C4F",Se(e).setAttribute("aria-label",Se(e).title)};document.addEventListener("fullscreenchange",_fsSync);document.addEventListener("webkitfullscreenchange",_fsSync);'
    if old_fs in txt:
        txt = patch_once(txt, old_fs, new_fs, "safari_fullscreen")

    old_ac = 'toggle(){if(!r){r=new AudioContext,e=r.createGain(),'
    new_ac = 'toggle(){if(!r){let _ac=window.AudioContext||window.webkitAudioContext;if(!_ac)return;r=new _ac,e=r.createGain(),'
    if old_ac in txt:
        txt = patch_once(txt, old_ac, new_ac, "safari_audiocontext")

    old_lod = 'else ee&&!i&&T.shell'
    new_lod = 'else ee&&!i&&(!It||T===B||P(T)<=55)&&T.shell'
    if old_lod in txt:
        txt = patch_once(txt, old_lod, new_lod, "fine_lod_55m_gate")

    return txt, True


def main():
    txt = WALK_JS.read_text(encoding="utf-8")
    new_txt, changed = apply_bridge_v2(txt)
    if not changed:
        print("[SKIP] Bridge V2 already injected.")
        return
    WALK_JS.write_text(new_txt, encoding="utf-8")
    print(f"[OK] Patched {WALK_JS.name} to V2 ({len(new_txt)} chars)")


if __name__ == "__main__":
    main()
