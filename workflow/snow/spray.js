import * as T from 'three'
import {RoundedBoxGeometry} from './bricks.js'
const v=(...a)=>new T.Vector3(...a)
const white=new T.MeshStandardMaterial({color:0xf8fdff,emissive:0x9ad8ff,emissiveIntensity:.24})
const lit=new T.MeshBasicMaterial({color:0xffffff})
const snow=new T.IcosahedronGeometry(1,2),brick=new RoundedBoxGeometry(1,1,1,1,.09)
const color=new T.MeshStandardMaterial({roughness:.43})
const star=()=>{
 const path=new T.Shape()
 for(let i=0;i<8;i++){
  const r=i%2?.296:1,x=r*Math.cos(i*Math.PI/4),y=r*Math.sin(i*Math.PI/4)
  i?path.lineTo(x,y):path.moveTo(x,y)
 }
 path.closePath()
 return new T.ExtrudeGeometry(path,{depth:.11,bevelSegments:1,bevelThickness:.04,bevelSize:.034})
}
const fleck=star()
const dummy=new T.Object3D(),set=(mesh,i)=>{dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}
const rand=(a,b)=>a+Math.random()*(b-a)
export function spray(scene,walls){
 const flights=[],effects=[]
 const group=new T.Group()
 group.name='SnowEffects';scene.add(group)
 const batch=(g,m,n)=>{
   const obj=new T.InstancedMesh(g,m,n)
   obj.frustumCulled=false
   group.add(obj)
   return obj
 }
 const sweep=(a)=>{for(const obj of a){obj.removeFromParent();obj.dispose()}}
 function begin(camera,target,origin,hit){
  const pos=origin.clone().unproject(camera)
  pos.sub(camera.position).normalize().multiplyScalar(.66).add(camera.position)
  const length=target.distanceTo(camera.position)
  const mesh=batch(snow,white,7)
  flights.push({target,pos,length,mesh,hit,start:performance.now(),duration:Math.min(485,132+length*9)})
 }
 function burst(point,spot,camera,now){
  const pushed=spot?.broken
  const chips=pushed?spot.list.map(q=>{
    const c=walls.testPoint(spot.plane,q.x,q.y,q.d*.5)
    const velocity=spot.plane.n.clone().multiplyScalar(rand(.98,3.14)).addScaledVector(spot.plane.u,(q.dx+rand(-1,1))*.92)
    velocity.y=rand(1.32,4.74)+q.dy*.47
    const scale=v(q.r-q.l,q.t-q.b,q.d+.032)
    return {c,velocity,scale,spin:v(rand(-5,5),rand(-6,6),rand(-6,6)),life:rand(.85,1.67)}
  }):[]
  const norm=spot?.plane.n||camera.position.clone().sub(point).normalize(),side=spot?.plane.u||v(norm.z,0,-norm.x).normalize()
  const bits=spot?42:15,flakes=spot?24:7,drift=spot?1:.49
  const sparks=Array.from({length:bits+flakes},(_,i)=>{
    let a=rand(0,6.283),r=rand(.8,5.7)*drift
    const velocity=norm.clone().multiplyScalar(rand(1.24,3.21)).addScaledVector(side,r*Math.sin(a))
    velocity.addScaledVector(spot?.plane.v||v(0,1,0),r*Math.cos(a));velocity.y+=rand(.26,2.15)
    return {velocity,sz:i<bits?rand(.03,.112):rand(.098,.248),life:rand(.64,1.24),spin:rand(-4,4)}
  })
  const b=batch(brick,color,chips.length||1),f=batch(fleck,lit,flakes),ice=batch(snow,white,bits)
  b.count=chips.length
  if(chips.length){
   const blocks=spot.list
   for(let i=0;i<chips.length;i++){
    const c=[0x70e5dc,0x5acada,0x9dedf2,0xd0f6f2,0x5ab8d7,0x8bd9ed,0xffce73][blocks[i].color]
    b.setColorAt(i,new T.Color(c))
   }
  }
  for(let i=0;i<flakes;i++)f.setColorAt(i,new T.Color([0xffdb72,0xffffff,0x9df7ff][i%3]))
  effects.push({point,norm,start:now,chips,sparks,b,f,ice,bits,floor:Math.min(point.y-.18,camera.position.y-1.63)})
 }
 function update(camera,now){
  for(let f of [...flights]){
   const x=T.MathUtils.clamp((now-f.start)/f.duration,0,1)
   if(x>=1){sweep([f.mesh]);flights.splice(flights.indexOf(f),1);const patch=f.hit();burst(f.target,patch,camera,now);continue}
   for(let i=0;i<7;i++){
    const j=Math.max(x-i*.021,0),t=Math.pow(j,1.47)
    dummy.position.lerpVectors(f.pos,f.target,t);dummy.position.y+=Math.sin(t*Math.PI)*Math.min(.45,.019*f.length)
    const r=Math.min(.165,.041+t*f.length*.05)
    dummy.scale.setScalar(i?j>0?r*(.46-.059*i):0:r)
    if(i)dummy.position.y+=.033*Math.sin(i*4+now*.052)*t
    set(f.mesh,i)
   }
   f.mesh.instanceMatrix.needsUpdate=true
  }
  for(const e of [...effects]){
    const t=Math.max(0,(now-e.start)*.001)
    if(t>1.78){sweep([e.b,e.f,e.ice]);effects.splice(effects.indexOf(e),1);continue}
    e.chips.forEach((p,i)=>{
      const v=p.velocity,g=12.4
      const fall=(v.y+Math.sqrt(Math.max(0,v.y*v.y+2*g*(p.c.y-e.floor-.138))))/g
      dummy.position.copy(p.c).addScaledVector(v,Math.min(t,fall)+.53*Math.max(0,t-fall))
      if(t<=fall)dummy.position.y-=.5*g*t*t
      else{
        const tau=t-fall
        dummy.position.y=e.floor+.138+Math.max(0,(fall*g-v.y)*.37*tau-.5*g*tau*tau)
      }
      const spin=Math.min(t,fall+.48)
      dummy.rotation.set(p.spin.x*spin,p.spin.y*spin,p.spin.z*spin)
      dummy.scale.copy(p.scale).multiplyScalar(T.MathUtils.smoothstep(p.life-t,0,.51))
      set(e.b,i)
    })
    e.sparks.forEach((s,i)=>{
      dummy.position.copy(e.point).addScaledVector(e.norm,.26).addScaledVector(s.velocity,t)
      dummy.position.y-=t*t*(i<e.bits?4.8:2.7)
      dummy.quaternion.copy(camera.quaternion);dummy.rotateZ(t*s.spin+i)
      dummy.scale.setScalar(s.sz*T.MathUtils.smoothstep(s.life-t,0,s.life*.93))
      if(i<e.bits)set(e.ice,i);else set(e.f,i-e.bits)
    })
    for(const m of [e.b,e.ice,e.f])m.instanceMatrix.needsUpdate=true
  }
  return flights.length+effects.length>0
 }
 return {update,begin,get busy(){return flights.length>0},clear(){
   sweep([...flights.map(p=>p.mesh),...effects.flatMap(e=>[e.b,e.ice,e.f])])
   effects.length=flights.length=0
 }}
}
