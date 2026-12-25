import * as T from 'three'

// The campus uses a baked walking table. A punch through a slab has to
// override that table as well as the render mesh, including at rest.
const finite=Number.isFinite
const lining=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide})
const stone=new T.Color(0x8795a1),dust=new T.Color(0xbab19c),top=new T.Color(0xd6dfe1)
const strata=[0x94a6ac,0x646b71,0x997555,0x73543d,0x614832,0x47382f].map(c=>new T.Color(c))
const below=new T.Color(0x394450)
const direction=[[1,0],[0,1],[-1,0],[0,-1]]
function ordinate(p,x,z){
 const n=p.plane.n
 return p.hit.y-((x-p.hit.x)*n.x+(z-p.hit.z)*n.z)/n.y
}
function inSlab(p,x,z,margin=0){
 const s=p.plane
 if(Math.abs(p.hit.x-x)>2.8||Math.abs(p.hit.z-z)>2.8)return false
 const h=ordinate(p,x,z),dx=x-s.p.x,dy=h-s.p.y,dz=z-s.p.z
 const u=dx*s.u.x+dy*s.u.y+dz*s.u.z
 const v=dx*s.v.x+dy*s.v.y+dz*s.v.z
 return p.rects.some(([a,b,c,d])=>u>=a-margin&&u<=b+margin&&v>=c-margin&&v<=d+margin)
}
const bed=(p,x,z)=>ordinate(p,x,z)-p.depth/p.plane.n.y
function close(p,x,z,y){
 if(!p.slab||!p.broken||!inSlab(p,x,z))return false
 const d=(y-ordinate(p,x,z))*p.plane.n.y
 return d>=-p.depth+.08&&d<=p.front+.09
}
export function excavation(walk,spots,root){
 // Intersect the real water mesh. Falling under an overpass should never
 // turn into a swim just because the object name contains "bridge".
 const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),.04,45)
 function lakeBelow(x,y,z){
  down.ray.origin.set(x,y,z)
  let h=-Infinity
  root.traverseVisible(m=>{
   if(!m.isMesh||m.material.name!=='lake')return
   const hits=[]
   m.raycast(down,hits)
   for(const hit of hits)h=Math.max(h,hit.point.y)
  })
  return h
 }
 const raw=(x,z,y)=>walk.terrain?.raw?.(x,z,y)
 function nextLevel(x,z,start){
  // Ask the campus and library walk tables for an actual lower storey,
  // ignoring the platform beneath the entire model.
  for(let y=start-.81;y>-5.35;y-=.36){
   const h=raw(x,z,y)
   if(finite(h)&&h<=start-.78&&h>=-5.1)return h
  }
  return NaN
 }
 function prepare(p){
  const n=p.plane.n,{x,y,z}=p.hit
  p.slab=Math.abs(n.y)>.58
  p.front=.078
  p.depth=1.06
  p.skin=p.reveal||.24
  if(!p.slab){
   p.reach=Math.max(p.reach||0,.88)
   p.finish=!p.overlay&&p.tiles.size>=12
   p.skin=Math.min(.17,p.skin)
   // When aiming at a vertical wall near the ground, leave the paving
   // outside the impact silhouette untouched. It can be hit independently.
   if(Math.abs(n.y)<.08){
    for(const offset of [.34,.75]){
     const level=raw(x+n.x*offset,z+n.z*offset,walk.view[2])
     if(finite(level)&&y>level+.06&&y<level+2.25){
      p.cutFrom=level+.009-p.plane.p.y
      break
     }
    }
   }
   return
  }
  const support=raw(x,z,y)
  const atSurface=finite(support)&&Math.abs(support-y)<.32
  const lower=nextLevel(x,z,y)
  p.water=lakeBelow(x,y,z)
  if(finite(lower)&&lower>p.water-.02)p.water=-Infinity
  const isBridge=/bridge|zhihui|overpass|lake/i.test(p.key+' '+p.material)
  p.land=lower
  // Only soil receives a new bottom. A ceiling, a bridge and a suspended
  // floor open all the way through. A pit bottom is geometry and can be
  // struck again; no synthetic layers are generated below the map base.
  p.pit=n.y>.58&&!finite(p.water)&&!finite(lower)&&!isBridge&&y> -5.55&&
   (p.inSoil||atSurface||y<.5&&y> -4.9)
  p.finish=!p.lining&&(p.pit||finite(p.water)||n.y<-.58||isBridge||atSurface)
  if(p.pit){
   p.depth=Math.min(.89*n.y,Math.max(.22,(y+6.1)*n.y))
   p.skin=p.depth
  }else{
   p.depth=1.09
   p.skin=finite(p.water)?.73:isBridge?.55:.25
   if(finite(lower)&&y-lower<1.37)p.depth=Math.max(.24,(y-lower-.14)*Math.abs(n.y))
  }
 }
 function descend(x,z,y){
  let level=y
  for(let i=0;i<16;i++){
   let change=false
   for(const p of spots){
    if(!close(p,x,z,level))continue
    let h
    if(finite(p.water))return p.water-2.58
    if(p.pit)h=bed(p,x,z)
    else if(finite(p.land)){
     h=raw(x,z,p.land)
     if(!finite(h)||h>=level-.45)h=p.land
    }else h=nextLevel(x,z,level)
    if(!finite(h))return NaN
    if(h<level-.12){level=h;change=true;break}
   }
   if(!change)break
  }
  return level
 }
 function pitAt(x,z,y){
  for(const p of spots)if(p.broken&&p.pit&&inSlab(p,x,z,.012)&&Math.abs(bed(p,x,z)-y)<.23)return p
 }
 function wetAt(x,z,y){
  return spots.find(p=>p.broken&&finite(p.water)&&Math.abs(y-(p.water-2.58))<.075&&inSlab(p,x,z,.025))
 }
 // These functions never alter the walk position during a speculative
 // collision query. Only a committed step can trigger a splash or a rescue.
 function surface(x,z,y,base,motion){
  const current=motion&&pitAt(motion.fromX,motion.fromZ,y)
  if(current){
   if(inSlab(current,x,z))return descend(x,z,bed(current,x,z))
   const target=pitAt(x,z,y)
   if(target)return descend(x,z,bed(target,x,z))
   const drop=descend(x,z,y)
   if(finite(drop)&&drop<y-.12)return drop
   // A vertical shaft can have several aligned walls. Find the first
   // surviving ledge across the lip, even if every lower layer was excavated.
   let top=current
   for(let j=0;j<16;j++){
    const rim=ordinate(top,x,z)
    const upper=pitAt(x,z,rim)
    if(upper)return descend(x,z,bed(upper,x,z))
    const onto=raw(x,z,rim)
    if(finite(onto)&&Math.abs(onto-rim)<.41)return descend(x,z,onto)
    const prior=pitAt(motion.fromX,motion.fromZ,ordinate(top,motion.fromX,motion.fromZ))
    if(!prior||prior===top)break
    top=prior
   }
  }
  const next=pitAt(x,z,y)
  if(next&&(!finite(base)||Math.abs(base-y)>.25))return descend(x,z,bed(next,x,z))
  if(!finite(base))return base
  return descend(x,z,base)
 }
 function findSurface(x,z,from){
  const direct=raw(x,z,from)
  if(finite(direct)&&Math.abs(direct-from)<.46)return direct
  for(let probe=from+.35;probe<=from+6.5;probe+=.35){
   const h=raw(x,z,probe)
   if(finite(h)&&h>=from-.15&&h<=probe+.46)return h
  }
  return NaN
 }
 // Destruction above an unmodelled void has no floor to land on. Keep the
 // opening, but route the walker back to a real, undamaged nearby ledge.
 function rescue(x,z,y,restore=false){
  const [,,,yaw,pitch]=walk.view
  const dest=(u,v,level)=>{
   const h=raw(u,v,level)
   if(!finite(h)||Math.abs(h-level)>.46)return false
   const actual=walk.floor(u,v,h)
   if(!finite(actual)||Math.abs(h-actual)>.1)return false
   walk.studyGoto([u,v,h,yaw,restore?-.24:Math.max(-.68,Math.min(.4,pitch))],false)
   return true
  }
  const surfaceY=findSurface(x,z,y)
  if(restore&&finite(surfaceY)&&dest(x,z,surfaceY))return
  if(restore&&dest(x,z,y))return
  const levels=[y]
  if(finite(surfaceY))levels.push(surfaceY)
  for(const p of spots)if(p.pit&&inSlab(p,x,z,.3))levels.push(ordinate(p,x,z))
  for(const h of levels.sort((a,b)=>b-a)){
   for(let r=.32;r<5.7;r+=.215)for(let j=0;j<18;j++){
    const a=yaw+Math.PI*.111111*j
    if(dest(x-r*Math.sin(a),z+r*Math.cos(a),h))return
   }
  }
  for(const stepUp of [.9,1.8,2.7,3.6,4.5]){
   const h=y+stepUp
   for(let r=.32;r<5.7;r+=.32)for(let j=0;j<18;j++){
    const a=yaw+Math.PI*.111111*j
    if(dest(x-r*Math.sin(a),z+r*Math.cos(a),h))return
   }
  }
  walk.start(walk.stop)
 }
 function recover(removed){
  if(!walk.active||!removed.length)return
  const [x,z,y,yaw,pitch]=walk.view
  const wet=removed.find(p=>finite(p.water)&&Math.abs(p.water-y-2.58)<.08&&inSlab(p,x,z,.025))
  if(wet){rescue(x,z,ordinate(wet,x,z),true);return}
  let target=y,touched=false
  // Restoring the mouth of a shaft must not entomb someone at its bottom.
  const all=removed.concat(spots),removedSet=new Set(removed),seen=new Set()
  for(let i=0;i<16;i++){
   const p=all.find(q=>q.pit&&!seen.has(q)&&inSlab(q,x,z,.06)&&Math.abs(bed(q,x,z)-target)<.28)
   if(!p)break
   seen.add(p)
   if(removedSet.has(p))touched=true
   target=ordinate(p,x,z)
  }
  const standingRaw=raw(x,z,y)
  const stranded=!pitAt(x,z,y)&&!(finite(standingRaw)&&Math.abs(standingRaw-y)<.46)
  if(!touched&&(!stranded||!removed.some(p=>p.slab&&Math.hypot(p.hit.x-x,p.hit.z-z)<3.5&&Math.abs(p.hit.y-y)<4.5)))return
  const ground=findSurface(x,z,target)
  if(finite(ground)){
   const next=descend(x,z,ground)
   const nextRaw=finite(next)?raw(x,z,next):NaN
   const valid=finite(next)&&(!!pitAt(x,z,next)||(finite(nextRaw)&&Math.abs(nextRaw-next)<.46))
   if(valid){
    if(Math.abs(next-y)>.05)walk.studyGoto([x,z,next,yaw,pitch],false)
    return
   }
  }
  rescue(x,z,finite(ground)?ground:target,true)
 }
 function covered(x,z,y){
  return spots.some(p=>p.slab&&p.broken&&Math.abs(p.hit.y-y)<1.45&&close(p,x,z,y))
 }
 return {prepare,surface,recover,descend,pitAt,rescue,wetAt,covered}
}

