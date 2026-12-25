// One input owns each stream. Schedule against the scene's own frame clock,
// so throttling, tab switches and a late frame never build up a burst to repay.
const period=1000/8
export function trigger({canvas,walk,fire,mode,hud,aim,center,ready,release,launch,lookSway,invalidate,notice}){
 const label=fire.querySelector('span')
 const touch=()=>matchMedia('(pointer:coarse)').matches
 const locked=()=>document.pointerLockElement===canvas
 const dragScale=isTouch=>isTouch?1.75:Math.max(1.45,Math.min(2.15,(Math.PI*2.15)/(Math.max(480,innerWidth)*.0031)))
 let auto=new URLSearchParams(location.search).get('fire')==='auto'
 let held=null,nextAt=0,burst=0,total=0,linger
 function hint(){
  if(locked())return auto?'已锁视角 · 移动鼠标 360° 转向，按住左键扫射 · Esc 解锁':'已锁视角 · 移动鼠标 360° 转向，左键发射 · Esc 解锁'
  if(auto)return touch()?'按住扫射，滑动转向 · 地面也能挖':'按住左键边扫边转 · 按 V 锁鼠标 360° · R 复原'
  return touch()?'连打两球能挖地！点「机枪」切换连发':'两球打穿楼板！按 V 锁鼠标 360° · G 机枪 · R 复原'
 }
 function paint(){
  hud.classList.toggle('automatic',auto)
  mode.setAttribute('aria-pressed',String(auto))
  mode.title=auto?'机枪已开，点击切回单发（G）':'切换至机枪，按住连发（G）'
  fire.title=auto?'按住左键边扫边转，或按 F 扫射（按 V 锁视角 360°）':'鼠标点击命中处，或按 F 发射（按 V 锁视角 360°）'
  fire.setAttribute('aria-label',auto?'按住连发雪球':'发射雪球')
  label.textContent=auto?'扫射':'发射'
 }
 function stop(immediate=false){
  const prev=held
  if(prev)prev.locked=false
  held=null
  clearTimeout(linger)
  hud.classList.remove('spraying')
  walk.snowClearEdge?.()
  if(prev?.el?.hasPointerCapture?.(prev.id))prev.el.releasePointerCapture(prev.id)
  if(!immediate&&prev&&burst>0)linger=setTimeout(paint,650)
  else paint()
 }
 function toggle(){
  stop(true);release();auto=!auto;paint()
  notice(auto?hint():'已切回单发 · 同一处打两次',2300)
  invalidate()
 }
 function tick(now){
  if(!held)return
  if(!ready()||(held.locked&&!locked())||now-nextAt>620){stop(true);return}
  if(now>=nextAt){
   // The next shot samples the current aim. Never replay queued pointer moves.
   nextAt=Math.max(nextAt+period,now+period*.55)
   if(launch()){
    total++;burst++
    label.textContent=burst<1000?burst+' 发':'999+'
   }
  }
  invalidate()
 }
 function start(owner){
  if(held||!auto||!ready())return
  held=owner;burst=0;clearTimeout(linger)
  hud.classList.add('spraying')
  nextAt=performance.now();tick(nextAt)
 }
 function down(e){
  if(!auto||!ready()||e.button!==0)return
  const el=e.currentTarget
  if(el===canvas&&e.pointerType==='touch')return
  // If already firing via keyboard (F), leave mouse dragging free to rotate the camera.
  if(held)return
  e.preventDefault();e.stopImmediatePropagation()
  canvas.focus({preventScroll:true})
  const isLocked=locked()
  if(isLocked){
   center()
   start({el,id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,locked:true,turned:true,touch:false})
   return
  }
  if(el===canvas)aim(e.clientX,e.clientY);else center()
  el.setPointerCapture(e.pointerId)
  start({el,id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,locked:false,turned:el!==canvas,touch:e.pointerType==='touch'})
 }
 function move(e){
  if(held?.id!==e.pointerId)return
  if(e.pointerType==='mouse'&&!(e.buttons&1)){stop();return}
  if(held.locked&&!locked()){stop(true);return}
  if(locked()){center();return}
  e.stopImmediatePropagation()
  const dx=e.clientX-held.x,dy=e.clientY-held.y
  if(!held.turned&&Math.hypot(e.clientX-held.sx,e.clientY-held.sy)>3)held.turned=true
  if(held.turned){
   walk.snowLook(dx,dy,dragScale(held.touch))
   if(!held.touch&&held.el===canvas)walk.snowEdge?.(e.clientX,e.clientY)
   lookSway?.(dx)
   center()
  }else if(held.el===canvas){
   aim(e.clientX,e.clientY)
  }
  held.x=e.clientX;held.y=e.clientY
 }
 const up=e=>{if(held?.id===e.pointerId)stop()}
 for(const el of [canvas,fire]){
  el.addEventListener('pointerdown',down,true)
  el.addEventListener('pointermove',move,true)
  el.addEventListener('lostpointercapture',up)
 }
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,up,true)
 window.addEventListener('keyup',e=>{if(e.code==='KeyF'&&held?.key)stop()},true)
 fire.addEventListener('contextmenu',e=>e.preventDefault())
 mode.onclick=e=>{e.preventDefault();toggle();canvas.focus({preventScroll:true})}
 paint()
 return {hint,toggle,stop,tick,press:()=>start({key:true}),
  get auto(){return auto},get firing(){return !!held},get burst(){return burst},get total(){return total}}
}
