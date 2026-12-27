const skills=[
  ['domain','领域','2','Digit2',45,'范围减速，命中增伤','#efc986','M12 2 2 12l10 10 10-10Z M12 6l-5 6 5 6 5-6Z M12 2v20'],
  ['purple','茈','1','Digit1',38,'蓄力后直线贯穿','#d9adff','M12 3c-6 0-8 5-5 9s11 0 7-4-12 1-11 7 10 9 15 3 1-14-4-15 M15 13l6-5M4 7l4 3'],
  ['red','赫','E','KeyE',20,'近身爆发，击退对手','#ffa192','M12 5V1m0 22v-4M1 12h4m14 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3 M12 8l4 4-4 4-4-4Z'],
  ['blue','苍','Q','KeyQ',16,'牵引远处的对手','#89e0ff','M2 9Q10-3 18 6Q23 13 16 16Q9 18 10 10Q4 12 7 18Q13 25 22 15M2 5v4h4m12 6h4v4'],
  ['dash','冲刺','空格','Space',7,'沿移动方向短暂闪避','#c3e9ff','M3 6h8L4 13h8L6 19l14-9h-8l6-4M1 17h3'],
  ['attack','普攻','左键','KeyJ',0,'近身连点可打出三段','#ffdda0','M5 15 2 11l3-3 2 2V6l3-1 1 4V4h3l1 5 1-4 3 1v4l2-2 1 5-4 5v3H8v-3Z M7 10l6 2-1 3M8 18h10']
]
const $=id=>document.getElementById(id)
const show=(id,value)=>{const el=$(id),s=String(value);if(el.textContent!==s)el.textContent=s}
const keymap=Object.fromEntries(skills.map(([id,,,code])=>[code,id]))
const moves=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
export async function launch(mod,data,read,hooks={}){
  const {three:T,core,fx,fit,motion,campusScene}=mod
  if(!core)throw Error('等待战斗模块交接')
  // Extract small config primitives so heavy metadata arrays can be GC'd after makeWorld.
  const {origin,radius,test}=data
  let rafId=0,settleId=0,stopped=false,disposed=false,ready=false,contextLost=false
  const held=new Set(),pending=[]
  let drag=null,stick=null,sx=0,sz=0,last=0,carry=0,remaining=0,loanTimer=0
  function clear(){
    held.clear();pending.length=0;stick=drag=null;sx=sz=0
    $('nub').style.transform='none';last=carry=0
    show('notice','');show('loanToast','');remaining=loanTimer=0
  }
  function stop(){
    stopped=true
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    if(settleId){cancelAnimationFrame(settleId);settleId=0}
    clear()
  }
  hooks.registerStop?.(stop)
  const stage=$('stage')
  let world=null,arena=null,renderer=null,camera=null,scene=null,effects=null,state=null,mode='loading',dirty=true,fxDirty=false
  let scheduleFrame=()=>{}
  stage.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    contextLost=true
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    if(settleId){cancelAnimationFrame(settleId);settleId=0}
    if(ready&&mode==='fight')pause()
    else clear()
    $('loading').hidden=false
    $('status').textContent='图形上下文暂时中断，正在尝试恢复画面…'
  })
  stage.addEventListener('webglcontextrestored',()=>{
    if(stopped||disposed)return
    if(!ready){location.reload();return}
    contextLost=false
    try{
      world.restoreTextures?.()
      world.resize()
      last=0;carry=0;dirty=true;fxDirty=true
      effects?.sync?.(state)
      renderer.render(scene,camera)
      $('loading').hidden=true
      notice('画面已恢复',1.2)
      scheduleFrame()
    }catch(err){
      stop()
      hooks.onError?.(err)
    }
  })
  world=await campusScene.makeWorld(mod,data,read,stage)
  data=null
  if(stopped||contextLost)return {stop}
  ;({arena,renderer,camera,scene}=world)
  const {lowPower}=world
  const players={player:motion.fighter(T,fit,arena,world.player,world.open),bot:motion.opponent(T,fit,arena,world.bot)}
  const cam=motion.follow(T,world,origin)
  const forced=new URLSearchParams(location.hash.slice(1)).get('seed')
  const fixed=forced!==null&&/^\d{1,10}$/.test(forced)?Number(forced)>>>0:null
  let seed=0
  function newMatch(){
    const number=crypto.getRandomValues(new Uint32Array(1))[0]||1
    seed=fixed??(number===seed?(number%4294967295)+1:number)
    return core.createDuel({seed,radius})
  }
  let duel=newMatch()
  const borrowable=['blue','red','purple']
  const displayDebt=amount=>(Math.ceil(Math.max(0,amount)*10-1e-8)/10).toFixed(1)
  const displayAmount=n=>(Math.round((n+1e-9)*100)/100).toFixed(2)
  effects=fx?.createDuelFX({THREE:T,scene:arena,camera,lowPower,origin:{x:0,y:0,z:0}})
  if(test)$('proof').hidden=false
  state=duel.getState()
  let prior='',open=false,elapsed=0,ending=0
  const controls={}
  const coarse=()=>document.body.classList.toggle('coarse',matchMedia('(pointer:coarse)').matches)
  window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')document.body.classList.add('coarse')},{capture:true})
  coarse()
  let quality=0,slow=0,sampled=0,period=0
  $('quality').onclick=()=>{
    if(!canInteract())return
    quality=(quality+1)%3
    world.setQuality(['auto','smooth','high'][quality])
    show('quality',['自动','流畅','清晰'][quality])
    dirty=true;fxDirty=true
  }
  const ids=['player','bot']
  const barIDs=[['p','player'],['b','bot']]
  const cache={}
  const skillIDs=skills.map(s=>s[0])
  const canInteract=()=>ready&&!stopped&&!contextLost&&$('loading').hidden
  function setMode(value){
    clear();mode=value;document.body.dataset.mode=mode
    $('cover').hidden=value!=='paused'
    $('target').hidden=mode==='over'
    document.activeElement?.blur()
  }
  function notice(msg,time=1){show('notice',msg);remaining=time}
  function pose(dt,reset=false,events=state.events){
    for(const id of ids)players[id].update(dt,state[id],events.length?events.filter(e=>e.source===id):events,reset)
    cam.update(dt,state,mode,reset)
  }
  function choose(value){
    setMode(value)
    if(value==='fight')duel=newMatch()
    state=duel.reset();effects?.reset()
    elapsed=ending=0
    pose(0,true)
    if(value==='fight')notice('对局开始',.88)
    hud()
  }
  function finish(){
    setMode('over')
    show('outcome',({player:'胜利',bot:'惜败',draw:'平局'})[state.winner])
    show('reason',state.remaining<=0?'时间到':'对局结束')
    show('score','五条悟  '+Math.ceil(state.player.hp)+'　／　'+Math.ceil(state.bot.hp)+'  宿傩　·　'+Math.ceil(state.time)+' 秒')
  }
  function toggle(){
    open=!open;players.player.mask(open)
    show('maskLabel',open?'戴上眼罩':'摘下眼罩')
    $('veil').style.display=open?'none':''
    $('mask').setAttribute('aria-pressed',String(open))
    $('mask').setAttribute('aria-label',open?'戴上眼罩':'摘下眼罩')
    if(mode==='fight')notice(open?'已摘下眼罩':'已戴上眼罩',.6)
  }
  function pause(help=false){
    if(mode!=='fight'&&mode!=='lobby')return
    prior=mode;setMode('paused')
    show('dialogTitle',help?'对战指南':'已暂停')
    show('back',prior==='lobby'?'知道了':'继续对局')
    $('leave').hidden=prior==='lobby'
    $('cover').querySelector('details').open=false
    $('cover').querySelector('.card').scrollTop=0
    $('back').focus({preventScroll:true})
  }
  function resume(){if(mode==='paused')setMode(prior)}
  function action(id){
    if(!canInteract()||mode!=='fight')return
    const cost=controls[id].cost
    if(state.player.cooldowns[id]<=0&&state.player.energy<cost){
      if(!state.loan||!borrowable.includes(id))notice('咒力不足',.62)
      else if(state.loan.debt>0)notice('还清后可再借',.75)
      else if(state.loan.retry>0)notice('稍后再试',.62)
    }
    if(!pending.includes(id))pending.push(id)
  }
  for(const [id,label,key,code,cost,desc,tint,path] of skills){
    const button=document.createElement('button')
    button.className='skill'
    button.dataset.id=id
    button.style.setProperty('--tint',tint)
    button.setAttribute('aria-label',label+'，'+desc)
    button.innerHTML='<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg><b>'+label+'</b><kbd>'+key+'</kbd>'+(cost?'<sup>'+cost+'</sup>':'')+'<em></em>'
    controls[id]={button,cost,cd:button.querySelector('em'),total:1}
    button.addEventListener('pointerdown',e=>{if(e.button===0){e.preventDefault();action(id)}})
    button.addEventListener('keydown',e=>{
      if(e.code==='Enter'){e.preventDefault();if(!e.repeat)action(id)}
    })
    $('skills').append(button)
    const row=document.createElement('div')
    row.innerHTML='<b>'+label+'</b><strong class="desktop">'+key+'</strong>'+desc+'<span>'+cost+' 咒力</span>'
    $('legend').append(row)
  }
  let prevX=-1,prevY=-1
  function target(){
    const pt=cam.project(state.bot,players.bot.markerY),x=Math.round(pt.x),y=Math.max(innerHeight<525?62:78,Math.round(pt.y))
    if(x!==prevX||y!==prevY){
      $('target').style.transform='translate3d('+(x-8)+'px,'+(y-16)+'px,0)'
      prevX=x;prevY=y
    }
  }
  function hud(){
    for(const [k,id] of barIDs){
      const s=state[id],energy=Math.floor(s.energy*4)/4
      if(cache[k]!==s.hp){
        cache[k]=s.hp;show(k+'hp',Math.ceil(s.hp))
        $(k+'h').style.transform=$(k+'life').style.transform='scaleX('+s.hp/100+')'
      }
      if(cache[id]!==energy){
        cache[id]=energy;show(k+'en',Math.floor(s.energy))
        $(k+'e').style.transform='scaleX('+energy/100+')'
      }
    }
    if(state.loan){
      const {debt,retry}=state.loan
      const can=borrowable.some(id=>state.player.cooldowns[id]<=0&&state.player.energy<controls[id].cost)
      $('loan').hidden=mode!=='fight'&&mode!=='paused'
      $('loan').classList.toggle('owed',debt>0)
      show('loan',debt>0?'待还 '+displayDebt(debt):retry>0?'再借 '+displayDebt(retry)+' 秒':can?'可借 · 25%':'透支待命')
    }
    const t=Math.ceil(state.remaining),pad=n=>String(n).padStart(2,'0')
    show('clock',pad(Math.floor(t/60))+':'+pad(t%60))
    $('clock').style.color=t<11?'#ffc0a3':''
    target()
    for(const id of skillIDs){
      const c=controls[id],n=Math.ceil((state.player.cooldowns[id]||0)*20)/20
      const empty=state.player.energy<c.cost
      if(c.n===n&&c.empty===empty)continue
      c.n=n;c.empty=empty
      if(n<=0)c.total=.001
      c.total=Math.max(c.total,n)
      c.button.classList.toggle('cool',n>0)
      c.button.classList.toggle('empty',state.player.energy<c.cost)
      c.button.style.setProperty('--cd',100*n/c.total+'%')
      const txt=n>0?(n<1?(Math.ceil(n*10)/10).toFixed(1):Math.ceil(n)):''
      if(c.cd.textContent!==String(txt))c.cd.textContent=txt
    }
  }
  $('start').onclick=$('again').onclick=()=>{if(canInteract())choose('fight')}
  $('leave').onclick=$('home').onclick=()=>{if(canInteract())choose('lobby')}
  $('guide').onclick=()=>{if(canInteract())pause(true)}
  $('pause').onclick=()=>{if(canInteract())pause()}
  $('back').onclick=()=>{if(canInteract())resume()}
  $('mask').onclick=()=>{if(canInteract())toggle()}
  window.addEventListener('blur',()=>{clear();if(mode==='fight')pause()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='fight')pause()})
  window.addEventListener('keydown',e=>{
    if(!canInteract())return
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const k=e.code
    if(k==='Escape'){
      e.preventDefault();if(!e.repeat){if(mode==='paused')resume();else if(mode==='fight')pause()}
      return
    }
    if(k==='KeyV'&&['fight','lobby'].includes(mode)&&!e.repeat){toggle();return}
    if(k==='Enter'&&!e.repeat&&e.target===document.body&&['lobby','over'].includes(mode)){choose('fight');return}
    if(mode!=='fight')return
    if(moves.has(k)){e.preventDefault();held.add(k)}
    if(keymap[k]){e.preventDefault();if(!e.repeat)action(keymap[k])}
  })
  window.addEventListener('keyup',e=>held.delete(e.code))
  stage.addEventListener('contextmenu',e=>e.preventDefault())
  stage.addEventListener('wheel',e=>{if(canInteract()&&mode!=='paused'){cam.wheel(e.deltaY);dirty=true;fxDirty=true}},{passive:true})
  stage.onpointerdown=e=>{
    if(!canInteract()||drag||!['lobby','fight'].includes(mode))return
    stage.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0}
  }
  stage.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    const x=e.clientX-drag.x,y=e.clientY-drag.y
    drag.moved+=Math.hypot(x,y)
    if(drag.moved>4){cam.drag(x,y);dirty=true;fxDirty=true}
    drag.x=e.clientX;drag.y=e.clientY
  }
  stage.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return
    if(drag.moved<=4&&e.button===0&&e.pointerType==='mouse')action('attack')
    drag=null
  }
  stage.onlostpointercapture=stage.onpointercancel=()=>drag=null
  const base=$('stick')
  const joystick=e=>{
    if(stick!==e.pointerId)return
    const r=base.getBoundingClientRect()
    if(r.width<1||r.height<1)return
    const x=e.clientX-r.left-r.width/2,z=r.top+r.height/2-e.clientY
    const d=Math.max(r.width*.36,Math.hypot(x,z))
    sx=x/d;sz=z/d
    if(Math.hypot(sx,sz)<.11)sx=sz=0
    $('nub').style.transform='translate('+sx*r.width*.31+'px,'+(-sz*r.height*.31)+'px)'
  }
  base.onpointerdown=e=>{
    if(!canInteract()||stick!==null)return
    stick=e.pointerId;base.setPointerCapture(stick);joystick(e)
  }
  base.onpointermove=joystick
  base.onlostpointercapture=base.onpointercancel=base.onpointerup=e=>{
    if(stick===e.pointerId){stick=null;sx=sz=0;$('nub').style.transform='none'}
  }
  const press=(a,b)=>+(held.has(a)||held.has(b))
  const tick=1/60
  function advance(){
    const dir=cam.worldMove(sx+press('KeyD','ArrowRight')-press('KeyA','ArrowLeft'),sz+press('KeyW','ArrowUp')-press('KeyS','ArrowDown'))
    state=duel.step(tick,{...dir,actions:pending.splice(0)})
    pose(tick)
    effects?.step(tick,state)
    fxDirty=true
    for(const e of state.events){
      if(['loan','loanMiss','loanPaid'].includes(e.type)){
        show('loanToast',e.type==='loan'?'借入 '+displayAmount(e.amount)+'　应还 '+displayAmount(e.debt):e.type==='loanPaid'?'咒力已还清':'未借到 · 3 秒后可再试')
        loanTimer=e.type==='loan'?2.1:1.5
      }
      if(e.type==='perfect'&&e.source==='player')notice('完美反击',.72)
      if(e.type==='clash')notice('领域对抗',1)
      if(e.type==='slash'&&state.time<7)notice('宿傩斩击，横向冲刺',.7)
    }
    if(state.phase==='over')finish()
  }
  window.addEventListener('resize',()=>{
    if(innerWidth<2||innerHeight<2)return
    world.resize();coarse();cam.update(0,state,mode);dirty=true;fxDirty=true
  })
  function draw(){
    if(mode==='fight'||dirty||mode==='over')hud()
    else if(mode==='lobby')target()
    if(fxDirty){effects?.sync?.(state);fxDirty=false}
    renderer.render(scene,camera)
    dirty=false
  }
  scheduleFrame=()=>{
    if(!stopped&&!disposed&&!contextLost&&!rafId)rafId=requestAnimationFrame(frame)
  }
  function frame(now){
    rafId=0
    if(stopped||disposed||contextLost)return
    try{
      const dt=last?Math.max(0,Math.min(.25,(now-last)/1000)):0
      last=now
      if(loanTimer>0&&mode==='fight'&&(loanTimer-=dt)<=0)show('loanToast','')
      if(remaining>0&&mode==='fight'&&(remaining-=dt)<=0)show('notice','')
      if(mode==='fight'){
        if(dt>0&&quality===0){
          period+=dt;sampled++
          if(dt>.036)slow++
          if(period>=2.25){
            if(slow>sampled*.36&&sampled/period<28)world.lower()
            period=slow=sampled=0
          }
        }
        carry+=dt
        while(carry+1e-9>=tick&&mode==='fight'){carry-=tick;advance()}
        draw()
      }else if(mode==='lobby'){
        elapsed+=dt
        if(elapsed>=1/30||dirty){pose(elapsed,false,[]);elapsed=0;draw()}
      }else if(mode==='over'&&ending<1.6){
        ending+=dt
        pose(dt,false,[])
        effects?.step(dt,{...state,events:[]})
        fxDirty=true
        draw()
      }else if(dirty)draw()
      scheduleFrame()
    }catch(err){
      stop()
      hooks.onError?.(err)
    }
  }
  // Compile and upload behind the opaque loading screen. These samples never enter core.
  choose('lobby')
  if(effects){
    const cold=['blue','domain','purple'].map((type,i)=>({type,source:'player',x:0,z:-4,tx:0,tz:4,radius:[2.8,8.5,1.45][i],delay:[.35,.6,.85][i],duration:2,strong:false}))
    effects.update(0,{...state,events:cold})
    effects.update(.68,{...state,events:[]})
    renderer.render(scene,camera)
    effects.reset()
  }
  players.player.mask(true)
  await renderer.compileAsync(scene,camera)
  if(stopped||contextLost)return {stop}
  // Prime the view in both directions while the loader is still visible.
  const view=camera.quaternion.clone()
  for(let i=1;i<=(world.software?0:world.lowPower?1:3);i++){
    camera.quaternion.copy(view)
    camera.rotateY(Math.PI*i/2)
    renderer.render(scene,camera)
  }
  camera.quaternion.copy(view)
  document.body.dataset.prime='yes'
  $('status').textContent='整理对战画面…'
  scene.traverse(n=>{
    if(n.isMesh&&n.material?.map)renderer.initTexture(n.material.map)
  })
  renderer.render(scene,camera)
  players.player.mask(false)
  const context=renderer.getContext()
  context.readPixels(0,0,1,1,context.RGBA,context.UNSIGNED_BYTE,new Uint8Array(4))
  choose('lobby')
  draw()
  // Let the compositor present the scene behind the loading screen before accepting input.
  await new Promise(resolve=>{
    let passes=0
    function settle(){
      settleId=0
      if(stopped||contextLost){resolve();return}
      renderer.render(scene,camera)
      if(++passes<(world.lowPower?2:4))settleId=requestAnimationFrame(settle)
      else resolve()
    }
    settleId=requestAnimationFrame(settle)
  })
  if(stopped||contextLost)return {stop}
  delete document.body.dataset.prime
  ready=true
  $('loading').hidden=true
  world.scheduleGrove()
  function disposeAll(){
    if(disposed)return
    disposed=true
    stop()
    effects?.dispose()
    world.dispose?.()
    renderer.dispose()
  }
  window.addEventListener('pagehide',e=>{
    if(!e.persisted){
      disposeAll()
    }else{
      if(mode==='fight')pause()
      if(rafId){cancelAnimationFrame(rafId);rafId=0}
    }
  })
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&ready&&!stopped&&!disposed&&!contextLost){
      last=0;carry=0;dirty=true;fxDirty=true
      scheduleFrame()
    }
  })
  scheduleFrame()
  return {stop}
}
