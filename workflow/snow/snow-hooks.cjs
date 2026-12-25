// Read-only build hooks for the campus 385 walk, garden and quarters modules.
// The original modules stay unchanged for other editions.
function patch(s,from,to){
 const k=s.indexOf(from)
 if(k<0||s.indexOf(from,k+1)>=0)throw Error('Unexpected 385 source: '+from)
 return s.slice(0,k)+to+s.slice(k+from.length)
}
exports.walking=function(walk,modules){
 // The player can lose their footing without moving when a floor breaks.
 walk=patch(walk,'if(!ride)eye=descent.tick(',[
  'if(!ride&&!chair&&step?.ice?.gravity){',
  ' const h=step.ice.gravity(x,z,foot);',
  ' if(Number.isFinite(h)&&h<foot-.055){descent.begin(x,z,eye);descent.moved(x,z,foot,h);foot=h;invalidate()}',
  ' else if(!Number.isFinite(h))step.ice.rescue?.(x,z,foot);',
  '}',
  'if(!ride)eye=descent.tick('
 ].join('\n    '))
 // Resolve the dedicated bridge view as part of placement. A slow new
 // tab may finish its loading screen after the first walk frame has slept.
 walk=patch(walk,'pitch=rad(up);',"pitch=i===1&&new URLSearchParams(location.search).get('look')==='down'?-1.23:rad(up);")
 // A return visit should spawn beside a surviving hole, not inside it.
 walk=patch(walk,'let y=step(px,pz,base),xx=px,zz=pz;',[
   'const spawn=(u,v)=>{',
   ' const h=step(u,v,base);',
   ' if(!step.ice||!Number.isFinite(h))return h;',
   ' const original=step.raw(u,v,base);',
   ' return step.ice.wetAt(u,v,h)||Number.isFinite(original)&&h<original-.22?NaN:h;',
   '};let y=spawn(px,pz),xx=px,zz=pz;'
 ].join(''))
 walk=patch(walk,'y=step(xx,zz,base);','y=spawn(xx,zz);')
 // Smooth 360-degree camera turning: responsive drag scale, continuous edge-panning
 // when a mouse drag reaches the viewport border, wider pitch range, and safe Pointer Lock.
 walk=patch(walk,'let next=0,lookUntil=0;',[
  'let next=0,lookUntil=0,edgeX=0,edgeY=0;',
  '  const dragScale=touch=>touch?1.75:Math.max(1.45,Math.min(2.15,(Math.PI*2.15)/(Math.max(480,innerWidth)*.0031)));',
  '  function setEdge(cx,cy){',
  '    if(lock||!Number.isFinite(cx)||!Number.isFinite(cy)){edgeX=edgeY=0;return;}',
  '    const mx=Math.min(56,Math.max(28,innerWidth*.045)),my=Math.min(44,Math.max(24,innerHeight*.05));',
  '    edgeX=cx<=mx?-clamp((mx-cx)/mx,.35,1.5):cx>=innerWidth-mx?clamp((cx-(innerWidth-mx))/mx,.35,1.5):0;',
  '    edgeY=cy<=my?-clamp((my-cy)/my,.25,1.2):cy>=innerHeight-my?clamp((cy-(innerHeight-my))/my,.25,1.2):0;',
  '    if(edgeX||edgeY)invalidate();',
  '  }',
  '  function clearEdge(){edgeX=edgeY=0;}'
 ].join('\n'))
 walk=patch(walk,"$('walkKnob').style.transform='';canvas.classList.remove('looking');","$('walkKnob').style.transform='';canvas.classList.remove('looking');clearEdge();")
 walk=patch(walk,'yaw+=turn*dt*1.8;',[
  'yaw+=turn*dt*1.8;',
  '    if(!lock&&(edgeX||edgeY)){',
  '      skyDome?.takeOver?.();',
  '      lookUntil=now+2000;',
  '      yaw+=edgeX*dt*2.45;',
  '      pitch=clamp(pitch-edgeY*dt*1.55,-1.48,1.48);',
  '    }'
 ].join('\n'))
 walk=patch(walk,'if(descent.busy||moving||turn||f||side||','if(descent.busy||moving||turn||edgeX||edgeY||f||side||')
 walk=patch(walk,[
  '  function look(mx,my){',
  '    skyDome?.takeOver?.();',
  '    lookUntil=performance.now()+2000;',
  '    yaw+=mx*.0031;',
  '    pitch=clamp(pitch-my*.0031,-1.39,1.39);',
  '    invalidate();',
  '  }',
  '  canvas.addEventListener(\'pointerdown\',e=>{',
  '    if(!active||drag||lock)return;',
  '    skyDome?.takeOver?.();',
  '    if(e.button!==0&&e.button!==2)return;',
  '    e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);',
  '    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.classList.add(\'looking\');',
  '  });',
  '  canvas.addEventListener(\'pointermove\',e=>{',
  '    if(!active||lock||!drag||drag.id!==e.pointerId)return;',
  '    look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;',
  '  });',
  '  const endLook=e=>{if(drag?.id===e.pointerId){drag=null;canvas.classList.remove(\'looking\');}};'
 ].join('\n'),[
  '  function look(mx,my,scale=1){',
  '    if(!Number.isFinite(mx)||!Number.isFinite(my))return;',
  '    skyDome?.takeOver?.();',
  '    lookUntil=performance.now()+2000;',
  '    const k=.0031*scale;',
  '    yaw+=mx*k;',
  '    pitch=clamp(pitch-my*k,-1.48,1.48);',
  '    invalidate();',
  '  }',
  '  canvas.addEventListener(\'pointerdown\',e=>{',
  '    if(!active||drag||lock)return;',
  '    skyDome?.takeOver?.();',
  '    if(e.button!==0&&e.button!==2)return;',
  '    e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);',
  '    drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false,touch:e.pointerType===\'touch\'};canvas.classList.add(\'looking\');',
  '  });',
  '  canvas.addEventListener(\'pointermove\',e=>{',
  '    if(!active||lock||!drag||drag.id!==e.pointerId)return;',
  '    if(!drag.touch&&!(e.buttons&3)){endLook(e);return;}',
  '    if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>3)drag.moved=true;',
  '    look(e.clientX-drag.x,e.clientY-drag.y,dragScale(drag.touch));',
  '    if(!drag.touch&&drag.moved)setEdge(e.clientX,e.clientY);',
  '    drag.x=e.clientX;drag.y=e.clientY;',
  '  });',
  '  const endLook=e=>{if(drag?.id===e.pointerId){drag=null;clearEdge();canvas.classList.remove(\'looking\');}};'
 ].join('\n'))
 walk=patch(walk,[
  '  document.addEventListener(\'pointerlockchange\',()=>{',
  '    lock=document.pointerLockElement===canvas;',
  '    drag=null;canvas.classList.remove(\'looking\');',
  '    $(\'walkInfo\').textContent=lock?\'Esc 释放鼠标\':\'拖动瞄准\';',
  '  });',
  '  document.addEventListener(\'mousemove\',e=>{if(lock&&active)look(e.movementX,e.movementY);});'
 ].join('\n'),[
  '  document.addEventListener(\'pointerlockchange\',()=>{',
  '    lock=document.pointerLockElement===canvas;',
  '    drag=null;clearEdge();canvas.classList.remove(\'looking\');',
  '    $(\'walkInfo\').textContent=lock?\'Esc 释放鼠标 · 360° 自由转向\':\'拖动转向 · 按 V 锁鼠标 360°\';',
  '  });',
  '  document.addEventListener(\'mousemove\',e=>{if(!lock||!active)return;if(Math.abs(e.movementX)>350||Math.abs(e.movementY)>350)return;look(e.movementX,e.movementY,.88);});'
 ].join('\n'))
 walk=patch(walk,'pitch=clamp(tilt,-1.39,1.39);','pitch=clamp(tilt,-1.48,1.48);')
 if(!walk.includes('snowKey')){
  walk=patch(walk,"if(chair&&active&&e.code!=='Escape'&&e.code!=='KeyT')return;",[
   "if(chair&&active&&e.code!=='Escape'&&e.code!=='KeyT')return;",
   '    if(skyDome?.snowKey?.(e))return;'
  ].join('\n'))
 }
 const lockToggle='snowLockToggle(){if(document.pointerLockElement===canvas)document.exitPointerLock();else if(active&&!step?.ice?.wetAt?.(x,z,foot)&&canvas.requestPointerLock)try{Promise.resolve(canvas.requestPointerLock()).catch(()=>{})}catch{}},'
 if(walk.includes('snowLook:look,')){
  walk=patch(walk,'snowLook:look,','snowLook:look,snowEdge:setEdge,snowClearEdge:clearEdge,get snowLock(){return lock;},'+lockToggle)
 }else{
  walk=patch(walk,'get stop(){','get terrain(){return step;},snowLook:look,snowEdge:setEdge,snowClearEdge:clearEdge,get snowLock(){return lock;},'+lockToggle+'get stop(){')
 }
 let garden=modules['garden.js']
 garden=patch(garden,'const key=String(window.quyuanMid)',"const key=String(group.userData.fellVersion||0)+'_'+String(window.quyuanMid)")
 garden=patch(garden,'for(const row of rows){',"for(const row of rows){if(group.userData.felled?.has(row.x+'_'+row.z))continue;")
 garden=patch(garden,'mesh.setMatrixAt(batch.count,row.matrices[lod]);','mesh.setMatrixAt(batch.count,row.matrices[lod]);(mesh.userData.snowTrees??=[])[batch.count]=row;')
 // The grass and leaf cells remain cached. Repack only their visible
 // instances after a cut, so no foliage floats over a pit or hides its lip.
 garden=patch(garden,'let lastX=1e5,lastZ=1e5;','let lastX=1e5,lastZ=1e5,snowRevision=-1;')
 garden=patch(garden,'if(ix===lastX&&iz===lastZ)return;','if(ix===lastX&&iz===lastZ&&snowRevision===step.ice?.revision)return;snowRevision=step.ice?.revision;')
 garden=patch(garden,'const target=pools[k];','if(step.ice?.covered(x,z,y))continue;const target=pools[k];')
 modules['garden.js']=garden
 return walk
}
exports.terrain=function(src){
 let out=patch(src,' const fn=(x,z,y,motion)=>{',' const baseStep=(x,z,y,motion)=>{')
 out=patch(out,' fn.bed=base.bed',' const fn=(x,z,y,motion)=>{const floor=baseStep(x,z,y,motion);return fn.ice?fn.ice(x,z,y,floor,motion):floor};fn.raw=baseStep;fn.bed=base.bed')
 out=patch(out,'if(y>root-1.65&&y<root+3.4','if(!fn.ice?.felled?.(u,v)&&y>root-1.65&&y<root+3.4')
 return out
}
