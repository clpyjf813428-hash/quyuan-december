import * as T from 'three'
const C=v=>new T.Color(v),pi=Math.PI
export function companion(canvas,inputs){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-2,2,2,-2,.2,22)
 cam.position.set(0,0,9)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'})
 renderer.outputColorSpace=T.SRGBColorSpace
 renderer.setClearColor(0x000000,0)
 const group=(parent,x=0,y=0,z=0)=>{const a=new T.Group();parent.add(a);a.position.set(x,y,z);return a}
 const materials=new Map()
 function mat(hex,shine=12){
   const key=hex+' '+shine
   if(!materials.has(key))materials.set(key,new T.MeshPhongMaterial({color:hex,shininess:shine,specular:shine>28?0x777777:0x171b20}))
   return materials.get(key)
 }
 const sphere=new T.SphereGeometry(1,40,26)
 function shape(g,p,col,x,y,z,a=1,b=1,c=1,shine=12){
   const m=new T.Mesh(g,mat(col,shine));p.add(m);m.position.set(x,y,z);m.scale.set(a,b,c);return m
 }
 const oval=(p,...a)=>shape(sphere,p,...a)
 function tube(p,col,r,...pts){
  return shape(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q))),32,r,12),p,col,0,0,0)
 }
 function halo(p,col,r,d,x,y,z){
   return shape(new T.TorusGeometry(r,d,12,48),p,col,x,y,z)
 }
 const night=0x12304b,down=0x092039,white=0xf5feff,orange=0xff8a29,flame=0xfb503d,shine=0xffc35a,aqua=0x26c6bd,blue=0x107389,eye=0x0a1427,blush=0xff978d
 const avatar=group(scene,.45,-1.05,0)
 const body=group(avatar)
 oval(body,night,0,-.61,0,1,1.26,.86)
 oval(body,white,-.06,-.58,.27,.87,1.06,.68)
 const arm=group(body,.86,-.48,.31)
 oval(arm,down,0,-.25,0,.34,.71,.34)
 oval(arm,night,-.04,-.27,.1,.32,.65,.32)
 arm.rotation.z=-.29
 // Twisted ribbed scarf and trailing striped end.
 const tail=group(body,.59,-.08,.56)
 tail.rotation.z=.44
 oval(tail,0xb82930,0,-.37,0,.236,.62,.105)
 oval(tail,flame,.01,-.34,.026,.22,.58,.115)
 for(const [y,r]of [[-.58,.2],[-.69,.16]])oval(tail,shine,0,y,.097,r,.043,.054)
 for(const i of [-1,0,1])oval(tail,flame,.106*i,-.89+.06*i*i,0,.052,.17,.047)
 oval(body,0xbb3034,0,.016,0,1.04,.3,.904)
 oval(body,flame,0,.093,0,1.06,.26,.923)
 for(let i=-9;i<=9;i++){
   const a=i*.136
   let rib=oval(body,i%9===0?0xffb03b:0xf94938,Math.sin(a)*1.015,.068,Math.cos(a)*.889,.062,.196,.041)
   rib.rotation.y=a
 }
 const head=group(avatar,-.025,.89,0)
 oval(head,night,0,.006,0,1.064,1.017,.9)
 oval(head,white,0,-.275,.292,.95,.728,.688)
 const lids=[],orbs=[]
 for(const side of [-1,1]){
   const x=side*.386
   oval(head,white,x,-.092,.471,.526,.632,.449)
   const e=group(head,x,-.047,.926)
   e.rotation.y=side*.22
   orbs.push(e)
   oval(e,eye,0,0,0,.109,.14,.067,50)
   oval(e,0xffffff,-.028,.049,.056,.038,.042,.013)
   oval(e,0xb4e7fc,.042,-.04,.056,.014,.015,.008)
   const cheek=oval(head,blush,side*.601,-.26,.868,.15,.074,.024)
   cheek.rotation.y=side*.44
   const brow=tube(head,down,.023,[x-.078,.193,.879],[x,.22,.884],[x+.078,.205,.849])
   brow.rotation.z=side*.045
   lids.push(tube(head,night,.021,[x-.095,-.064,.938],[x,-.025,.95],[x+.095,-.064,.936]))
 }
 oval(head,0xb63b23,0,-.315,.951,.164,.093,.126)
 const beak=oval(head,orange,0,-.26,.985,.202,.101,.162)
 oval(head,shine,-.014,-.228,1.049,.134,.060,.101)
 // Soft mint earmuffs with an enamel snowflake pin.
 tube(head,down,.098,[-1.04,.057,0],[-.94,.654,0],[-.52,.975,0],[0,1.08,0],[.51,.98,0],[.94,.65,0],[1.04,.057,0])
 tube(head,aqua,.066,[-1.06,.08,.04],[-.953,.68,.04],[-.51,1.028,.04],[0,1.126,.04],[.51,1.028,.04],[.953,.68,.04],[1.06,.08,.04])
 for(let side of [-1,1]){
   const pad=group(head,side*1.015,.084,0);pad.rotation.y=side*1.45
   oval(pad,blue,0,0,0,.491,.53,.231)
   oval(pad,aqua,0,0,.076,.477,.504,.222)
   halo(pad,0x96fff4,.35,.025,0,0,.227)
   oval(pad,0x128b9b,0,0,.209,.325,.335,.117)
   for(let i=0;i<3;i++){
     const bar=oval(pad,white,0,0,.333,.034,.214,.018)
     bar.rotation.z=i*pi/3
   }
 }
 head.rotation.y=-.342
 body.rotation.y=-.23
 const gun=group(avatar,-.51,-.61,.926)
 gun.rotation.z=-.12
 const axis=new T.Vector3(-.8,.72,-.44).normalize()
 const singleAngle=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis)
 const volleyAngle=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-.76,.67,.72).normalize())
 gun.quaternion.copy(singleAngle)
 function pot(r,t,h,y,c){
  return shape(new T.CylinderGeometry(r,t,h,48),gun,c,0,y,0)
 }
 function ring(c,r,t,y){const a=halo(gun,c,r,t,0,y,0);a.rotation.x=pi/2;return a}
 pot(.426,.41,1.18,.2,blue)
 pot(.465,.41,.65,.23,aqua)
 ring(night,.386,.068,-.305);ring(shine,.451,.038,.46)
 ring(0x137e90,.459,.07,.55);ring(aqua,.495,.081,.676);ring(0xb4fff5,.492,.065,.72)
 pot(.46,.43,.106,.695,night)
 const ball=oval(gun,white,0,.965,0,.443,.448,.443,19)
 // The same penguin quick-loads a rotating three-tube snow launcher.
 const rotor=group(gun,0,.72,0)
 const barrels=[]
 for(let i=0;i<3;i++){
  const a=2*i*pi/3
  const slot=group(rotor,Math.cos(a)*.245,0,Math.sin(a)*.245)
  shape(new T.CylinderGeometry(.219,.209,.42,22),slot,blue,0,.17,0)
  shape(new T.CylinderGeometry(.224,.222,.095,22),slot,i===0?shine:aqua,0,.35,0)
  shape(new T.CylinderGeometry(.181,.181,.031,22),slot,night,0,.396,0)
  barrels.push(oval(slot,white,0,.454,0,.163,.168,.163,19))
 }
 const foot=oval(body,down,-.53,-.72,.91,.61,.292,.209)
 foot.rotation.z=.54
 const fin=oval(body,night,-.51,-.677,.99,.505,.266,.225)
 fin.rotation.z=.54
 const pin=group(body,-.24,-.739,1.221)
 oval(pin,shine,0,0,0,.133,.133,.044)
 oval(pin,flame,0,0,.018,.095,.095,.039)
 for(let i=0;i<3;i++){let a=oval(pin,white,0,0,.064,.012,.074,.012);a.rotation.z=i*pi/3}
 scene.add(new T.HemisphereLight(0xe3fbff,0xffdddf,1.94))
 const sun=new T.DirectionalLight(0xfff0d7,2.27);sun.position.set(-4,7,5);scene.add(sun)
 const edge=new T.DirectionalLight(0x9bffff,3.2);edge.position.set(4,2,-4);scene.add(edge)
 const key=new T.DirectionalLight(0xeeffff,.68);key.position.set(1,.3,5);scene.add(key)
 let w=0,last=-1,then=-1e6,moving=0,sway=0,back=0,slot=0
 const calm=matchMedia('(prefers-reduced-motion:reduce)').matches
 const render=t=>{
  if(document.hidden||canvas.hidden||!inputs.on())return
  const dt=t-then,blink=t%3860,walk=t-moving<145
  if(t-last<(dt<520||blink<165||walk?28:calm?260:66))return
  last=t
  let size=Math.min(870,Math.ceil(canvas.clientWidth*Math.min(2.2,devicePixelRatio*1.48)))
  if(!size||size<8)return
  if(size!==w){w=size;renderer.setSize(w,w,false)}
  const rapid=inputs.auto(),recoil=rapid?119:414
  const kick=Math.max(0,1-dt/recoil),push=Math.sin(Math.min(1,dt/recoil)*pi)*kick*(calm?.18:rapid?.8:1.73)
  gun.quaternion.copy(rapid?volleyAngle:singleAngle)
  ball.visible=!rapid;rotor.visible=rapid
  if(rapid){
   rotor.rotation.y=(slot-(calm?0:1-T.MathUtils.smoothstep(dt,0,120)))*2*pi/3
   for(let i=0;i<3;i++)barrels[i].scale.setScalar(.165*(i===slot?T.MathUtils.smoothstep(dt,15,114):1))
  }
  const closed=blink<126&&!calm
  lids.forEach(q=>q.visible=closed);orbs.forEach(q=>q.visible=!closed)
  let idle=calm?0:Math.sin(t*.0033)
  back+=((walk&&!calm?.053:0)-back)*.178
  avatar.scale.setScalar(.967);avatar.position.set(.4+push*.127+sway,-1.256+.023*idle-push*.151+Math.sin(t*.013)*back,0)
  avatar.rotation.z=.009*idle-.13*push+Math.cos(t*.0065)*back*.73
  sway*=.77
  head.rotation.z=-.069+.019*idle-.047*push
  head.rotation.y=-.367+.023*idle
  arm.rotation.z=-.315+.038*idle+.44*push
  tail.rotation.z=.42-.041*idle+push*.46
  beak.position.y=-.26+.018*push
  ball.scale.setScalar(.443*Math.min(1,Math.max(.001,(dt-95)/231)))
  gun.position.set(-.51+push*.19,(rapid?-.525:-.61)-push*.11,.926)
  renderer.render(scene,cam)
 }
 const tick=t=>{render(t);requestAnimationFrame(tick)}
 requestAnimationFrame(tick)
 return {kick(t){then=t;if(inputs.auto())slot=(slot+1)%3},walk(){moving=performance.now()},look(v){sway=T.MathUtils.clamp(sway+v*.00041,-.098,.098)}}
}
