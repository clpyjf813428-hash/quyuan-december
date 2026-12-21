import * as T from 'three'
import {companion} from './penguin.js'
import {winterWalls} from './surface.js'
import {spray} from './spray.js'
const $=id=>document.getElementById(id)
export function party({walk,scene,assets,modelRoot,dome,renderer,canvas,invalidate,compact,software}){
 const ret=$('reticle'),bag=$('carry'),fire=$('cast'),undo=$('undo'),avatar=$('companion'),hint=$('snowNotice'),clock=$('deadline')
 let greeted=false,cam,stowed=false,clean=false,gesture=null,timer,queue=null,previous,readout='',audio=null,enabled=true
 const aim=new T.Vector2()
 function live(){return walk.active&&!walk.studySit&&!clean&&!stowed}
 const penguin=companion(avatar,{on:live})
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
   try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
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
   queue=null;fx.clear();walls.reset();count();center();invalidate();tone(330,880,.28,.038)
 }
 function carry(){
   stowed=!stowed
   if(stowed)queue=null
   fire.hidden=avatar.hidden=ret.hidden=stowed
   bag.setAttribute('aria-pressed',String(stowed))
   bag.querySelector('span').textContent=stowed?'拿出':'收起'
   canvas.classList.toggle('armed',!stowed)
   notice(stowed?(matchMedia('(pointer:coarse)').matches?'点背包拿出企鹅':'再按 Q 拿出企鹅'):'拖动瞄准，同一处连发两球')
   center();invalidate()
 }
 function shot(pos=aim.clone()){
   if(!live()||!cam||document.hidden||!$('loading').hidden)return
   if(fx.busy){queue=pos;return}
   const hit=walls.pick(cam,pos)
   if(hit.loading){notice('精细楼体载入中，请稍候');return}
   const start=performance.now()
   penguin.kick(start)
   wake();tone(339,78,.177,.082)
   const rect=avatar.getBoundingClientRect()
   const from=new T.Vector3((rect.x+rect.width*.19)/innerWidth*2-1,1-(rect.y+rect.height*.756)/innerHeight*2,0)
   fx.begin(cam,hit.point,from,()=>{
     const spot=walls.apply(hit)
     if(spot){
      ret.classList.remove('hit');void ret.offsetWidth;ret.classList.add('hit')
      const broken=spot.broken
      if(broken){
        tone(224,79,.23,.067)
        for(let i=0;i<4;i++)tone([659,830,988,1318][i],[661,832,990,1320][i],.315,.036,.035*i)
        notice('积木蹦开啦！',1300)
      }else{
        tone(523,530,.16,.049);tone(784,782,.245,.047,.06)
        notice('再打一次这里，弹开积木',2050)
      }
     }else if(hit.spot?.broken)notice('这里已打开，试试旁边的墙')
     else if(!hit.miss)notice('瞄准建筑墙面试试')
     else notice('靠近一点，瞄准墙面')
     count();return spot
   })
   invalidate()
 }
 function cancel(){gesture=null;queue=null;center()}
 const dispatch=()=>{queue=null;fx.clear();center();invalidate()}
 addEventListener('resize',cancel);addEventListener('blur',cancel)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();else{count();invalidate()}})
 canvas.addEventListener('pointerdown',e=>{
  if(!live()||gesture||e.button!==0)return
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
  if(e.pointerType==='mouse')setAim(e.clientX,e.clientY)
 })
 canvas.addEventListener('pointermove',e=>{
   if(!live())return
   if(e.buttons||gesture||document.pointerLockElement===canvas){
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
 bind(fire,()=>{center();shot()});bind(undo,reset);bind(bag,carry)
 dome.snowKey=e=>{
   if(!walk.active||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,select,textarea,dialog,[contenteditable]'))return false
   const actions={KeyF:shot,KeyQ:carry,KeyR:reset}
   if(!actions[e.code])return false
   e.preventDefault();e.stopImmediatePropagation()
   if(!e.repeat)actions[e.code]()
   return true
 }
 $('walkStop').addEventListener('change',dispatch)
 canvas.classList.add('armed')
 const picker=$('walkStop')
 for(const i of [27,28,29])picker.prepend(picker.querySelector('option[value="'+i+'"]'))
 picker.value=''
 center()
 const game={walls,fx,get stowed(){return stowed},get aim(){return aim.toArray()},get sound(){return enabled}}
 window.onSnowReady?.(game)
 return {update(camera,now,hidden){
   cam=camera;clean=hidden
   if(previous){
     const dist=previous.distanceTo(camera.position)
     if(dist>5){dispatch();hint.hidden=true}
     else if(dist>.002)penguin.walk()
   }else previous=camera.position.clone()
   if(!greeted&&$('loading').hidden){
    greeted=true;notice(matchMedia('(pointer:coarse)').matches?'滑动瞄准，同一处打两次':'点击墙面，或按 F 连发两球',5500)
   }
   previous.copy(camera.position)
   if(walk.terrain&&!walk.terrain.ice)walk.terrain.ice=walls.step
   walls.sync()
   if(fx.update(camera,performance.now()))invalidate()
   if(queue&&!fx.busy){const q=queue;queue=null;shot(q)}
 },paint(){}}
}
