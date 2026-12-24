"""Idempotently inject minimal, clean runtime bridge hooks into campus/walk-7727ab04059a.js
so campus/play-extras.js can power:
  - Custom 3D character skins (skin-yellow.glb, skin-girl.glb, extensible registry)
  - Smooth Third-Person (3P) campus walk + 1P/3P toggle + mouse-wheel zoom
  - Drivable Dayun Heavy Truck (dayun-truck.glb) with steering, lights, horn & campus terrain following
"""
from pathlib import Path

WALK_JS = Path(r"D:\QFNU-Rizhao\work\quyuan-web-3p\campus\walk-7727ab04059a.js")
MARKER = "/*QUYUAN_EXTRAS_BRIDGE_V1*/"


def patch_once(src: str, old: str, new: str, label: str) -> str:
    n = src.count(old)
    if n != 1:
        raise RuntimeError(f"[{label}] expected 1 occurrence, found {n}: {old[:80]!r}")
    return src.replace(old, new, 1)


def main():
    txt = WALK_JS.read_text(encoding="utf-8")
    if MARKER in txt:
        print("[SKIP] Bridge already injected.")
        return

    # 1. Spot jump notification in ge(te)
    txt = patch_once(
        txt,
        'w.value="",w.blur(),j=0,o.focus({preventScroll:!0}),g()}function me(te=0){',
        'w.value="",w.blur(),j=0,o.focus({preventScroll:!0}),window.__quyuanExtras?.onSpotJump?.({x:X,z:R,foot:B,yaw:C,pitch:O,stop:ee}),g()}function me(te=0){',
        "ge_spot_jump",
    )

    # 2. Walk enter notification in me(te)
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

    # 4. Keep render loop alive when extras are animating (3P walk / idle / truck physics)
    txt = patch_once(
        txt,
        'Le.busy||mn||Ye||Ce||xt||Math.abs(F-B-(S?1.19:1.64))>5e-4?g():j=0}',
        'Le.busy||mn||Ye||Ce||xt||_exKeep||Math.abs(F-B-(S?1.19:1.64))>5e-4?g():j=0}',
        "ot_keepalive",
    )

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

    # 6b. Guard fine-building LOD toggle so demolished buildings stay hidden until restored
    txt = patch_once(
        txt,
        'for(let g of ur)g.shell=r.getObjectByName(g.id);function f(g,v){g.active!==v&&(g.active=v,wu[dm(g.id)]=+v,g.shell.visible=!v,g.id==="no1"&&s&&(s.visible=!v),g.loaded.visible=v,e.shadowMap.needsUpdate=!0)}',
        'for(let g of ur)g.shell=r.getObjectByName(g.id);function f(g,v){if(window.__quyuanExtras?.isDemolished?.(g.id)){g.active=!1,wu[dm(g.id)]=0,g.shell&&(g.shell.visible=!1),g.id==="no1"&&s&&(s.visible=!1),g.loaded&&(g.loaded.visible=!1);return}g.active!==v&&(g.active=v,wu[dm(g.id)]=+v,g.shell.visible=!v,g.id==="no1"&&s&&(s.visible=!v),g.loaded.visible=v,e.shadowMap.needsUpdate=!0)}',
        "fine_demolish_guard",
    )

    # 7. Expose window.quyuanHost and dynamically load campus/play-extras.js right after Lu(100);
    host_snippet = (
        f'{MARKER}'
        'window.quyuanHost={'
        'scene:Fi,camera:Ot,renderer:fn,canvas:Ua,walk:Zs,invalidate:Bn,sun:Qt,skyDome:Em,assets:Br,fineBuildings:ur,'
        'THREE:{Group:lt,Vector3:D,Quaternion:ft,Euler:Wn,Box3:ht,Raycaster:sc,Mesh:Ue,Color:de,'
        'SpotLight:As,PointLight:Es,MeshBasicMaterial:Mt,MeshStandardMaterial:_n,BoxGeometry:Yt,SphereGeometry:$o,'
        'CircleGeometry:gh,CylinderGeometry:Ci,ConeGeometry:bh,PlaneGeometry:kt,DoubleSide:Mn,CanvasTexture:ti,'
        'GLTFLoader:kr,gltfLoader:a3}'
        '};'
        'import("./play-extras.js?v=2").catch(e=>console.warn("quyuan extras:",e));'
    )
    txt = patch_once(
        txt,
        'window.quyuanFit();Uv.begin();Lu(100);',
        'window.quyuanFit();Uv.begin();Lu(100);' + host_snippet,
        "host_export",
    )

    WALK_JS.write_text(txt, encoding="utf-8")
    print(f"[OK] Patched {WALK_JS.name} ({len(txt)} chars)")


if __name__ == "__main__":
    main()
