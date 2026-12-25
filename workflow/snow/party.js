import * as T from 'three'
import {lakeRescue} from './lake.js'
import {companion} from './penguin.js'
import {winterWalls} from './surface.js'
import {spray} from './spray.js'
import {trigger} from './trigger.js'
const $=id=>document.getElementById(id)
export function party({walk,scene,assets,modelRoot,dome,renderer,canvas,invalidate,compact,software}){
 const ret=$('reticle'),bag=$('carry'),fire=$('cast'),undo=$('undo'),avatar=$('companion'),hint=$('snowNotice'),clock=$('deadline')
 let greeted=false,cam,stowed=false,clean=false,gesture=null,timer,queue=null,previous,readout='',audio=null,enabled=true
 let lake
 const aim=new T.Vector2()
 function live(){return walk.active&&!clean&&!stowed&&!lake?.wet}
 const ready=()=>!!(live()&&cam&&!document.hidden&&$('loading').hidden&&!document.querySelector('dialog[open]'))
 const penguin=companion(avatar,{on:live,auto:()=>control.auto})
 function notice(text,duration=1850){
   clearTimeout(timer);hint.hidden=false;hint.textContent=text
   timer=setTimeout(()=>{hint.hidden=true},duration)
 }
 const tools=$('walkTools')
 const sound=document.createElement('button')
 sound.id='sound';sound.className='glass';sound.title='开关雪球音效';sound.setAttribute('aria-label','雪球音效');sound.setAttribute('aria-pressed','true')
 sound.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3z"/><path d="m16 10 5 5m0-5-5 5"/><path d="M16 8q4 4 0 8M19 5q7 7 0 14"/></svg>'
 tools.insertBefore(sound,$('cleanView'));tools.appendChild($('walkBig'))
 const tone=(hz,finish,seconds,gain,wait=0)=>{
   if(!enabled||!audio)return
   const at=audio.currentTime+wait,v=audio.createGain(),osc=audio.createOscillator()
   osc.type='sine';osc.frequency.setValueAtTime(hz,at);osc.frequency.exponentialRampToValueAtTime(finish,at+seconds)
   v.gain.setValueAtTime(.0001,at);v.gain.exponentialRampToValueAtTime(gain,at+.01);v.gain.exponentialRampToValueAtTime(.0001,at+seconds)
   osc.connect(v);v.connect(audio.destination);osc.start(at);osc.stop(at+seconds+.03)
 }
 function wake(){
   if(!enabled)return
   try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio??=new AC();if(audio.state==='suspended')audio.resume()?.catch?.(()=>{})}catch{}
 }
 sound.onclick=()=>{enabled=!enabled;sound.setAttribute('aria-pressed',String(enabled));wake();tone(640,810,.179,.044)}
 const walls=winterWalls({modelRoot,assets,scene,walk,renderer,invalidate,notice})
 const fx=spray(scene,walls)
 const center=()=>setAim(innerWidth/2,innerHeight/2)
 function setAim(x,y){
   if(Math.hypot(x-innerWidth/2,y-innerHeight/2)<4){x=innerWidth/2;y=innerHeight/2}
   aim.set(x/innerWidth*2-1,1-y/innerHeight*2)
   ret.style.left=x+'px';ret.style.top=y+'px'
 }
 const control=trigger({canvas,walk,fire,mode:$('rapid'),hud:$('partyHud'),aim:setAim,center,ready,invalidate,notice,
   lookSway:v=>penguin.look(v),
   release:()=>{queue=null;gesture=null;center()},launch:()=>shot(aim.clone(),true)})
 function count(){
   const n=walls.spots.length
   clock.hidden=!n
   undo.disabled=!n&&!fx.busy
   if(!n){readout='';return}
   const next=Math.min(...walls.spots.map(s=>s.until)),secs=Math.max(0,Math.ceil((next-Date.now())/1000))
   const label=n===1?'复原':n+' 处 · 最早复原'
   const text=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
   if(readout!==label+text){
    clock.querySelector('span').textContent=label;clock.querySelector('time').textContent=text;readout=label+text
   }
 }
 setInterval(count,300)
 function reset(){
   const wet=lake.wet
   cancel();fx.clear();walls.reset()
   if(wet){lake.leave();previous=null;notice('得救啦！已复原桥面',1850)}
   count();invalidate();tone(330,880,.28,.038)
 }
 function carry(){
   stowed=!stowed
   cancel();$('rapid').hidden=stowed
   fire.hidden=avatar.hidden=ret.hidden=stowed
   bag.setAttribute('aria-pressed',String(stowed))
   bag.querySelector('span').textContent=stowed?'拿出':'收起'
   canvas.classList.toggle('armed',!stowed)
   notice(stowed?(matchMedia('(pointer:coarse)').matches?'点背包拿出企鹅':'再按 Q 拿出企鹅'):control.hint())
   center();invalidate()
 }
 function shot(pos=aim.clone(),rapid=false){
   if(!ready())return false
   if(!rapid&&fx.busy){queue=pos;return false}
   if(rapid&&control.burst===0){clearTimeout(timer);hint.hidden=true}
   const hit=walls.pick(cam,pos,rapid)
   const start=performance.now()
   penguin.kick(start)
   wake()
   if(rapid)tone(414,88,.085,.046)
   else tone(339,78,.177,.082)
   const rect=avatar.getBoundingClientRect()
   const from=new T.Vector3((rect.x+rect.width*(rapid?.294:.19))/innerWidth*2-1,1-(rect.y+rect.height*(rapid?.702:.756))/innerHeight*2,0)
   fx.begin(cam,hit.point,from,()=>{
     // A ball already in flight can strike bricks made by the one ahead.
     // Its aim is frozen on launch, even while the player turns or strafes.
     const contact=rapid?hit.atImpact():hit
     const spot=walls.apply(contact)
     if(spot){
      if(rapid){
       ret.classList.toggle('shatter',spot.broken)
       ret.classList.add('contact')
       clearTimeout(blink);blink=setTimeout(()=>ret.classList.remove('contact','shatter'),94)
       if(spot.broken){tone(202,85,.115,.034);tone(1010,1220,.094,.019,.015)}
       else tone(636,827,.096,.026)
      }else{
       ret.classList.remove('hit');void ret.offsetWidth;ret.classList.add('hit')
       if(spot.broken){
        tone(224,79,.23,.067)
        for(let i=0;i<4;i++)tone([659,830,988,1318][i],[661,832,990,1320][i],.315,.036,.035*i)
        notice(spot.liquid?'噗通！雪球融化了':spot.pit?'挖开了！往边上走就能爬出去':spot.slab?'打穿了！':spot.tree?'树被雪球掀翻了！':'积木蹦开啦！',1550)
       }else{
        tone(523,530,.16,.049);tone(784,782,.245,.047,.06)
        notice('再打一次积木，打穿这里',2050)
       }
      }
     }else if(!rapid)notice(hit.miss?'瞄准校园里的任意物体':'换个落点再试试')
     count()
     return {spot,point:contact.point}
   },rapid)
   undo.disabled=false
   invalidate();return true
 }
 let blink
 function cancel(){control.stop(true);gesture=null;queue=null;center()}
 function dispatch(){cancel();fx.clear();count();invalidate()}
 addEventListener('resize',cancel);addEventListener('blur',cancel)
 addEventListener('pagehide',dispatch)
 document.addEventListener('freeze',dispatch)
 document.addEventListener('resume',cancel)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)dispatch();else{count();invalidate()}})
 const lockBtn=$('lockView')
 function syncLock(){
  const locked=document.pointerLockElement===canvas
  if(locked&&lake?.wet){try{document.exitPointerLock?.()}catch{}return}
  if(!locked)control.stop(true)
  $('partyHud').classList.toggle('locked',locked)
  if(lockBtn){
   lockBtn.setAttribute('aria-pressed',String(locked))
   lockBtn.querySelector('span').textContent=locked?'已锁视角':'锁视角'
   lockBtn.title=locked?'按 Esc 或 V 释放鼠标':'锁定鼠标，移动即可 360° 自由转视角（V / 鼠标中键）'
  }
  gesture=null;walk.snowClearEdge?.();center()
  if(locked)notice(control.hint(),2400)
  invalidate()
 }
 document.addEventListener('pointerlockchange',syncLock)
 if(lockBtn)lockBtn.onclick=e=>{e.preventDefault();if(lake?.wet){if(document.pointerLockElement)try{document.exitPointerLock?.()}catch{}return}walk.snowLockToggle?.();canvas.focus({preventScroll:true})}
 canvas.addEventListener('pointerdown',e=>{
  if(!live())return
  if(e.button===1){e.preventDefault();walk.snowLockToggle?.();return}
  if(document.pointerLockElement===canvas){
   if(e.button===0&&!control.auto){center();shot(aim.clone(),false)}
   return
  }
  if(gesture||e.button!==0)return
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
  if(e.pointerType==='mouse')setAim(e.clientX,e.clientY)
 })
 canvas.addEventListener('pointermove',e=>{
   if(!live())return
   if(document.pointerLockElement===canvas){
    if(Math.abs(e.movementX)<=350)penguin.look(e.movementX)
    center()
    return
   }
   if(e.buttons||gesture){
    if(gesture&&gesture.id===e.pointerId&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>3)gesture.moved=true
    penguin.look(e.movementX);center()
   }else if(e.pointerType==='mouse')setAim(e.clientX,e.clientY)
 })
 canvas.addEventListener('pointerleave',()=>{if(!gesture)center()})
 canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==gesture?.id)return
  const was=gesture;gesture=null
  if(!was.moved&&e.pointerType==='mouse'&&Math.hypot(e.clientX-was.x,e.clientY-was.y)<4){
   setAim(e.clientX,e.clientY);shot()
  }else center()
 })
 for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(gesture?.id===e.pointerId)gesture=null})
 function bind(button,fn){button.onclick=e=>{e.preventDefault();fn();canvas.focus({preventScroll:true})}}
 fire.onclick=e=>{
   e.preventDefault()
   // Pointer firing starts on press. A synthetic keyboard/AT click has detail 0.
   if(!control.auto||e.detail===0){center();shot(aim.clone(),control.auto)}
   canvas.focus({preventScroll:true})
 }
 bind(undo,reset);bind(bag,carry)
 dome.snowKey=e=>{
   if(!walk.active||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,select,textarea,dialog,[contenteditable]'))return false
   if(e.code==='Escape'||e.code==='KeyH'||e.code==='Home'||/^(Digit|Numpad)[0-9]$/.test(e.code))cancel()
   const actions={KeyF:control.auto?control.press:shot,KeyG:control.toggle,KeyQ:carry,KeyR:reset,KeyV:()=>{if(lake?.wet){if(document.pointerLockElement)try{document.exitPointerLock?.()}catch{}return}walk.snowLockToggle?.()}}
   if(!actions[e.code])return false
   e.preventDefault();e.stopImmediatePropagation()
   if(!e.repeat)actions[e.code]()
   return true
 }
 $('walkStop').addEventListener('change',()=>{dispatch();canvas.focus({preventScroll:true})})
 canvas.classList.add('armed')
 const picker=$('walkStop')
 for(const i of [27,28,29])picker.prepend(picker.querySelector('option[value="'+i+'"]'))
 picker.value=''
 center()
 lake=lakeRescue({walk,scene,modelRoot,walls,cancel:dispatch,reset,tone,notice:(...a)=>{previous=null;notice(...a)},invalidate})
 const game={walls,fx,control,lake,get stowed(){return stowed},get aim(){return aim.toArray()},get sound(){return enabled}}
 window.onSnowReady?.(game)
 return {update(camera,now,hidden){
   if(hidden&&!clean)cancel()
   cam=camera;clean=hidden
   if(previous){
     const dist=previous.distanceTo(camera.position)
     if(dist>5){dispatch();hint.hidden=true}
     else if(dist>.002)penguin.walk()
   }else previous=camera.position.clone()
   if(!greeted&&$('loading').hidden){
    greeted=true
    const bridge=walk.stop===1&&new URLSearchParams(location.search).get('look')==='down'
    notice(bridge?(compact?'按住雪花打穿桥面 · 落水后点复原':'按住 F 打穿桥面 · 落水后按 R 上岸'):control.hint(),4250)
   }
   previous.copy(camera.position)
   if(walk.terrain&&!walk.terrain.ice)walk.terrain.ice=walls.step
   walls.sync()
   lake.update(camera,now)
   control.tick(performance.now())
   if(fx.update(camera,performance.now()))invalidate()
   if(queue&&!fx.busy){const q=queue;queue=null;shot(q)}
 },paint(){}}
}
