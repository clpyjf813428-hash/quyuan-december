import * as T from 'three'

// Subtract a union of convex prisms from the actual indexed triangles.
// Each vertex carries its coordinates in the cut's basis and the three
// barycentric weights in the original triangle. UVs and normals survive cuts
// even on triangles perpendicular to the entry face (steps, ribs and soffits).
const V=()=>new T.Vector3()
const eps=1e-6
function significant(poly){
 if(poly.length<3)return false
 const o=poly[0],p=poly[1]
 for(let i=2;i<poly.length;i++){
  const q=poly[i]
  const x=p[0]-o[0],y=p[1]-o[1],z=p[2]-o[2],a=q[0]-o[0],b=q[1]-o[1],c=q[2]-o[2]
  if((y*c-z*b)**2+(z*a-x*c)**2+(x*b-y*a)**2>1e-19)return true
 }
 return false
}
function split(poly,k,w,d){
 const inside=[],outside=[]
 let a=poly.at(-1),da=d*(a[k]-w)
 for(const b of poly){
  const db=d*(b[k]-w)
  if((da<0)!==(db<0)){
   const f=da/(da-db)
   if(f>1e-10&&f<1-1e-10){
    const point=a.map((t,j)=>t+f*(b[j]-t));point[k]=w
    inside.push(point);outside.push(point)
   }
  }
  if(db>=0)inside.push(b)
  if(db<=0)outside.push(b)
  a=b;da=db
 }
 return [inside,outside]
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
function crop(g,matrix,p){
 const local=p.bounds.clone().applyMatrix4(matrix.clone().invert())
 if(!g.boundingBox)g.computeBoundingBox()
 if(!local.intersectsBox(g.boundingBox))return null
 const toLocal=p.inverse.clone().multiply(matrix)
 const idx=g.index?.array,pos=g.attributes.position,limit=idx?idx.length:pos.count
 const A=V(),B=V(),C=V(),lo=local.min,hi=local.max
 const edits=new Map()
 let extraCount=0
 for(let i=0;i<limit;i+=3){
  const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2
  A.fromBufferAttribute(pos,a);B.fromBufferAttribute(pos,b);C.fromBufferAttribute(pos,c)
  if(Math.max(A.x,B.x,C.x)<lo.x||Math.min(A.x,B.x,C.x)>hi.x||
    Math.max(A.z,B.z,C.z)<lo.z||Math.min(A.z,B.z,C.z)>hi.z||
    Math.max(A.y,B.y,C.y)<lo.y||Math.min(A.y,B.y,C.y)>hi.y)continue
  A.applyMatrix4(toLocal);B.applyMatrix4(toLocal);C.applyMatrix4(toLocal)
  const tri=[[A.x,A.y,A.z,1,0,0],[B.x,B.y,B.z,0,1,0],[C.x,C.y,C.z,0,0,1]]
  let parts=[tri]
  for(const box of p.boxes){
   const next=[]
   for(const poly of parts)next.push(...subtract(poly,box))
   parts=next
   if(!parts.length)break
  }
  if(parts.length===1&&parts[0]===tri)continue
  edits.set(i,{a,b,c,parts})
  for(const poly of parts)extraCount+=poly.length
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
   const start=base+extra.length
   for(const v of poly)extra.push([e.a,e.b,e.c,v[3],v[4],v[5]])
   for(let k=2;k<poly.length;k++)newIndex.push(start,start+k-1,start+k)
  }
 }
 for(const [name,att] of Object.entries(g.attributes)){
  const width=att.itemSize,data=new Float32Array((base+extraCount)*width)
  if(!att.isInterleavedBufferAttribute&&!att.normalized&&att.array instanceof Float32Array)data.set(att.array)
  else for(let i=0;i<base;i++)for(let k=0;k<width;k++)data[i*width+k]=att.getComponent(i,k)
  for(let i=0;i<extra.length;i++){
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
 return out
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
   if(m.instanceColor){const color=new T.Color();m.getColorAt(key,color);copy.setColorAt(0,color)}
   copy.castShadow=m.castShadow;copy.receiveShadow=m.receiveShadow;copy.renderOrder=m.renderOrder
   copy.frustumCulled=false
   m.setMatrixAt(key,blank);m.instanceMatrix.needsUpdate=true
   m.add(copy);state.part=copy
  }else state.part.geometry=g
 }
 function restore(m,key,st){
  if(key<0){
   if(m.geometry===st.current)m.geometry=st.source
  }else{
   st.part.removeFromParent();st.part.dispose()
   m.setMatrixAt(key,st.local);m.instanceMatrix.needsUpdate=true
  }
  st.current.dispose()
 }
 function cutPart(m,key,mat,hole){
  let st=records.get(m)?.get(key)
  if(st?.cuts.includes(hole))return
  const source=st?.current||m.geometry
  if(!source.attributes.position||source.index?.count===0)return
  // Trim both sides of adjoining openings. Only the later crater owns
  // any shared bed so coincident triangles can't flicker through each other.
  const owner=m.userData.iceOwner
  const cutter=owner?.pit&&hole.pit&&owner.serial<hole.serial?
   {...hole,boxes:hole.boxes.map(([a,b,c,d,e,f])=>[a,b,c,d,e-.003,f])}:hole
  const g=crop(source,mat,cutter)
  if(!g)return
  if(!st){
   st={source,local:key<0?null:transform.clone(),cuts:[],current:null,part:null}
   register(m,key,st)
  }
  if(st.current)st.current.dispose()
  st.cuts.push(hole);st.current=g
  install(m,key,st,g)
  hole.edits++
  version++
 }
 function intersect(m,hole){
  if(m.userData.iceOwner===hole)return
  const g=m.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  if(!m.isInstancedMesh){
   if(bounds.copy(g.boundingBox).applyMatrix4(m.matrixWorld).intersectsBox(hole.bounds))cutPart(m,-1,m.matrixWorld,hole)
   return
  }
  if(!m.boundingBox)m.computeBoundingBox()
  if(!bounds.copy(m.boundingBox).applyMatrix4(m.matrixWorld).intersectsBox(hole.bounds))return
  const state=records.get(m)
  for(let i=0;i<m.count;i++){
   const slot=state?.get(i)
   if(slot)transform.copy(slot.local);else m.getMatrixAt(i,transform)
   world.multiplyMatrices(m.matrixWorld,transform)
   if(bounds.copy(g.boundingBox).applyMatrix4(world).intersectsBox(hole.bounds))cutPart(m,i,world,hole)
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
   for(const p of holes)intersect(m,p)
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
   for(const [key,st]of [...slots]){
    if(present&&!st.cuts.some(q=>removed.has(q)))continue
    const left=present?st.cuts.filter(q=>!removed.has(q)):[]
    restore(m,key,st)
    slots.delete(key)
    if(left.length){
     if(key>=0){transform.copy(st.local);world.multiplyMatrices(m.matrixWorld,transform)}
     for(const p of left)cutPart(m,key,key<0?m.matrixWorld:world,p)
    }
    known.delete(m)
    version++
   }
   if(!slots.size)records.delete(m)
  }
 }
 function sync(holes){
  if(!holes.length)return
  for(const [m]of records)if(!attached(m)){remove([]);break}
  visit(holes,false)
 }
 return {add,remove,sync,get version(){return version},get edited(){return records.size}}
}
