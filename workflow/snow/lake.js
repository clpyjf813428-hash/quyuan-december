// Falling starts in the same collision table as ordinary floor breaks. The
// oxygen clock starts only when the eyes cross the measured surface of the lake.
import * as T from 'three'

const capacity=4
const clamp=T.MathUtils.clamp
export function lakeRescue({walk,modelRoot,scene,walls,cancel,reset,tone,notice,invalidate}){
 const $=id=>document.getElementById(id),hud=$('partyHud'),layer=$('undertow')
 const time=$('breathTime'),bar=$('airLeft'),bubbles=$('bubbles')
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 let current=null,air=capacity,previous=0,under=false,lost=0,lastTick=0
 let yaw=0,tilt=0,ease=0,materials=new Map(),start=0
 const droplets=[]
 const ring=new T.Mesh(new T.RingGeometry(.93,1,64),new T.MeshBasicMaterial({
  color:0xdbfaff,transparent:true,depthWrite:false,side:T.DoubleSide
 }))
 ring.rotation.x=Math.PI*.5
 ring.visible=false;scene.add(ring)
 for(let i=0;i<32;i++){
  const el=document.createElement('i')
  const k=i*7.357,r=3+13*Math.pow((i*.618)%1,2)
  el.style.cssText='left:'+((i*37.15)%100)+'%;width:'+r+'px;height:'+r+'px'
  bubbles.append(el);droplets.push([el,k,r])
 }
 $('swimBack').onclick=event=>{
  event.preventDefault()
  if(current)reset()
 }
 function leave(){
  current=null;under=false;ring.visible=false
  hud.classList.remove('swimming')
  layer.hidden=true
  for(const [m,was]of materials)m.visible=was
  materials.clear()
  air=capacity
  invalidate()
 }
 function arrive(x,z,now){
  start=now;under=true
  if(document.pointerLockElement)try{document.exitPointerLock?.()}catch{}
  // From below, expose the underside of the bridge. The water surface
  // goes back immediately on leaving, including a reset or a station jump.
  modelRoot.traverseVisible(m=>{
   if(!m.isMesh||m.material.name!=='lake'||materials.has(m.material))return
   materials.set(m.material,m.material.visible);m.material.visible=false
  })
  ring.position.set(x,current.water+.025,z)
  ring.visible=true
  layer.hidden=false
  tone(216,53,.5,.088)
  for(let i=0;i<11;i++)tone(190+304*Math.random(),430+560*Math.random(),.064+Math.random()*.14,.016,.052*i)
 }
 function update(camera,now){
  if(!walls.spots.length&&!current)return
  const [x,z,y,a,b]=walk.view
  const hit=walk.active&&walls.step.wetAt(x,z,y)
  if(!hit){if(current)leave();return}
  if(current!==hit){
   if(current)leave()
   current=hit;previous=now;air=capacity;lastTick=capacity
   yaw=a;tilt=b;ease=0
   cancel()
   if(document.pointerLockElement)try{document.exitPointerLock?.()}catch{}
   hud.classList.add('swimming')
   $('snowNotice').hidden=true
  }
  const dt=document.hidden||document.querySelector('dialog[open]')?0:clamp((now-previous)*.001,0,.12)
  previous=now;invalidate()
  if(!under){
   if(camera.position.y>current.water+.015)return
   arrive(x,z,now)
  }
  air=Math.max(0,air-dt)
  const r=air/capacity,t=capacity-air
  // A short buoyant lift after impact. Turning the camera takes priority.
  if(!still.matches&&ease<1){
   if(Math.abs(tilt-b)>.014||Math.abs(a-yaw)>.015)ease=1
   else{
    const e=Math.min(1,t/1.45),v=e*e*(3-2*e)
    const delta=(1.12-tilt)*(v-ease)/Math.max(.00001,1-ease)
    if(delta>.0001){walk.snowLook(0,-delta/.0031);tilt+=delta}
    ease=v
   }
  }
  const age=(now-start)*.001
  ring.scale.setScalar(.16+age*1.37)
  ring.material.opacity=Math.max(0,.74-age*.65)
  ring.visible=ring.material.opacity>0
  if(!still.matches){
   for(const [el,k,size]of droplets){
    const u=(k*.234+t*(.3+.019*size))%1
    el.style.transform='translate3d('+10*Math.cos(u*8+k)+'px,'+(-114*u)+'dvh,0)'
    el.style.opacity=String(.1+.68*Math.sin(Math.PI*u))
   }
  }
  layer.style.setProperty('--tide',(r>.21?.55:.55+.44*(1-r/.21)).toFixed(3))
  layer.classList.toggle('low',air<1.35)
  bar.style.transform='scaleX('+r+')'
  const text=(Math.ceil(air*10)*.1).toFixed(1)+' 秒'
  if(time.textContent!==text)time.textContent=text
  if(Math.ceil(air)<lastTick){lastTick=Math.ceil(air);tone(145,68,.27,.072);tone(97,58,.15,.042,.19)}
  if(air<=0){
   lost++
   leave()
   walk.start(5)
   if(walls.step.wetAt(...walk.view))walk.start(0)
   tone(88,272,.37,.06);tone(330,604,.43,.046,.26)
   notice(walk.stop===5?'咕噜……氧气耗尽，已在湖畔步道重生':'咕噜……氧气耗尽，已在西门重生',2950)
  }
 }
 return {update,leave,get wet(){return !!current},get submerged(){return under},get remaining(){return air},get respawns(){return lost}}
}
