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
 return patch(src,' const fn=(x,z,y,motion)=>{',' const baseStep=(x,z,y,motion)=>{')
    .replace(' fn.bed=base.bed',' const fn=(x,z,y,motion)=>{const floor=baseStep(x,z,y,motion);return fn.ice?fn.ice(x,z,y,floor,motion):floor};fn.raw=baseStep;fn.bed=base.bed')
    .replace('if(y>root-1.65&&y<root+3.4','if(!fn.ice?.felled?.(u,v)&&y>root-1.65&&y<root+3.4')
}
