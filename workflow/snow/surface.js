import * as T from 'three'
import {RoundedBoxGeometry} from './bricks.js'
// All masks are expressed in metres in the local tangent plane. The reference
// geometry is immutable, even if a wall is unloaded and streamed in a second time.
const vec=(...a)=>new T.Vector3(...a),cell=.397,half=cell/2,range=2400
const clamp=T.MathUtils.clamp
const hash=(x,y)=>x*16000+y

const up=vec(0,1,0)
const dummy=new T.Object3D()
const bounds=new T.Box3()
const boxFor=(q,g=q.geometry)=>{if(!g.boundingBox)g.computeBoundingBox();return bounds.copy(g.boundingBox).applyMatrix4(q.matrixWorld)}
const alive=q=>{for(;q;q=q.parent)if(!q.visible)return false;return true}
const owner=q=>{
 for(let p=q;p;p=p.parent)if(p.name?.startsWith('Court_'))return p.name
 return q.userData.assetId
}

const piece=new RoundedBoxGeometry(1,1,1,2,.087),post=new T.CylinderGeometry(1,1,1,18)
const pastel=new T.MeshStandardMaterial({roughness:.5,metalness:.04})
const enamel=new T.MeshStandardMaterial({roughness:.39,metalness:.09})
const shades=[0x70e5dc,0x5acada,0x9dedf2,0xd0f6f2,0x5ab8d7,0x8bd9ed,0xffce73]
const shade=i=>new T.Color(shades[i])
const tempColors=shades.map((_,i)=>shade(i))
const wallSide=new T.MeshStandardMaterial({color:0xffffff,roughness:.87,vertexColors:true,side:T.DoubleSide})
const contact=new T.MeshStandardMaterial({color:0x196884,roughness:.92})
const panelGeo=new T.BoxGeometry(1,1,1)
const corners=[[1,0],[0,1],[-1,0],[0,-1]]
const tick=()=>Date.now()
const project=(s,v)=>s.v ? [s.u.dot(v.clone().sub(s.p)),s.v.dot(v.clone().sub(s.p)),s.n.dot(v.clone().sub(s.p))] : [(v.x-s.p.x)*s.u.x+(v.z-s.p.z)*s.u.z,v.y-s.p.y,(v.x-s.p.x)*s.n.x+(v.z-s.p.z)*s.n.z]
const pt=(s,x,y,z=0)=>s.p.clone().addScaledVector(s.u,x).addScaledVector(s.v||up,y).addScaledVector(s.n,z)
function frame(p,n){
 const u=vec(n.z,0,-n.x)
 return {p:p.clone(),n,u,q:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(u,up,n))}
}
const column=(s,i,j)=>s.tiles.get(hash(i,j))
function contains(s,x,y,margin=0){
 let i=Math.round(x/cell),j=Math.round(y/cell)
 const t=column(s,i,j)
 return !!t&&x>=t.l-margin&&x<=t.r+margin&&y>=t.b-margin&&y<=t.t+margin
}
function indices(g){return g.index?.array}
function walkFaces(m,g,mid,radius,process){
 const idx=indices(g),att=g.attributes.position,n=idx?idx.length:att.count
 if(boxFor(m,g).distanceToPoint(mid)>radius)return
 const inverse=m.matrixWorld.clone().invert(),local=mid.clone().applyMatrix4(inverse)
 const d=radius*inverse.getMaxScaleOnAxis(),lo=local.clone().addScalar(-d),hi=local.clone().addScalar(d)
 const a=vec(),b=vec(),c=vec()
 for(let i=0;i<n;i+=3){
   let ai=idx?idx[i]:i,bi=idx?idx[i+1]:i+1,ci=idx?idx[i+2]:i+2
   a.fromBufferAttribute(att,ai);b.fromBufferAttribute(att,bi);c.fromBufferAttribute(att,ci)
   if(Math.max(a.x,b.x,c.x)<lo.x||Math.min(a.x,b.x,c.x)>hi.x||Math.max(a.z,b.z,c.z)<lo.z||Math.min(a.z,b.z,c.z)>hi.z||Math.max(a.y,b.y,c.y)<lo.y||Math.min(a.y,b.y,c.y)>hi.y)continue
   process(a.applyMatrix4(m.matrixWorld),b.applyMatrix4(m.matrixWorld),c.applyMatrix4(m.matrixWorld),i,ai,bi,ci)
 }
}
// Split a convex triangle/polygon into the inside and outside of one half-plane.
// Vertices carry world position and barycentric weights for UVs, colours and tangents.
function split(poly,axis,value,side){
 const yes=[],no=[]
 let a=poly.at(-1),da=(a[axis]-value)*side
 for(let b of poly){
  const db=(b[axis]-value)*side
  if(da<0!==db<0){
    const f=da/(da-db),edge=a.map((v,j)=>v+(b[j]-v)*f)
    edge[axis]=value
    yes.push(edge);no.push(edge)
  }
  if(db>=0)yes.push(b);else no.push(b)
  a=b;da=db
 }
 return [yes,no]
}
function crop(poly,[l,r,b,t],rejects){
 for(const [k,v,d] of [[0,l,1],[0,r,-1],[1,b,1],[1,t,-1]]){
   let [keep,drop]=split(poly,k,v,d)
   if(drop.length>=3&&rejects)rejects.push(drop)
   if(keep.length<3)return null
   poly=keep
 }
 return poly
}
function area(poly){
 let a=poly.at(-1),sum=0
 for(let b of poly){sum+=a[0]*b[1]-a[1]*b[0];a=b}
 return Math.abs(sum*.5)
}
// Only cells actually supported by coplanar facade triangles can become blocks.
// Partial cells are trimmed to the measured edge. Four-neighbour flood fill stops at windows.
function imprint(s,nodes,existing,hit){
 const [x,y]=project(s,hit),i0=Math.round(x/cell),j0=Math.round(y/cell)
 const cells=new Map()
 for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
   if(Math.abs(dx)+Math.abs(dy)>4)continue
   const i=i0+dx,j=j0+dy
   if(existing.some(q=>q.plane===s&&column(q,i,j)))continue
   const l=i*cell-half,r=l+cell,b=j*cell-half,t=b+cell
   cells.set(hash(i,j),{i,j,dx,dy,rect:[l,r,b,t],area:0,l:Infinity,r:-Infinity,b:Infinity,t:-Infinity})
 }
 const tmp=vec(),e=vec()
 for(const m of nodes){
   if(!m.isMesh||m.isInstancedMesh||!alive(m))continue
   const g=m.geometry
   walkFaces(m,g,hit,2.45,(a,b,c)=>{
     tmp.subVectors(b,a).cross(e.subVectors(c,a)).normalize()
     if(Math.abs(tmp.dot(s.n))<.997)return
     const tri=[project(s,a),project(s,b),project(s,c)]
     if(tri.some(v=>Math.abs(v[2])>.036))return
     const xx=tri.map(p=>p[0]),yy=tri.map(p=>p[1])
     const xmin=Math.min(...xx),xmax=Math.max(...xx),ymin=Math.min(...yy),ymax=Math.max(...yy)
     for(const v of cells.values()){
        if(xmin>=v.rect[1]||xmax<=v.rect[0]||ymin>=v.rect[3]||ymax<=v.rect[2])continue
        const poly=crop(tri,v.rect)
        if(!poly)continue
        const q=area(poly);if(q<1e-7)continue
        v.area+=q
        for(let [u,w]of poly){v.l=Math.min(v.l,u);v.r=Math.max(v.r,u);v.b=Math.min(v.b,w);v.t=Math.max(v.t,w)}
     }
   })
 }
 const tiles=new Map(),queue=[[i0,j0,null]]
 while(queue.length){
  const [i,j,from]=queue.shift(),key=hash(i,j),v=cells.get(key)
  if(!v||tiles.has(key))continue
  const width=v.r-v.l,height=v.t-v.b
  if(!(width>.022&&height>.022&&v.area>width*height*.966))continue
  if((v.dx||v.dy)&&Math.min(width,height)<.064)continue
  if(!v.dx&&!v.dy&&(x<v.l-.002||x>v.r+.002||y<v.b-.002||y>v.t+.002))continue
  if(from&&(Math.min(from.r,v.r)-Math.max(from.l,v.l)<-.003||Math.min(from.t,v.t)-Math.max(from.b,v.b)<-.003))continue
  v.x=(v.l+v.r)*.5;v.y=(v.b+v.t)*.5
  v.d=.171+((Math.abs(3*i+7*j+13*i*j)%6)*.022)
  v.color=(v.dx===0&&v.dy===0||v.dx===-2&&v.dy===2||v.dx===2&&v.dy===-2)?6:((i*43+j*17+i*j*7+27)&255)%6
  tiles.set(key,v)
  for(let [a,b] of corners)queue.push([i+a,j+b,v])
 }
 if(!tiles.size)return
 const rects=[]
 for(let j=j0-3;j<=j0+3;j++){
   let prev
   for(let i=i0-3;i<=i0+3;i++){
    const v=tiles.get(hash(i,j))
    if(!v)continue
    if(prev&&Math.abs(prev[1]-v.l)<.002&&Math.abs(prev[2]-v.b)<.002&&Math.abs(prev[3]-v.t)<.002)prev[1]=v.r
    else{prev=[v.l,v.r,v.b,v.t];rects.push(prev)}
   }
 }
 return {tiles,rects}
}
function setInst(m,i,v,q,s,c){
 dummy.position.copy(v);dummy.quaternion.copy(q);dummy.scale.copy(s)
 dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix)
 if(c)m.setColorAt(i,c)
}
function makeBlocks(p){
 const group=new T.Group(),s=p.plane
 const batch=(g,m,n)=>{const a=new T.InstancedMesh(g,m,n);a.receiveShadow=true;group.add(a);return a}
 const blocks=batch(piece,pastel,p.tiles.size),back=batch(panelGeo,contact,p.tiles.size),buttons=batch(post,enamel,p.tiles.size)
 const q=s.q.clone().multiply(new T.Quaternion().setFromAxisAngle(vec(1,0,0),Math.PI/2))
 let i=0,j=0
 p.list=[...p.tiles.values()]
 for(const v of p.list){
   const w=v.r-v.l,h=v.t-v.b,d=v.d
   const col=tempColors[v.color]
   const centre=pt(s,v.x,v.y,d/2-.014)
   setInst(back,i,pt(s,v.x,v.y,.017),s.q,vec(w-.001,h-.001,.06))
   setInst(blocks,i++,centre,s.q,vec(w-.011,h-.011,d+.04),col)
   if(Math.min(w,h)>.174){
     const r=Math.min(w,h)*.205
     setInst(buttons,j++,pt(s,v.x,v.y,d+.035),q,vec(r,.064,r),col.clone().lerp(new T.Color(0xffffff),.16))
   }
 }
 buttons.count=j
 group.name='SnowBricks'
 return group
}
function makeReveal(p,all){
 const s=p.plane,verts=[],colors=[]
 // Exposed returns are never coplanar with the original triangles.
 function edge(x,y,X,Y){
  const v=pt(s,x,y,-.006),w=pt(s,X,Y,-.006),t=pt(s,X,Y,-p.reveal),u=pt(s,x,y,-p.reveal)
  const pale=new T.Color(0xdbcabe),shade=new T.Color(0x51484b)
  for(const [pos,c] of [[v,pale],[w,pale],[t,shade],[v,pale],[t,shade],[u,shade]]){
   verts.push(pos.x,pos.y,pos.z);colors.push(c.r,c.g,c.b)
  }
 }
 const filled=(i,j)=>all.some(o=>o.broken&&o.plane===s&&column(o,i,j))
 for(const v of p.tiles.values()){
   const {l,r,t,b,i,j}=v
   if(!filled(i-1,j))edge(l,b,l,t)
   if(!filled(i+1,j))edge(r,t,r,b)
   if(!filled(i,j-1))edge(r,b,l,b)
   if(!filled(i,j+1))edge(l,t,r,t)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.computeVertexNormals()
 const mesh=new T.Mesh(g,wallSide);mesh.receiveShadow=true;mesh.name='SnowReturns';return mesh
}
function discard(g){if(!g)return;g.removeFromParent();g.traverse(m=>{if(m.isInstancedMesh)m.dispose();else if(m.isMesh)m.geometry.dispose()})}

// Rebuild just the triangles intersecting each broken footprint. Keep original
// indices for every untouched face. Repeated cuts start from the same reference.
function carve(mesh,g,holes){
 const faces=new Map(),index=indices(g),normal=vec(),e=vec()
 for(const p of holes){
  const s=p.plane
  walkFaces(mesh,g,p.hit,2.56,(a,b,c,start,i,j,k)=>{
    const n=normal.subVectors(b,a).cross(e.subVectors(c,a)).normalize()
    if(Math.abs(n.y)>.94||Math.abs(n.dot(s.n))<.9984)return
    const va=project(s,a),vb=project(s,b),vc=project(s,c)
    if(Math.max(va[2],vb[2],vc[2])< -p.depth||Math.min(va[2],vb[2],vc[2])>.041)return
    if(n.dot(s.n)>.4&&Math.max(va[2],vb[2],vc[2])<-.06)return
    let item=faces.get(start)
    const source=item?.polys||[[[a.x,a.y,a.z,1,0,0],[b.x,b.y,b.z,0,1,0],[c.x,c.y,c.z,0,0,1]]]
    const result=[]
    let changed=false
    for(const world of source){
      const local=world.map(v=>[...project(s,{x:v[0],y:v[1],z:v[2]}),...v])
      const [atFace,front]=split(local,2,.041,-1)
      if(atFace.length<3){result.push(world);continue}
      const [band,back]=split(atFace,2,-p.depth,1)
      if(band.length<3){result.push(world);continue}
      let polys=[band]
      for(const rect of p.rects){
        const remains=[]
        for(const poly of polys){
          if(poly.every(v=>v[0]<=rect[0])||poly.every(v=>v[0]>=rect[1])||poly.every(v=>v[1]<=rect[2])||poly.every(v=>v[1]>=rect[3])){remains.push(poly);continue}
          const other=[]
          const cut=crop(poly,rect,other)
          if(!cut||area(cut)<1e-9){remains.push(poly);continue}
          changed=true
          remains.push(...other.filter(o=>area(o)>1e-10))
        }
        polys=remains
      }
      for(const poly of [...polys,front,back])if(poly.length>=3&&area(poly)>1e-10)result.push(poly.map(v=>v.slice(3)))
    }
    if(changed)faces.set(start,{indices:[i,j,k],polys:result})
  })
 }
 if(!faces.size)return null
 const out=new T.BufferGeometry(),original=g.attributes.position.count,extra=[]
 const next=[],length=index?index.length:original
 for(let i=0;i<length;i+=3){
   const face=faces.get(i)
   if(!face){next.push(index?index[i]:i,index?index[i+1]:i+1,index?index[i+2]:i+2);continue}
   for(let poly of face.polys){
     const head=original+extra.length
     for(let v of poly)extra.push([face.indices,v[3],v[4],v[5]])
     for(let t=2;t<poly.length;t++)next.push(head,head+t-1,head+t)
   }
 }
 for(let [name,att]of Object.entries(g.attributes)){
   const n=att.itemSize,data=new Float32Array((original+extra.length)*n)
   for(let i=0;i<original;i++)for(let k=0;k<n;k++)data[i*n+k]=att.getComponent(i,k)
   for(let z=0;z<extra.length;z++){
     const [[a,b,c],r,s,t]=extra[z]
     for(let k=0;k<n;k++)data[(original+z)*n+k]=r*data[a*n+k]+s*data[b*n+k]+t*data[c*n+k]
   }
   out.setAttribute(name,new T.BufferAttribute(data,n))
 }
 out.setIndex(next)
 out.boundingBox=g.boundingBox?.clone()??null
 out.boundingSphere=g.boundingSphere?.clone()??null
 out.userData.iceCut=faces.size
 return out
}
function normalAt(hit){
 const n=hit.face.normal.clone()
 const m=hit.object.matrixWorld
 if(hit.object.isInstancedMesh){const x=new T.Matrix4();hit.object.getMatrixAt(hit.instanceId,x);n.applyNormalMatrix(new T.Matrix3().getNormalMatrix(x))}
 return n.applyNormalMatrix(new T.Matrix3().getNormalMatrix(m))
}
function estimateBacking(nodes,s,hit){
 const ray=new T.Raycaster(pt(s,...project(s,hit).slice(0,2),.074),s.n.clone().negate(),.001,1.71)
 const hits=[]
 for(let m of nodes)if(alive(m)&&!m.isInstancedMesh&&boxFor(m).distanceToPoint(hit)<1.8&&ray.ray.intersectsBox(bounds)){
   // Query both sides of solid sheets only during the CPU intersection.
   const side=m.material.side
   try{m.material.side=T.DoubleSide;ray.intersectObject(m,false,hits)}finally{m.material.side=side}
 }
 let depth=.046,back=Infinity
 for(const h of hits.sort((a,b)=>a.distance-b.distance)){
  const d=h.distance-.074
  if(d<.045)continue
  let other=normalAt(h).dot(s.n)
  if(other<-.985&&d<.39&&depth===.046){depth=d+.009;continue}
  if(Math.abs(d-depth)<.024)continue
  back=d;break
 }
 return {depth,back}
}
export function winterWalls({modelRoot,assets,scene,walk,renderer,invalidate,notice}){
 const spots=[],seen=new Map(),modified=new Map()
 const skipBase=['c','lib','e','s','hotel','no1']
 let id=0,alarm,updating=false,revision=0,hotRay=null
 const getRoot=k=>k.startsWith('Court_')?modelRoot.getObjectByName(k):assets.get(k)
 const nodesFor=(key,root)=>{
   if(!root)return []
   if(root.nodes)return root.nodes.filter(m=>m.isMesh&&!m.isInstancedMesh&&alive(m))
   const arr=[]
   root.traverseVisible(m=>{if(m.isMesh&&!m.isInstancedMesh&&!Array.isArray(m.material))arr.push(m)})
   return arr
 }
 const visible=(key,root)=>!!root&&(root.nodes?root.nodes.some(alive):alive(root)&&root.parent)
 function revert(key){
  const old=modified.get(key)
  if(!old)return
  for(const [m,src]of old){m.geometry.dispose();m.geometry=src}
  modified.delete(key)
 }
 function rebuild(key,root,added=null){
  if(key==='@surface')return
  revision++
  const append=added&&seen.get(key)===root&&visible(key,root)
  if(!append)revert(key)
  const owned=spots.filter(t=>t.key===key)
  const holes=owned.filter(t=>t.broken)
  if(visible(key,root)&&holes.length){
    const edits=modified.get(key)||new Map()
    const cuts=append?[added]:holes
    root.updateWorldMatrix?.(true,true)
    for(const m of nodesFor(key,root)){
      const clipped=carve(m,m.geometry,cuts)
      if(clipped){
       if(!edits.has(m))edits.set(m,m.geometry)
       else if(edits.get(m)!==m.geometry)m.geometry.dispose()
       m.geometry=clipped
      }
    }
    modified.set(key,edits)
  }
  for(const p of owned){
    if(p.broken&&(!append||p===added||(p.plane===added.plane&&p.hit.distanceToSquared(added.hit)<25))){
     discard(p.view);p.view=makeReveal(p,holes);scene.add(p.view)
    }
    p.view.visible=!!visible(key,root)
  }
  if(owned.length)seen.set(key,visible(key,root)?root:null);else seen.delete(key)
  renderer.shadowMap.needsUpdate=true
  invalidate()
 }
 function sync(){
  for(const [k,old]of seen){
    const root=getRoot(k),now=visible(k,root)?root:null
    if(now!==old)rebuild(k,now)
  }
 }
 function next(){
  clearTimeout(alarm)
  if(spots.length)alarm=setTimeout(()=>expire(false),Math.max(2,Math.min(...spots.map(a=>a.until))-tick()+1))
 }
 function clearBody(removed){
  if(!walk.active||!removed.length||walk.studySit)return
  let [x,z,y,yaw,pitch]=walk.view
  if(!removed.some(p=>Math.hypot(p.hit.x-x,p.hit.z-z)<3.5&&Math.abs(p.hit.y-y)<3.5))return
  if(Number.isFinite(walk.floor(x,z,y)))return
  // Prefer the entry side. Never push the walker through the other half of a wall.
  const dest=(u,v,h)=>{
    const a=walk.floor(u,v,h)
    if(!Number.isFinite(a)||Math.abs(a-h)>.425)return false
    walk.studyGoto([u,v,a,yaw,pitch],false);return true
  }
  for(const p of removed){
    const s=p.plane,[u,v]=project(s,vec(x,y,z))
    if(Math.abs(u-p.i*cell)>2.2||Math.abs(v-p.j*cell)>3)continue
    for(let d=.46;d<2.7;d+=.1)for(const shift of [0,.21,-.21,.5,-.5]){
     const a=pt(s,u+shift,v,d)
     if(dest(a.x,a.z,y))return
    }
  }
  for(let d=.25;d<4;d+=.15)for(let j=0;j<24;j++)if(dest(x+Math.cos(j*.262)*d,z+Math.sin(j*.262)*d,y))return
  walk.start(walk.stop)
 }
 function expire(all){
  if(updating)return
  updating=true
  try{
   const now=tick(),removed=[]
   for(let i=spots.length-1;i>=0;i--){
    let p=spots[i]
    if(!all&&p.until>now)continue
    removed.push(p)
    discard(p.view)
    spots.splice(i,1)
   }
   if(removed.length){
     for(const key of new Set(removed.map(a=>a.key)))rebuild(key,getRoot(key))
     clearBody(removed.filter(p=>!p.overlay))
     notice(all?'已复原全部积木':removed.length+' 处已复原')
     invalidate()
   }
   next()
  }finally{updating=false}
 }
 // Cache only the fixed scenery under a stationary crosshair. Moving, turning,
 // hidden targets, carving or an expiring wall invalidate the ray. Brick hits
 // are always recomputed, even when several balls share one trajectory.
 function pick(camera,ndc,rapid=false){
  if(spots.some(p=>p.until<=tick()))expire(false)
  camera.updateMatrixWorld()
  const r=new T.Raycaster();r.setFromCamera(ndc,camera);r.far=range
  const fixed=staticHit(r,rapid),when=revision
  const aim=liveHit(r,fixed)
  if(!rapid)return aim
  return {...aim,atImpact:()=>{
   const changed=when!==revision||(fixed.object&&!alive(fixed.object))
   return liveHit(r,changed?staticHit(r,true):fixed)
  }}
 }
 function staticHit(r,cache){
  if(!cache)return worldHit(r)
  const now=performance.now()
  if(hotRay&&hotRay.rev===revision&&now-hotRay.time<285&&
     hotRay.ray.equals(r.ray)&&(!hotRay.base.object||alive(hotRay.base.object)))return hotRay.base
  const base=worldHit(r)
  hotRay={ray:r.ray.clone(),rev:revision,time:now,base}
  return base
 }
 function worldHit(r){
  const sceneHits=[],candidates=[],nearPoint=vec()
  // Buildings, railings, pavement and foliage stop a shot. Ignore effects and the sky.
  modelRoot.traverseVisible(m=>{
    if(!m.isMesh||!m.material.visible||m.material.opacity<.035||m.material.name==='botanic_proxy')return
    if(!m.isInstancedMesh){
     if(boxFor(m).distanceToPoint(r.ray.origin)>range||!r.ray.intersectsBox(bounds))return
    }
    const entry=m.isInstancedMesh||bounds.containsPoint(r.ray.origin)?0:(r.ray.intersectBox(bounds,nearPoint)?.distanceTo(r.ray.origin)??Infinity)
    if(entry<=range)candidates.push([m,entry])
  })
  for(const [m,d] of candidates.sort((a,b)=>a[1]-b[1])){
    if(d>r.far+.001)break
    const before=sceneHits.length
    m.raycast(r,sceneHits)
    for(let i=before;i<sceneHits.length;i++)r.far=Math.min(r.far,sceneHits[i].distance)
  }
  // Three caches aggregate bounds for moving instanced meshes. Test actual
  // current trunk/canopy instances to avoid a stale test after a teleport.
  const proxy=new T.Mesh(panelGeo,contact),matrix=new T.Matrix4(),sphere=new T.Sphere()
  for(let g of scene.children)if(g.visible&&g.name==='林木 · 季相')g.traverseVisible(m=>{
    if(!m.isInstancedMesh||!m.material?.visible||m.geometry.attributes.position.count<3)return
    if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere()
    proxy.geometry=m.geometry;proxy.material=m.material
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix);proxy.matrixWorld.multiplyMatrices(m.matrixWorld,matrix)
      sphere.copy(m.geometry.boundingSphere).applyMatrix4(proxy.matrixWorld)
      if(sphere.distanceToPoint(r.ray.origin)>r.far||!r.ray.intersectsSphere(sphere))continue
      const first=sceneHits.length
      proxy.raycast(r,sceneHits)
      for(let j=first;j<sceneHits.length;j++){sceneHits[j].object=m;sceneHits[j].instanceId=i;r.far=Math.min(r.far,sceneHits[j].distance)}
    }
  })
  r.far=range
  const hit=sceneHits.sort((a,b)=>a.distance-b.distance)[0]
  if(!hit)return {point:r.ray.at(46,vec()),blocked:true,miss:true}
  const key=owner(hit.object),f=key?.startsWith('Court_'),type=assets.get(key)?.group
  const n=hit.face?normalAt(hit):r.ray.direction.clone().negate()
  if(!(n.lengthSq()>.5))n.copy(r.ray.direction).negate()
  if(n.dot(r.ray.direction)>0)n.negate()
  const info={key,point:hit.point,material:hit.object.material.name,normal:n,distance:hit.distance,object:hit.object}
  // Geometry editing is limited to compatible walls. Every other physical
  // surface still receives two-shot, tangent-aligned, non-destructive blocks.
  if(!key||!f&&(!['Landmarks','Teaching','Housing','Residence','Sports'].includes(type)||skipBase.includes(key))||hit.object.isInstancedMesh||Array.isArray(hit.object.material)||Math.abs(n.y)>.07||Math.abs(n.dot(r.ray.direction))<.105)return {...info,overlay:true}
  return {...info,normal:vec(n.x,0,n.z).normalize(),actual:n}
 }
 function liveHit(r,base){
  let distance=base.distance??range,best=null
  for(const p of spots){
    if(!p.view.visible||p.broken||r.ray.distanceSqToPoint(p.hit)>6.25)continue
    // Surface ownership also applies in the small bevel/gap between adjacent bricks.
    const s=p.plane,angle=s.n.dot(r.ray.direction)
    if(Math.abs(angle)>.00001){
     const d=s.n.dot(s.p.clone().sub(r.ray.origin))/angle
     if(d>=0&&d<=distance+.027){
       const xyz=r.ray.at(d,vec()),[x,y]=project(s,xyz)
       if(p.overlay?p.tiles.has(hash(Math.round(x/p.unit),Math.round(y/p.unit))):contains(p,x,y,.0001)){
         distance=d;best={point:xyz,spot:p,blocked:p.broken}
       }
     }
    }
    p.view.updateMatrixWorld(true)
    const block=r.intersectObject(p.view,true)[0]
    if(block&&block.distance<distance-.0001){best={point:block.point,spot:p};distance=block.distance}
  }
  return best||base
 }
 function coat(hit,now){
  const n=(hit.actual||hit.normal).clone().normalize()
  const u=vec().crossVectors(Math.abs(n.y)>.96?vec(0,0,-1):up,n).normalize()
  const v=vec().crossVectors(n,u).normalize()
  const s={p:hit.point.clone(),u,v,n,q:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(u,v,n))}
  const tiles=new Map()
  // Tight rosette for rails, boughs and furniture. The centre block is
  // always at the ray hit, even on triangles thinner than a single stud.
  const tight=hit.object?.isInstancedMesh||hit.distance<2.3
  const radius=tight?1:hit.distance>38?3:2
  const unit=tight?.176:cell
  for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
   const ring=Math.abs(i)+Math.abs(j)
   if(ring>radius)continue
   const x=i*unit,y=j*unit,h=unit*.499
   tiles.set(hash(i,j),{i,j,dx:i,dy:j,x,y,l:x-h,r:x+h,b:y-h,t:y+h,d:unit*(.26+.115*(radius-ring)),color:ring?(31+3*i+7*j+ring*2)%6:6})
  }
  for(let i=spots.length-1;i>=0;i--){
   const prev=spots[i]
   if(prev.overlay&&prev.broken&&prev.hit.distanceToSquared(s.p)<unit*unit*.36&&prev.plane.n.dot(n)>.965)
    spots.splice(i,1)
  }
  const p={overlay:true,key:'@surface',tiles,plane:s,hit:s.p.clone(),id:++id,last:now,until:now+300000,broken:false,unit}
  p.view=makeBlocks(p);scene.add(p.view);spots.push(p)
  next();invalidate();return p
 }
 function apply(hit){
  if(hit.blocked)return null
  const now=tick()
  if(hit.spot){
   const p=hit.spot
   if(!spots.includes(p)||p.broken)return null
   p.broken=true;p.until=now+300000;p.last=now
   if(p.overlay){
    discard(p.view);p.view=new T.Group();p.view.visible=false
    invalidate()
   }else rebuild(p.key,getRoot(p.key),p)
   next()
   return p
  }
  if(hit.overlay)return coat(hit,now)
  const root=getRoot(hit.key)
  if(!visible(hit.key,root))return coat(hit,now)
  const key=hit.key
  let s=spots.find(a=>a.key===key&&Math.abs(a.plane.n.dot(hit.normal))>.9996&&Math.abs(project(a.plane,hit.point)[2])<.031)?.plane
  if(!s)s=frame(hit.point,hit.normal)
  const nodes=nodesFor(key,root)
  const parts=imprint(s,nodes,spots,hit.point)
  if(!parts)return coat(hit,now)
  const [x,y]=project(s,hit.point),{depth,back}=estimateBacking(nodes,s,hit.point)
  const reach=clamp(back-.235,0,.91),reveal=clamp(Math.min(reach+.18,back-.01),.03,1.09)
  const p={...parts,key,plane:s,hit:hit.point.clone(),depth,reach,reveal,i:Math.round(x/cell),j:Math.round(y/cell),id:++id,last:now,until:now+300000,broken:false}
  p.view=makeBlocks(p)
  scene.add(p.view)
  spots.push(p)
  seen.set(key,root)
  clearBody([p])
  next();invalidate();return p
 }
 function step(x,z,y,floor){
   if(!spots.length)return floor
   let gap=false
   for(const p of spots){
     if(p.overlay||!p.view.visible||Math.abs(p.hit.x-x)>2.4||Math.abs(p.hit.z-z)>2.4||y>p.hit.y+1.5||y+1.7<p.hit.y-1.5)continue
     const s=p.plane,u=(x-s.p.x)*s.u.x+(z-s.p.z)*s.u.z,d=(x-s.p.x)*s.n.x+(z-s.p.z)*s.n.z,v=y-s.p.y
     if(!p.broken){
       if(d<-.09||d>.48)continue
       for(const q of p.tiles.values())if(d<q.d+.145&&u>=q.l-.137&&u<=q.r+.137&&q.b<v+1.69&&q.t>v+.3)return NaN
     }else if(!Number.isFinite(floor)&&d>=-p.reach&&d<.265&&p.reach>.09){
       // Test the whole torso and both shoulders, including shared openings.
       let clear=true
       for(const a of [u-.155,u,u+.155]){
        for(let b=.347;b<1.78;b+=.109){
         if(!spots.some(q=>q.broken&&q.plane===s&&d>=-q.reach&&contains(q,a,v+b,.001))){clear=false;break}
        }
        if(!clear)break
       }
       if(clear)gap=true
     }
   }
   return gap?y:floor
 }
 const refresh=()=>{expire(false);invalidate()}
 document.addEventListener('visibilitychange',refresh)
 window.addEventListener('pageshow',refresh)
 window.addEventListener('focus',refresh)
 return {pick,apply,spots,modified,sync,step,reset:()=>expire(true),testPoint:pt}
}
