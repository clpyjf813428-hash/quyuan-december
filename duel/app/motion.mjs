const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const diff=n=>Math.atan2(Math.sin(n),Math.cos(n))
const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
export function fighter(T,fit,arena,...glbs) {
  return makeActor(T,fit,arena,glbs,false)
}
export function opponent(T,fit,arena,glb){
  return makeActor(T,fit,arena,[glb],true)
}

// Only the opponent receives these presentation layers. Never write back to duel state.
function robeMotion(T,model){
  const {joints:j,bank}=model
  const slash=[...bank.keys()].find(k=>/^slash$/i.test(k))
  const target=new T.Quaternion(),angles=new T.Euler()
  const aim=(part,x,y,z,weight)=>{
    target.setFromEuler(angles.set(x,y,z))
    j[part].quaternion.slerp(target,weight)
  }
  const upper=['Body','Head','ArmL','ArmR','ElbowL','ElbowR','HandL','HandR']
  const from=upper.map(k=>j[k].quaternion.clone())
  let blending=1
  function transition(change,reset,dt){
    if(reset)blending=1
    else if(change){
      upper.forEach((key,i)=>from[i].copy(j[key].quaternion))
      blending=0
    }
    blending=Math.min(1,blending+dt*8)
  }
  function settle(){
    if(blending<1)upper.forEach((key,i)=>j[key].quaternion.slerp(from[i],1-ease(blending)))
  }
  // Retain the model's own raised hand if its Ready pose already has one.
  model.pose('Ready',0,1)
  const lifted=j.ArmL.rotation.x<-.15||j.ElbowL.rotation.x<-1.45
  function standby(phase){
    if(lifted)return
    const breath=Math.sin(phase*Math.PI*2)
    aim('ArmL',-.47+breath*.034,.32,.54,.97)
    aim('ElbowL',-1.7+breath*.07,.04,.05,1)
    aim('HandL',-.23,.51,.32+breath*.06,.95)
    aim('ArmR',-.12,-.14,-.33,.94)
    aim('ElbowR',-.32+breath*.06,0,0,.94)
  }
  function cut(age,delay){
    const wind=ease(age/(delay*.64)),swing=ease((age-delay+.17)/.22)
    const weight=wind*(1-ease((age-delay-.085)/.235))
    aim('Body',.05+.19*swing,-.45+.91*swing,.065-.16*swing,weight)
    aim('Head',-.07-.07*swing,.32-.62*swing,-.05+.08*swing,weight)
    aim('ArmR',-1.28-.42*swing,-.59+.9*swing,-.72+.9*swing,weight)
    aim('ElbowR',-1.17+1.05*swing,.08,0,weight)
    aim('HandR',.16-.32*swing,.29,-.16+.42*swing,weight)
    aim('ArmL',.25+.41*swing,-.08,.45,weight)
    aim('ElbowL',-.72+.38*swing,0,0,weight)
  }
  return {slash,standby,cut,transition,settle}
}
function floorSupport(T,model){
  // Track the sole vertices in the bottom 2 cm of the bind pose. Body and
  // collision stay on the arena pivot. Walk and run retain their flight phase.
  const shoes=model.root.getObjectByName('Shoes'),foot=new T.Vector3()
  const supports=[]
  const attr=shoes.geometry.attributes.position
  for(let i=0;i<attr.count;i++)if(attr.getY(i)<=.02001)supports.push(i)
  function ground(pivot,arena,down){
    pivot.updateWorldMatrix(true,false)
    model.root.updateMatrixWorld(true)
    let bottom=Infinity
    for(const i of supports){
      shoes.getVertexPosition(i,foot).applyMatrix4(shoes.matrixWorld)
      if(foot.y<bottom)bottom=foot.y
    }
    const correction=arena.matrixWorld.elements[13]-bottom
    if(Number.isFinite(correction))model.root.position.y=down?correction:Math.max(0,correction)
  }
  return ground
}
function makeActor(T,fit,arena,glbs,bot) {
  const pivot=new T.Group()
  arena.add(pivot)
  const models=glbs.map((g,i)=>{
    const rig=fit.setup(g),joints={}
    rig.root.traverse(n=>{
      if(n.isBone)joints[n.name]=n
      if(n.isSkinnedMesh&&!n.name.endsWith('_Ink'))n.castShadow=true
    })
    if(Object.keys(joints).length!==16||!rig.root.getObjectByName('FitScale'))throw Error('人物骨架不匹配')
    rig.root.visible=i===0
    pivot.add(rig.root)
    return {...rig,joints,ground:floorSupport(T,rig)}
  })
  const robe=bot?robeMotion(T,models[0]):null
  let phase=0,clip='',move='',age=0,hand='R',event=null,angle=0,markerY=2.04
  function mask(open){models.forEach(({root},i)=>root.visible=i===Number(open))}
  function update(dt,s,events,reset=false){
    if(!Number.isFinite(dt)||dt<0)dt=0
    if(reset||!Number.isFinite(angle)){
      if(reset){phase=0;move=clip='';age=0;hand='R';event=null}
      angle=Number.isFinite(s.yaw)?s.yaw:0
    }
    const e=events.find(e=>['attack','dash','blue','red','purple','domain','slash'].includes(e.type))
    const changed=e||s.action!==move
    if(e||s.action!==move){
      if(e?.type==='attack')hand=hand==='R'?'L':'R'
      age=0;move=s.action;event=e
    }else age+=dt
    const dist=Math.hypot(pivot.position.x-s.x,pivot.position.z-s.z)
    const cutting=bot&&move==='slash',delay=event?.delay||.75
    const next=move==='run'?'Run':move==='walk'?'Walk':cutting&&robe.slash?robe.slash:'Ready'
    const locoSwap=(clip==='Walk'||clip==='Run')&&(next==='Walk'||next==='Run')
    robe?.transition(changed&&!locoSwap,reset,dt)
    if(next!==clip){if(!clip||next==='Ready'||clip==='Ready')phase=0;clip=next}
    phase=(phase+(reset?0:clip==='Ready'?dt/2.4:Math.min(dt*2.7,dist/(clip==='Run'?2.1644:1.1083))))%1
    let facing=Number.isFinite(s.yaw)?s.yaw:angle
    if(cutting&&event?.type==='slash'){
      const bearing=Math.atan2(event.tx-event.x,event.tz-event.z)
      if(Number.isFinite(bearing))facing+=diff(bearing-facing)*(1-ease((age-delay-.06)/.23))
    }
    angle+=diff(facing-angle)*(1-Math.exp(-dt*32))
    if(!Number.isFinite(angle))angle=0
    pivot.position.set(s.x,0,s.z);pivot.rotation.y=angle
    const raise=clamp(age/.095,0,1)
    for(const {pose,joints:j,root,ground} of models){
      // The wind-up is exactly 45 ticks. Keep the last key of a one-shot clip
      // instead of wrapping the sampler back to its first key.
      const sample=cutting&&robe.slash?Math.min(.999999,age/(delay+20/60)):phase
      pose(clip,sample,reset?1:dt)
      root.position.y=0
      root.rotation.x=0
      const turn=(name,x=0,y=0,z=0)=>{
        const node=j[name]
        node.rotateX(x);node.rotateY(y);node.rotateZ(z)
      }
      const bend=(name,x,a)=>{j[name].rotation.x+=(x-j[name].rotation.x)*a}
      if(bot&&(move==='idle'||cutting&&!robe.slash))robe.standby(phase)
      if(cutting){
        if(!robe.slash)robe.cut(age,delay)
      }else if(move==='attack'){
        const progress=age/(event?.delay||.16),h=hand
        const amount=clamp(1-Math.abs(progress-1)*.88,0,1)
        const reach=Math.sin(amount*Math.PI*.5)
        const side=h==='L'?1:-1
        turn('Body',reach*.18,-side*.46*reach,0)
        bend('Arm'+h,-1.61,reach);bend('Elbow'+h,-.1,reach)
        turn('Head',-.11*reach,side*.25*reach)
      }else if(move==='dash'){
        turn('Body',.57*raise);turn('Head',-.4*raise)
        for(const h of ['L','R']){bend('Arm'+h,.76,raise);bend('Elbow'+h,-.48,raise)}
      }else if(move==='hit'){
        const a=Math.min(1,age*24)*Math.exp(-age*4)
        turn('Body',-.56*a,0,.2*a);turn('Head',-.2*a)
      }else if(move==='down'){
        const a=Math.sin(Math.min(1,age*2.3)*1.57)
        bend('LegL',-1.36,a);bend('LegR',-1.3,a)
        bend('KneeL',1.46,a);bend('KneeR',1.45,a)
        turn('Body',.85*a,0,.18*a);turn('Head',.44*a)
      }else if(['blue','red','purple','domain'].includes(move)){
        const both=move==='purple'||move==='domain',left=move==='blue'
        const charge=clamp(age/(event?.delay||.45),0,1)
        const release=clamp((charge-.64)*3,0,1)
        const a=raise*(1-clamp((age-(event?.delay||.45))/.28,0,1))
        turn('Body',(.21*release-.06)*a,(left?-.25:.25)*a)
        for(const h of ['R','L']){
          if(!both&&(h==='L')!==left)continue
          const sign=h==='L'?1:-1
          bend('Arm'+h,move==='domain'?-1.29:-.87-.78*release,a)
          bend('Elbow'+h,move==='domain'?-1.28:-1.58+1.46*release,a)
          turn('Arm'+h,0,-.1*sign*a,sign*a*(both?-.25:.12))
        }
      }
      if(bot)robe.settle()
      if(move==='down'||(bot&&clip==='Ready'))ground(pivot,arena,move==='down')
      if(bot){
        if(reset){
          j.Head.updateWorldMatrix(true,false)
          markerY=clamp(j.Head.matrixWorld.elements[13]-arena.position.y+.43,1.88,2.22)
        }
      }
    }
  }
  return {pivot,models,mask,update,get markerY(){return markerY}}
}
export function follow(T,world,origin){
  const {camera}=world
  let yaw=0,offset=0,pitch=0,zoom=1,hold=0
  function drag(dx,dy){
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return
    offset=clamp(offset+dx*.005,-1.08,1.18)
    pitch=clamp(pitch+dy*.004,-.17,.54)
    hold=1.5
  }
  function wheel(dir){
    if(!Number.isFinite(dir))return
    zoom=clamp(zoom+dir*.001,.86,1.46)
  }
  function update(dt,state,mode,snap=false){
    const p=state.player,b=state.bot
    if(!Number.isFinite(dt)||dt<0)dt=0
    if(snap){offset=0;pitch=0;hold=0;zoom=1}
    if(hold>0)hold-=dt
    else if(mode==='fight'){offset*=Math.exp(-dt*2.35);pitch*=Math.exp(-dt*2.35)}
    const W=Number.isFinite(camera.aspect)&&camera.aspect>0?camera.aspect:1
    const V=Math.tan((Number.isFinite(camera.fov)?camera.fov:48)*Math.PI/360),H=Math.max(.05,V*W)
    const L=Math.max(.01,Math.hypot(b.x-p.x,b.z-p.z))
    const lobby=mode==='lobby',narrow=W<.78
    const distance=(narrow?4.2:lobby?4.18:4.48)*zoom
    const desired=Math.atan2(b.x-p.x,b.z-p.z)
    // Over one shoulder. Increase separation at close range. Keep both projected centers inside the safe frame.
    const base=(lobby?1.33*Math.min(1,(H/.82)**1.25):.32*Math.min(1,H/.65))+.78*clamp(1-L/4,0,1)
    const target=desired+base+offset
    yaw=(snap||!Number.isFinite(yaw))?target:yaw+diff(target-yaw)*(1-Math.exp(-dt*12))
    const off=diff(yaw-desired)
    const maxOffset=Math.asin(Math.min(1,1.17*H*(distance/L+.58)))
    yaw=desired+clamp(off,-maxOffset,maxOffset)
    if(!Number.isFinite(yaw))yaw=Number.isFinite(desired)?desired:0
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    const span=L*Math.sin(yaw-desired)
    const back=Math.max(distance,Math.abs(span)/Math.max(.06,H*1.24)-L*Math.cos(yaw-desired)*.45)
    const shoulder=clamp(span*back/(2*back+Math.max(0,L*Math.cos(yaw-desired))),-back*H*.51,back*H*.51)
    const cx=p.x-dx*back-dz*shoulder,cz=p.z-dz*back+dx*shoulder
    const height=Math.max(.45,(narrow?2.08:lobby?1.53:2.16)+pitch*back)
    const aim=lobby?(narrow?.45:.44):narrow?.92:.81
    camera.position.set(origin.x-cx,origin.y+height,origin.z-cz)
    camera.lookAt(origin.x-cx-dx*back,origin.y+aim,origin.z-cz-dz*back)
    camera.updateMatrixWorld()
  }
  function worldMove(x,z){
    const safeYaw=Number.isFinite(yaw)?yaw:0
    const k=Math.max(1,Math.hypot(x,z))
    return {moveX:(-Math.cos(safeYaw)*x+Math.sin(safeYaw)*z)/k,moveZ:(Math.sin(safeYaw)*x+Math.cos(safeYaw)*z)/k}
  }
  function project(s,y){
    const v=new T.Vector3(origin.x-s.x,origin.y+y,origin.z-s.z).project(camera)
    const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
    return {x:Number.isFinite(v.x)?(1+v.x)*w/2:-100,y:Number.isFinite(v.y)?(1-v.y)*h/2:-100}
  }
  return {update,drag,wheel,worldMove,project}
}