export function rimMesh(p,point){
 const pos=[],colors=[]
 const put=(a,c)=>{pos.push(a.x,a.y,a.z);colors.push(c.r,c.g,c.b)}
 const shade=(c,k)=>c.clone().multiplyScalar(k)
 const face=(a,b,c,d,light,dark)=>{
  put(a,light);put(b,light);put(c,dark)
  put(a,light);put(c,dark);put(d,dark)
 }
 const s=p.plane
 const vtx=(x,y,d)=>point(s,x,y,-d)
 const seams=p.pit?[.003,.086,.177,.39,.67,1]:[.003,.16,1]
 for(const q of p.tiles.values()){
  const {l,r,b,t,i,j}=q
  const tint=.93+.12*(.5+.5*Math.sin(123.4*i-45.6*j+p.hit.x))
  const edges=[[r,b,r,t],[r,t,l,t],[l,t,l,b],[l,b,r,b]]
  for(let n=0;n<4;n++){
   const [dx,dy]=direction[n]
   if(p.tiles.has((i+dx)*16000+j+dy))continue
   const [x,y,X,Y]=edges[n]
   for(let k=1;k<seams.length;k++){
    const a=p.skin*seams[k-1],d=p.skin*seams[k]
    const c1=p.pit?strata[k-1]:k===1?top:stone
    const c2=p.pit?strata[k]:k===1?stone:below
    face(vtx(x,y,a),vtx(X,Y,a),vtx(X,Y,d),vtx(x,y,d),shade(c1,tint),shade(c2,tint))
   }
  }
  if(p.pit){
   const h=p.depth,c=shade(dust,.48*tint)
   const A=vtx(l,b,h),B=vtx(r,b,h),C=vtx(r,t,h),D=vtx(l,t,h)
   const E=vtx(q.x,q.y,h)
   const verts=[A,B,C,D]
   for(let n=0;n<4;n++){
    const col=shade(c,[1,.87,1.06,.91][n])
    put(verts[n],col);put(verts[(n+1)%4],col);put(E,shade(col,1.09))
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.computeVertexNormals()
 const m=new T.Mesh(g,lining)
 m.name=p.pit?'覆土断面':'楼板断面'
 m.receiveShadow=true;Object.defineProperty(m.userData,'iceOwner',{value:p})
 return m
}
