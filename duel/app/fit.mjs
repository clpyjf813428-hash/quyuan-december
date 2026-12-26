// Shared GLB player. The campus bridge exposes GLTFLoader but does not export AnimationMixer.
export const names=['apricot','tide','player','open']
export const slots=['Hair','Top','Bottom','Shoes']
export function paint(mesh) {
  const material=mesh.material=mesh.material.clone()
  material.toneMapped=false
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 lightAxis=normalize(vec3(-0.48,0.79,0.48));
      float shade=dot(normal,lightAxis);
      float rim=1.0-max(0.0,dot(normal,normalize(vViewPosition)));
      vec3 shadow=vec3(.52,.57,.70);
      vec3 reflectance=mix(shadow,vec3(.84,.845,.89),smoothstep(-.08,-.045,shade));
      reflectance=mix(reflectance,vec3(1.08,1.046,1.015),smoothstep(.47,.51,shade));
      outgoingLight=diffuseColor.rgb*reflectance;
      outgoingLight+=smoothstep(.92,.975,shade)*diffuseColor.rgb*.094;
      outgoingLight+=smoothstep(.74,.78,rim)*max(.0,normal.y+.12)*vec3(.143,.12,.085);
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey=()=>'fit-band-01'
  const shell=mesh.clone(false)
  shell.name=mesh.name+'_Ink'
  shell.material=material.clone()
  shell.material.side=1
  shell.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <displacementmap_vertex>',`
      transformed += normalize(objectNormal) * ${mesh.name==='Base'?'.0012':'.00215'};
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=vec3(.009,.015,.032);
      #include <opaque_fragment>
    `)
  }
  shell.material.customProgramCacheKey=()=>mesh.name==='Base'?'fit-line-12':'fit-line-21'
  shell.frustumCulled=mesh.frustumCulled=false
  shell.castShadow=shell.receiveShadow=false
  mesh.add(shell)
}
export function setup(gltf) {
  const root=gltf.scene
  const meshes=[]
  root.traverse(m=>{if(m.isSkinnedMesh) meshes.push(m)})
  meshes.forEach(paint)
  const bank=new Map()
  for(const a of gltf.animations)bank.set(a.name,{
    duration:a.duration, tracks:a.tracks.map(track=>{
      const [name,key]=track.name.split('.')
      const value=root.getObjectByName(name)[key]
      return {value,previous:value.clone(),sample:track.createInterpolant()}
    })
  })
  let last=''
  let transition=1
  function pose(clip,phase,dt=1){
    const a=bank.get(clip)
    if(last!==clip){
      for(const t of a.tracks)t.previous.copy(t.value)
      transition=last?0:1
      last=clip
    }
    transition=Math.min(1,transition+dt*6.5)
    for(const t of a.tracks){
      t.value.fromArray(t.sample.evaluate((phase%1)*a.duration))
      if(transition<1)t.value[t.value.isQuaternion?'slerp':'lerp'](t.previous,1-transition)
    }
    root.userData.action=clip
    root.userData.phase=phase%1
  }
  return {root,bank,pose}
}
export function campusFit(gltf,id){
  if(!names.includes(id)) return null
  const model=setup(gltf)
  let phase=0, clip=''
  return (dt,speed,running,seat)=>{
    const next=seat?'Seat':speed<.14?'Idle':running?'Run':'Walk'
    if(next!==clip && !(['Walk','Run'].includes(next)&&['Walk','Run'].includes(clip))) phase=0
    clip=next
    const cycles=clip==='Run'?Math.min(2.26,speed/2.1644):clip==='Walk'?Math.min(1.84,speed/1.1083):1/model.bank.get(clip).duration
    phase=(phase+dt*cycles)%1
    model.pose(clip,phase,dt)
  }
}
