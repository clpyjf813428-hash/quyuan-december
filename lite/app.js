import * as T from 'three'
import {OrbitControls} from 'orb'
import {GLTFLoader} from 'loader'
import {MeshoptDecoder} from './decode.js'
const $=s=>document.querySelector(s),V=T.Vector3
const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.15,1700)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power',preserveDrawingBuffer:false})
const gl=renderer.domElement
$('#view').append(gl)
const ctrl=new OrbitControls(camera,gl)
ctrl.maxPolarAngle=Math.PI*.49;ctrl.enableDamping=false;ctrl.screenSpacePanning=true
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap
const sun=new T.DirectionalLight(0xfff0d8,3.35)
sun.castShadow=true;sun.shadow.mapSize.setScalar(1024);sun.shadow.normalBias=.058;sun.shadow.bias=-.00012
Object.assign(sun.shadow.camera,{left:-112,right:112,top:112,bottom:-112,near:.2,far:540});sun.shadow.camera.updateProjectionMatrix()
scene.add(sun,sun.target,new T.HemisphereLight(0xf7faff,0xdad0c2,1.54))
const base=new T.Mesh(new T.PlaneGeometry(800,800),new T.ShadowMaterial({color:0x303b45,opacity:.17}))
base.rotation.x=-Math.PI/2;base.receiveShadow=true;scene.add(base)
// Build a small studio environment for the glass. Reused across every switch.
const w=256,h=128,arr=new Uint8Array(w*h*4)
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 const f=j/h,at=4*(j*w+i),L=(f<.48?55+f*67:220-(f-.48)*135)+(i%55<16&&f>.5&&f<.69?42:0)
 arr.set([Math.min(255,L*.9),Math.min(255,L*.978),Math.min(255,L+9),255],at)
}
const env=new T.DataTexture(arr,w,h);env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;scene.environment=env;scene.environmentIntensity=.53
const cameraSide={central:[-.42,.30,1],library:[1,.48,-.27],s:[-.39,.61,-1],east:[.65,.42,1],arcade:[.56,.37,1]}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
let current=null, key=null,request=null,nonce=0,box,mid,edge,frame=0,loaded=''
function invalidate(){
 if(frame||document.hidden||!current)return
 frame=requestAnimationFrame(()=>{frame=0;if(!current)return;renderer.render(scene,camera)
 const m=renderer.info.memory
 gl.dataset.stats=[m.geometries,m.textures,renderer.info.render.calls,renderer.info.render.triangles].join(',')
 gl.dataset.active=loaded})
}
ctrl.addEventListener('change',invalidate)
function fit(){
 if(!current)return
 const dir=new V(...cameraSide[key]).normalize(),right=new V().crossVectors(camera.up,dir).normalize(),top=new V().crossVectors(dir,right)
 const tangent=Math.tan(T.MathUtils.degToRad(camera.fov)/2)
 let distance=0
 const portrait=innerWidth<innerHeight,margin=portrait?.43:.57,low=innerHeight<520
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
   const v=new V(x,y,z).sub(mid),dx=Math.abs(v.dot(right)),dy=Math.abs(v.dot(top))
   distance=Math.max(distance,v.dot(dir)+Math.max(dx/(camera.aspect*.89),dy/(low?.62:margin))/tangent)
 }
 distance=Math.max(distance,edge*.7)
 camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*(low?0:portrait?.052:.049),innerWidth,innerHeight)
 camera.position.copy(mid).addScaledVector(dir,distance)
 ctrl.target.copy(mid);ctrl.minDistance=4;ctrl.maxDistance=Math.min(1210,distance*2.1)
 ctrl.update();invalidate()
}
function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6,Math.sqrt(1250000/(innerHeight*innerWidth))))
 renderer.setSize(innerWidth,innerHeight,false)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();fit()
}
addEventListener('resize',resize);resize()
$('#reset').onclick=fit
function dispose(root){
 if(!root)return
 scene.remove(root)
 const geometries=new Set(),textures=new Set(),materials=new Set(),sources=new Set()
 root.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry)
  for(const m of [].concat(o.material)){materials.add(m);for(const v of Object.values(m))if(v?.isTexture){textures.add(v);if(v.image)sources.add(v.image)}}
 })
 for(const item of [...textures,...materials,...geometries])item.dispose()
 for(const im of sources)im.close?.()
 renderer.renderLists.dispose()
}
async function change(next){
 if(!Object.hasOwn(window.modelBytes,next))next='central'
 if(key===next){fit();return}
 key=next;$('#immersive').href='../winter/#'+key
 const seq=++nonce
 request?.abort();request=new AbortController()
 const c=window.places.find(p=>p.key===key),[compressed,actual]=window.modelBytes[key]
 document.title=c.title+' · 曲园十二月';$('#name').textContent=c.title;$('#sub').textContent=c.place+' · 建筑环览'
 document.querySelectorAll('#buildings button').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.key===key)))
 $('#notice').hidden=false;$('#retry').hidden=true;$('#bar').hidden=false;$('#bar div').style.width='8%'
 $('#status').textContent='载入'+c.title+' · '+(compressed/1e6).toFixed(1)+' MB'
 dispose(current);current=null;gl.dataset.active='';renderer.clear()
 const res=await fetch(key+'.bin?v=361',{signal:request.signal})
 if(!res.ok)throw Error(res.status)
 const payload=await res.blob()
 if(seq!==nonce)return
 if(payload.size!==compressed)throw Error('数据不完整')
 $('#bar div').style.width='60%'
 const bytes=await new Response(payload.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 if(bytes.byteLength!==actual)throw Error('资源长度校验失败')
 if(seq!==nonce)return
 const item=await loader.parseAsync(bytes,'')
 if(seq!==nonce){dispose(item.scene);return}
 current=item.scene;box=new T.Box3().setFromObject(current)
 const center=box.getCenter(new V())
 current.position.sub(new V(center.x,box.min.y,center.z));current.updateMatrixWorld(true)
 box=new T.Box3().setFromObject(current);mid=box.getCenter(new V());edge=box.getSize(new V()).length()
 current.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
 scene.add(current);sun.position.set(key==='central'?-80:84,142,cameraSide[key][2]>0?119:-126)
 renderer.shadowMap.needsUpdate=true
 $('#bar div').style.width='95%';loaded=key;fit()
 requestAnimationFrame(()=>{if(seq===nonce)$('#notice').hidden=true})
}
function go(k){change(k).catch(e=>{if(e.name!=='AbortError'){console.error(e);failed()}})}
for(const c of window.places){
 const b=document.createElement('button');b.type='button';b.dataset.key=c.key
 b.innerHTML='<img alt="" src="../assets/'+c.shots[0][0]+'-tn.webp">'+(c.key==='east'?'外廊楼':c.title)
 b.onclick=()=>{history.replaceState(null,'','#'+c.key);go(c.key)}
 $('#buildings').append(b)
}
gl.addEventListener('webglcontextlost',e=>{e.preventDefault();failed()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)invalidate()})
addEventListener('hashchange',()=>go(location.hash.slice(1)))
if(!matchMedia('(pointer:coarse)').matches)$('#usage').textContent='拖动旋转　·　滚轮缩放　·　右键平移'
go(location.hash.slice(1))