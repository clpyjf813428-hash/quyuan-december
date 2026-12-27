async function mapLimit(items,limit,fn){
  const out=new Array(items.length)
  let next=0
  const workers=Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length){
      const i=next++
      out[i]=await fn(items[i],i)
    }
  })
  await Promise.all(workers)
  return out
}
export async function makeWorld({three:T,loader:{GLTFLoader}}, config, read, canvas) {
  const touch=matchMedia('(pointer:coarse)').matches
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  const software=info&&/swiftshader|llvmpipe|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const lowPower=!!(touch||software||navigator.hardwareConcurrency<=4)
  let quality='auto', autoLevel=software?2:0, applied=-1
  const distant=[]
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.055,390)
  const loader=new GLTFLoader(),texLoader=new T.TextureLoader()
  async function load(id){
    let buf=await read(id)
    const gltf=await loader.parseAsync(buf,'')
    buf=null
    return gltf
  }
  async function texture(id,linear=false){
    const entry=config.assets?.[id]
    if(entry&&!entry.gzip){
      const t=await texLoader.loadAsync(entry.path)
      t.wrapS=T.RepeatWrapping
      if(!linear)t.colorSpace=T.SRGBColorSpace
      return t
    }
    const url=URL.createObjectURL(new Blob([await read(id)],{type:'image/jpeg'}))
    try{
      const t=await texLoader.loadAsync(url)
      t.wrapS=T.RepeatWrapping
      if(!linear)t.colorSpace=T.SRGBColorSpace
      return t
    }finally{URL.revokeObjectURL(url)}
  }
  // Load large scene GLBs sequentially to avoid simultaneous peak ArrayBuffer retention on mobile.
  const site=await load('campus')
  const [player,open,bot]=await mapLimit(['player','player-open','opponent'],2,load)
  const [panorama,normal]=await mapLimit([['sky',false],['normal',true]],2,([id,lin])=>texture(id,lin))
  const {origin:o,radius,near,finish}=config
  const arena=new T.Group()
  arena.name='日月广场 · 对战区'
  arena.position.set(o.x,o.y+.002,o.z)
  // The v1 starting direction is +Z. Face the actual C building to the north.
  arena.rotation.y=Math.PI
  scene.add(arena,site.scene)
  // The sunny preset in walk-7727ab04059a.js, in the original campus coordinates.
  scene.fog=new T.Fog(13228514,53,250)
  const angle=48*Math.PI/180,az=2.23
  const ray=new T.Vector3(Math.cos(az)*Math.cos(angle),Math.sin(angle),Math.sin(az)*Math.cos(angle))
  const sun=new T.DirectionalLight(16773333,3.21)
  sun.target.position.copy(arena.position)
  sun.position.copy(arena.position).addScaledVector(ray,60)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(lowPower?1024:2048)
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:12,far:96})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00012
  sun.shadow.normalBias=.018
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  scene.add(sun,sun.target,new T.HemisphereLight(14018303,15063238,1.56))
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{panorama:{value:panorama},haze:{value:scene.fog.color},sun:{value:ray},tint:{value:sun.color}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
    fragmentShader:`varying vec3 ray; uniform sampler2D panorama;uniform vec3 haze,sun,tint;
      void main(){
        vec3 d=normalize(ray);
        float h=clamp(dot(sun,d),1e-4,1.);
        vec2 uv=vec2((atan(d.z,d.x)-2.23)*.159154943+.845,clamp(asin(clamp(d.y,0.,1.))*.636619772,.004,.998));
        vec2 dx=dFdx(uv),dy=dFdy(uv); dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
        vec3 c=textureGrad(panorama,uv,dx,dy).rgb*vec3(1.02,1.1,1.22)*1.12;
        c+=tint*(.07*pow(h,9.)+.31*pow(h,180.)+1.22*pow(h,1700.));
        gl_FragColor=vec4(mix(haze,c,smoothstep(-.028,.112,d.y)),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled=false;sky.renderOrder=60;scene.add(sky)
  const finishKeys=Object.keys(finish)
  const finishMaps=await mapLimit(finishKeys,2,k=>texture(k))
  const maps=Object.fromEntries(finishKeys.map((k,i)=>[k,finishMaps[i]]))
  const seen=new Set(),replacedTextures=new Set(),activeTextures=new Set()
  site.scene.traverse(n=>{
    if(!n.isMesh)return
    const m=n.material
    n.receiveShadow=n.parent.name==='axis_riyue'
    if(seen.has(m))return
    seen.add(m)
    const f=finish[m.name]
    if(f){
      if(m.map&&m.map!==maps[m.name])replacedTextures.add(m.map)
      m.map=maps[m.name]
      if(m.name==='site_sand'){
        if(m.normalMap&&m.normalMap!==normal)replacedTextures.add(m.normalMap)
        m.normalMap=normal;m.normalScale.setScalar(f.normal)
      }
      for(const t of [m.map,m.normalMap].filter(Boolean)){
        t.wrapT=T.RepeatWrapping;t.flipY=false;t.repeat.fromArray(f.repeat)
        t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
        t.needsUpdate=true
      }
      m.color.fromArray(f.tint);m.roughness=f.roughness
    }
    if(/glass|window/.test(m.name)){
      m.emissive.setHex(0x244055);m.emissiveIntensity=.56
      m.roughness=.33
    }
  })
  for(const m of seen){
    if(m.map)activeTextures.add(m.map)
    if(m.normalMap)activeTextures.add(m.normalMap)
  }
  for(const t of replacedTextures){
    if(!activeTextures.has(t))t.dispose()
  }
  site.scene.updateMatrixWorld(true)
  site.scene.traverse(n=>{n.matrixAutoUpdate=false})
  // The arena and players are interactive even if the optional tree file is unavailable.
  let released=false, forestJob=null, pendingIdle=0, pendingFrame=0
  function attachCanopy(grove){
    const canopy=new T.Group()
    canopy.name='日月广场 · 树冠'
    // Reuse campus tree positions, measured heights, species and original variations.
    const groups=new Map()
    for(const item of near){
      const [,type,x,,z]=item,d=Math.hypot(x-o.x,z-o.z)
      const key=type+(d<(lowPower?31:47)?'_mid':'_lod')+(d>72?'_far':'')
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(item)
    }
    const dummy=new T.Object3D()
    for(const [id,items] of groups){
      const tree=grove.scene.getObjectByName(id.replace(/_far$/,''))
      if(!tree)throw Error('缺少树种 '+id)
      const height=new T.Box3().setFromObject(tree).max.y
      tree.traverse(n=>{
        if(!n.isMesh)return
        const instances=new T.InstancedMesh(n.geometry,n.material,items.length)
        instances.name=id
        items.forEach(([,type,x,y,z,h,scale,rot,c],i)=>{
          const k=h/height
          dummy.position.set(x,y,z);dummy.rotation.y=rot;dummy.scale.set(k*scale,k,k*scale)
          dummy.updateMatrix();instances.setMatrixAt(i,dummy.matrix)
          instances.setColorAt(i,new T.Color(.75+.45*c,.84+.23*c,.79+.38*(1-c)))
        })
        if(id.endsWith('_far'))distant.push(instances)
        canopy.add(instances)
      })
    }
    for(const batch of distant) batch.visible=applied!==2
    scene.add(canopy)
  }
  function populate(){
    if(released || forestJob)return
    document.body.dataset.grove='loading'
    forestJob=load('trees').then(grove=>{
      if(released)return
      attachCanopy(grove)
      document.body.dataset.grove='ready'
    }).catch(()=>{
      forestJob=null
      if(!released) document.body.dataset.grove='base'
    })
  }
  function scheduleGrove(){
    if(released || forestJob)return
    const network=navigator.connection
    if(quality==='smooth'||(quality!=='high'&&(network?.saveData||/^(slow-)?2g$/.test(network?.effectiveType||'')))){
      document.body.dataset.grove='on-demand'
      return
    }
    if(document.hidden){
      document.addEventListener('visibilitychange',scheduleGrove,{once:true})
      return
    }
    pendingFrame=requestAnimationFrame(()=>{
      const begin=()=>{if(document.hidden)scheduleGrove();else if(quality!=='smooth')populate()}
      if(window.requestIdleCallback)pendingIdle=window.requestIdleCallback(begin,{timeout:1600})
      else pendingFrame=requestAnimationFrame(begin)
    })
  }
  const dummy=new T.Object3D()
  function inlay(r,w,color,alpha,y){
    const ring=new T.Mesh(new T.RingGeometry(r-w,r,192),new T.MeshBasicMaterial({color,transparent:true,opacity:alpha,depthWrite:false}))
    ring.rotation.x=-Math.PI/2;ring.position.y=y;arena.add(ring)
  }
  inlay(radius,.135,0x4c6476,.52,.007)
  inlay(radius-.012,.045,0xffefbc,.98,.009)
  inlay(radius-.28,.025,0xfff8e2,.95,.01)
  const marks=new T.InstancedMesh(new T.PlaneGeometry(.065,.26),new T.MeshBasicMaterial({color:0xffefbd}),72)
  for(let i=0;i<72;i++){
    const a=Math.PI*i/36
    dummy.position.set(Math.sin(a)*(radius-.155),.011,Math.cos(a)*(radius-.155))
    dummy.rotation.set(-Math.PI/2,a,0,'YXZ');dummy.scale.set(i%6?1:3,1,1)
    dummy.updateMatrix();marks.setMatrixAt(i,dummy.matrix)
  }
  arena.add(marks);arena.updateMatrixWorld()
  function resize(){
    const w=innerWidth,h=innerHeight
    if(w<2||h<2)return
    applied=quality==='smooth'?2:quality==='high'?0:autoLevel
    const ratio=Math.min(devicePixelRatio||1,lowPower?1.55:2,Math.sqrt((lowPower?1500000:2900000)/(w*h)))
    const factor=software&&applied===2?.55:[1,.88,.73][applied]
    for(const batch of distant)batch.visible=applied!==2
    renderer.setPixelRatio(ratio*factor)
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.fov=w/h<.73?59:w/h>2?50:47
    camera.updateProjectionMatrix()
  }
  resize()
  function setQuality(q){
    quality=q
    if(quality==='high')populate()
    else if(quality==='auto'&&!forestJob)scheduleGrove()
    if(q==='auto'&&!software)autoLevel=0
    resize()
  }
  function lower(){
    if(quality!=='auto'||applied>=2)return
    autoLevel++;resize()
  }
  function restoreTextures(){
    const touched=new Set([panorama,normal,...Object.values(maps)])
    scene.traverse(n=>{
      if(!n.isMesh)return
      const mats=Array.isArray(n.material)?n.material:[n.material]
      for(const m of mats){
        if(!m)continue
        if(m.map)touched.add(m.map)
        if(m.normalMap)touched.add(m.normalMap)
      }
    })
    for(const t of touched)if(t)t.needsUpdate=true
  }
  function dispose(){
    released=true
    cancelAnimationFrame(pendingFrame)
    if(pendingIdle)window.cancelIdleCallback?.(pendingIdle)
    document.removeEventListener('visibilitychange',scheduleGrove)
    const geos=new Set(),mats=new Set(),texs=new Set([panorama,normal,...Object.values(maps)])
    scene.traverse(n=>{
      if(n.geometry)geos.add(n.geometry)
      if(n.material){
        const list=Array.isArray(n.material)?n.material:[n.material]
        for(const m of list){
          if(!m)continue
          mats.add(m)
          if(m.map)texs.add(m.map)
          if(m.normalMap)texs.add(m.normalMap)
        }
      }
    })
    for(const t of texs)t?.dispose()
    for(const m of mats)m?.dispose()
    for(const g of geos)g?.dispose()
  }
  return {renderer,scene,camera,arena,lowPower,software,resize,player,open,bot,setQuality,lower,restoreTextures,dispose,scheduleGrove}
}
