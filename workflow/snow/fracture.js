import * as T from 'three'

// Subtract a union of convex prisms from the actual indexed triangles.
// Each vertex carries its coordinates in the cut's basis and the three
// barycentric weights in the original triangle. UVs and normals survive cuts
// even on triangles perpendicular to the entry face (steps, ribs and soffits).
const V=()=>new T.Vector3()
const eps=1e-6,planeEps=1e-9
function sameVert(a,b){
 const dx=a[0]-b[0],dy=a[1]-b[1],dz=a[2]-b[2]
 return dx*dx+dy*dy+dz*dz<=1e-16
}
function pushVert(list,v){
 if(!list.length||!sameVert(list[list.length-1],v))list.push(v)
}
function finishPoly(list){
 while(list.length>1&&sameVert(list[0],list[list.length-1]))list.pop()
 return list
}
function significant(poly){
 if(poly.length<3)return false
 const o=poly[0]
 let sx=0,sy=0,sz=0
 for(let i=2;i<poly.length;i++){
  const p=poly[i-1],q=poly[i]
  const x=p[0]-o[0],y=p[1]-o[1],z=p[2]-o[2],a=q[0]-o[0],b=q[1]-o[1],c=q[2]-o[2]
  sx+=y*c-z*b;sy+=z*a-x*c;sz+=x*b-y*a
 }
 return sx*sx+sy*sy+sz*sz>1e-16
}
function split(poly,k,w,d){
 if(!poly.length)return [[],[]]
 const inside=[],outside=[]
 let a=poly.at(-1),da=d*(a[k]-w),sa=da>planeEps?1:da<-planeEps?-1:0
 for(const b of poly){
  const db=d*(b[k]-w),sb=db>planeEps?1:db<-planeEps?-1:0
  if(sa*sb<0){
   const f=da/(da-db)
   const point=a.map((t,j)=>t+f*(b[j]-t));point[k]=w
   pushVert(inside,point);pushVert(outside,point)
  }
  if(sb>=0)pushVert(inside,b)
  if(sb<=0)pushVert(outside,b)
  a=b;da=db;sa=sb
 }
 return [finishPoly(inside),finishPoly(outside)]
}
function subtract(poly,box){
 // Keep an untouched triangle intact when a cut misses it. Otherwise retain
 // every piece outside the six planes, and drop only the common interior.
 for(let i=0;i<3;i++){
  const lo=box[i*2],hi=box[i*2+1]
  if(poly.every(v=>v[i]<=lo+eps)||poly.every(v=>v[i]>=hi-eps))return [poly]
 }
 const rest=[]
 let part=poly
 for(const k of [2,0,1])for(let side=0;side<2;side++){
  const [keep,drop]=split(part,k,box[k*2+side],side?-1:1)
  if(!significant(keep))return [poly]
  if(significant(drop))rest.push(drop)
  part=keep
 }
 return rest
}
export function volume(p){
 const s=p.plane
 p.basis=new T.Matrix4().makeBasis(s.u,s.v||new T.Vector3(0,1,0),s.n).setPosition(s.p)
 p.inverse=p.basis.clone().invert()
 p.boxes=p.rects.map(([a,b,c,d])=>[a-.00015,b+.00015,Math.max(c-.00015,p.cutFrom??-Infinity),d+.00015,-p.depth,p.front])
  .filter(b=>b[3]>b[2])
 p.bounds=new T.Box3()
 for(const [x,X,y,Y,z,Z] of p.boxes){
  p.bounds.union(new T.Box3(new T.Vector3(x,y,z),new T.Vector3(X,Y,Z)).applyMatrix4(p.basis))
 }
}
function cropMany(g,matrix,owner,holes){
 if(!holes.length)return null
 if(!g.boundingBox)g.computeBoundingBox()
 const invMat=matrix.clone().invert()
 const specs=[],allLocal=new T.Box3()
 for(const hole of holes){
  const local=hole.bounds.clone().applyMatrix4(invMat)
  if(!local.intersectsBox(g.boundingBox))continue
  allLocal.union(local)
  // Trim both sides of adjoining openings. Only the later crater owns
  // any shared bed so coincident triangles can't flicker through each other.
  const boxes=owner?.pit&&hole.pit&&owner.serial<hole.serial?
   hole.boxes.map(([a,b,c,d,e,f])=>[a,b,c,d,e-.003,f]):hole.boxes
  specs.push({hole,local,toLocal:hole.inverse.clone().multiply(matrix),boxes,used:false})
 }
 if(!specs.length)return null
 const idx=g.index?.array,pos=g.attributes.position,limit=idx?idx.length:pos.count
 const A=V(),B=V(),C=V(),A2=V(),B2=V(),C2=V(),lo=allLocal.min,hi=allLocal.max
 const edits=new Map()
 for(let i=0;i<limit;i+=3){
  const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2
  A.fromBufferAttribute(pos,a);B.fromBufferAttribute(pos,b);C.fromBufferAttribute(pos,c)
  const minx=Math.min(A.x,B.x,C.x),maxx=Math.max(A.x,B.x,C.x)
  const miny=Math.min(A.y,B.y,C.y),maxy=Math.max(A.y,B.y,C.y)
  const minz=Math.min(A.z,B.z,C.z),maxz=Math.max(A.z,B.z,C.z)
  if(maxx<lo.x||minx>hi.x||maxz<lo.z||minz>hi.z||maxy<lo.y||miny>hi.y)continue
  let parts=null,changed=false
  for(const sp of specs){
   const slo=sp.local.min,shi=sp.local.max
   if(maxx<slo.x||minx>shi.x||maxz<slo.z||minz>shi.z||maxy<slo.y||miny>shi.y)continue
   A2.copy(A).applyMatrix4(sp.toLocal);B2.copy(B).applyMatrix4(sp.toLocal);C2.copy(C).applyMatrix4(sp.toLocal)
   if(!parts){
    const tri=[[A2.x,A2.y,A2.z,1,0,0],[B2.x,B2.y,B2.z,0,1,0],[C2.x,C2.y,C2.z,0,0,1]]
    let next=[tri]
    for(const box of sp.boxes){
     const cut=[]
     for(const poly of next)cut.push(...subtract(poly,box))
     next=cut
     if(!next.length)break
    }
    if(next.length===1&&next[0]===tri)continue
    parts=next;changed=true;sp.used=true
   }else{
    let next=parts.map(poly=>poly.map(v=>[
     A2.x*v[3]+B2.x*v[4]+C2.x*v[5],
     A2.y*v[3]+B2.y*v[4]+C2.y*v[5],
     A2.z*v[3]+B2.z*v[4]+C2.z*v[5],
     v[3],v[4],v[5]
    ])),hit=false
    for(const box of sp.boxes){
     const cut=[]
     for(const poly of next){
      const res=subtract(poly,box)
      if(res.length!==1||res[0]!==poly)hit=true
      cut.push(...res)
     }
     next=cut
     if(!next.length)break
    }
    if(hit){parts=next;sp.used=true}
   }
   if(parts&&!parts.length)break
  }
  if(changed)edits.set(i,{a,b,c,parts})
 }
 if(!edits.size)return null
 const out=new T.BufferGeometry(),newIndex=[],extra=[],base=pos.count,ranges=new Map()
 const track=g.groups.length||g.drawRange.start||Number.isFinite(g.drawRange.count)
 if(track){
  for(const r of [...g.groups,g.drawRange]){
   ranges.set(r.start,0);ranges.set(Math.min(limit,r.start+r.count),0)
  }
 }
 for(let i=0;i<limit;i+=3){
  if(track&&ranges.has(i))ranges.set(i,newIndex.length)
  const e=edits.get(i)
  if(!e){newIndex.push(idx?idx[i]:i,idx?idx[i+1]:i+1,idx?idx[i+2]:i+2);continue}
  for(const poly of e.parts){
   if(!significant(poly))continue
   const start=base+extra.length
   for(const v of poly)extra.push([e.a,e.b,e.c,v[3],v[4],v[5]])
   const o=poly[0]
   for(let k=2;k<poly.length;k++){
    const p=poly[k-1],q=poly[k]
    const x=p[0]-o[0],y=p[1]-o[1],z=p[2]-o[2],u=q[0]-o[0],v=q[1]-o[1],w=q[2]-o[2]
    if((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2>1e-18)newIndex.push(start,start+k-1,start+k)
   }
  }
 }
 const extraCount=extra.length
 for(const [name,att] of Object.entries(g.attributes)){
  const width=att.itemSize,data=new Float32Array((base+extraCount)*width)
  if(!att.isInterleavedBufferAttribute&&!att.normalized&&att.array instanceof Float32Array)data.set(att.array)
  else for(let i=0;i<base;i++)for(let k=0;k<width;k++)data[i*width+k]=att.getComponent(i,k)
  for(let i=0;i<extraCount;i++){
   const [a,b,c,x,y,z]=extra[i]
   for(let k=0;k<width;k++)data[(base+i)*width+k]=data[a*width+k]*x+data[b*width+k]*y+data[c*width+k]*z
  }
  out.setAttribute(name,new T.BufferAttribute(data,width))
 }
 out.setIndex(newIndex)
 if(track){
  ranges.set(limit,newIndex.length)
  const interval=r=>[ranges.get(r.start),ranges.get(Math.min(r.start+r.count,limit))-ranges.get(r.start)]
  for(const r of g.groups)out.addGroup(...interval(r),r.materialIndex)
  out.setDrawRange(...interval(g.drawRange))
 }
 out.boundingBox=g.boundingBox.clone()
 out.boundingSphere=g.boundingSphere?.clone()||null
 out.userData.iceCut=edits.size
 return {geometry:out,used:specs.filter(sp=>sp.used).map(sp=>sp.hole)}
}

// Library architecture and furniture use InstancedMesh. Only the affected
// instances get a replacement. Keeping their original transform and colour
// also preserves the library's instanceMatrix-based floor texture shader.
export function cutter(root,extraRoot,modified){
 const records=new Map(),known=new WeakMap(),blank=new T.Matrix4().makeScale(0,0,0)
 const bounds=new T.Box3(),transform=new T.Matrix4(),world=new T.Matrix4()
 let version=0,serial=0
 const attached=m=>{for(;m;m=m.parent)if(m===root||m===extraRoot)return true;return false}
 const eligible=m=>m.isMesh&&!m.userData.cutPart&&m.geometry?.attributes?.position&&m.material?.visible!==false&&m.material.opacity!==0&&m.material.name!=='botanic_proxy'&&m.material.name!=='lake'
 function register(m,key,slot){
  let map=records.get(m)
  if(!map){map=new Map();records.set(m,map)}
  map.set(key,slot)
 }
 function install(m,key,state,g){
  if(key<0){m.geometry=g;return}
  if(!state.part){
   const copy=new T.InstancedMesh(g,m.material,1)
   copy.name=m.name+' · 破面';copy.userData.cutPart=true
   copy.setMatrixAt(0,state.local)
   copy.instanceMatrix.needsUpdate=true
   if(m.instanceColor){const color=new T.Color();m.getColorAt(key,color);copy.setColorAt(0,color)}
   copy.castShadow=m.castShadow;copy.receiveShadow=m.receiveShadow;copy.renderOrder=m.renderOrder
   copy.frustumCulled=false
   m.setMatrixAt(key,blank);m.instanceMatrix.needsUpdate=true
   m.add(copy);copy.updateMatrixWorld(true);state.part=copy
  }else{state.part.geometry=g;state.part.updateMatrixWorld(true)}
 }
 function restore(m,key,st,present){
  if(key<0){
   if(present){
    if(m.geometry===st.current)m.geometry=st.source
   }else{
    if(st.source&&st.source!==st.current)st.source.dispose()
   }
  }else{
   if(st.part){st.part.removeFromParent();st.part.dispose();st.part=null}
   if(present){m.setMatrixAt(key,st.local);m.instanceMatrix.needsUpdate=true}
  }
  if(st.current){st.current.dispose();st.current=null}
  st.source=null
 }
 function cutBatch(m,key,mat,holes){
  let st=records.get(m)?.get(key)
  const todo=st?holes.filter(h=>!st.cuts.includes(h)):holes
  if(!todo.length)return
  const source=st?.current||m.geometry
  if(!source?.attributes?.position||source.index?.count===0)return
  const res=cropMany(source,mat,m.userData.iceOwner,todo)
  if(!res)return
  if(!st){
   st={source,local:key<0?null:transform.clone(),cuts:[],current:null,part:null}
   register(m,key,st)
  }
  if(st.current)st.current.dispose()
  st.cuts.push(...res.used);st.current=res.geometry
  install(m,key,st,res.geometry)
  for(const h of res.used)h.edits++
  version++
 }
 function intersect(m,holes){
  const g=m.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  if(!m.isInstancedMesh){
   bounds.copy(g.boundingBox).applyMatrix4(m.matrixWorld)
   const hit=holes.filter(h=>m.userData.iceOwner!==h&&bounds.intersectsBox(h.bounds))
   if(hit.length)cutBatch(m,-1,m.matrixWorld,hit)
   return
  }
  if(!m.boundingBox)m.computeBoundingBox()
  bounds.copy(m.boundingBox).applyMatrix4(m.matrixWorld)
  const near=holes.filter(h=>m.userData.iceOwner!==h&&bounds.intersectsBox(h.bounds))
  if(!near.length)return
  const state=records.get(m)
  for(let i=0;i<m.count;i++){
   const slot=state?.get(i)
   if(slot)transform.copy(slot.local);else m.getMatrixAt(i,transform)
   world.multiplyMatrices(m.matrixWorld,transform)
   bounds.copy(g.boundingBox).applyMatrix4(world)
   const hit=near.filter(h=>bounds.intersectsBox(h.bounds))
   if(hit.length)cutBatch(m,i,world,hit)
  }
 }
 function visit(holes,fresh){
  const candidates=[]
  for(const group of [root,extraRoot]){
   group.traverseVisible(m=>{
    if(!eligible(m))return
    if(fresh||known.get(m)!==m.geometry)candidates.push(m)
   })
  }
  for(const m of candidates){
   m.updateWorldMatrix(true,false)
   intersect(m,holes)
   known.set(m,m.geometry)
  }
 }
 function add(p,previous){
  p.edits=0;p.serial=++serial;volume(p)
  // Also honour masks on a newly streamed-in mesh.
  if(previous.length)visit(previous,false)
  visit([p],true)
  if(!modified.has(p.key))modified.set(p.key,new Set())
  modified.get(p.key).add(p)
 }
 function remove(items){
  const removed=new Set(items)
  for(const p of removed){
   const group=modified.get(p.key)
   if(group){group.delete(p);if(!group.size)modified.delete(p.key)}
  }
  for(const [m,slots]of records){
   const present=attached(m)
   const owned=!!(m.userData?.iceOwner&&removed.has(m.userData.iceOwner))
   const keep=present&&!owned
   for(const [key,st]of [...slots]){
    if(keep&&!st.cuts.some(q=>removed.has(q)))continue
    const left=keep?st.cuts.filter(q=>!removed.has(q)):[]
    restore(m,key,st,present)
    slots.delete(key)
    if(left.length){
     if(key>=0){transform.copy(st.local);world.multiplyMatrices(m.matrixWorld,transform)}
     cutBatch(m,key,key<0?m.matrixWorld:world,left)
    }
    known.delete(m)
    version++
   }
   if(!slots.size)records.delete(m)
  }
 }
 function sync(holes){
  if(!holes.length&&!records.size)return
  for(const [m]of records)if(!attached(m)){remove([]);break}
  if(holes.length)visit(holes,false)
 }
 return {add,remove,sync,get version(){return version},get edited(){return records.size}}
}
