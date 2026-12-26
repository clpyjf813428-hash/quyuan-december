/**
 * Quyuan December • local-space duel effects, API v1.
 * Uses only the constructors exported by the campus r170 bridge.
 * All lifetimes are in simulation seconds. No timers, audio or scene capture.
 */
const PI = Math.PI, TAU = PI * 2;
const {sin, cos, sqrt, abs, min, max, hypot, floor, pow} = Math;
const clamp = (x, lo=0, hi=1) => min(hi, max(lo, x));
const num = (v, d=0) => Number.isFinite(v) ? v : d;
const smooth = x => (x=clamp(x), x*x*(3-2*x));
const mix = (a,b,t) => a+(b-a)*t;
const ease = x => 1-(1-clamp(x))**3;
const fract = x => x-floor(x);
const random = i => fract(sin(i*12.9898 + 78.233)*43758.5453);
const linear = c => c<=10 ? c/3294.6 : pow((c/255+.055)/1.055,2.4);
const rgb = hex => [linear(hex>>16),linear((hex>>8)&255),linear(hex&255)];
const ICE=rgb(0xe3faff), WHITE=rgb(0xfffefa), SHADE=rgb(0x628cba);
const INK=rgb(0x14102a), BLACK=rgb(0x120a14), GOLD=rgb(0xffc470), HONEY=rgb(0xfff1bf);
const aqua=[rgb(0x103278), rgb(0x0079f5), rgb(0x51deff), ICE];
const red=[rgb(0x700921), rgb(0xea1239), rgb(0xff6246), rgb(0xffe0b3)];
const violet=[rgb(0x300d58), rgb(0x8028e4), rgb(0xd383ff), rgb(0xffe3ff)];
const ember=[rgb(0x6b271d), rgb(0xe95819), GOLD, HONEY];
const night=[rgb(0x181551), rgb(0x4851cd), rgb(0x78daff), WHITE];
const specs = Object.freeze({ // fallback radius, lifetime, wind-up, priority
  attack:[2.35,.42,.15,1], dash:[.48,.34,0,1], hit:[.56,.28,0,2],
  blue:[2.8,1.05,.35,3], red:[5.2,.88,.25,3], purple:[1.45,1.7,.85,4],
  slash:[1.15,1.14,.75,4], domain:[8.5,5.6,.6,4], clash:[6,.95,0,5],
  perfect:[.7,.42,0,4], ko:[1,1.2,0,6]
});

// Indexed quads, including tapered ribbon segments and soft gradients, in a
// single upload per layer. PlaneGeometry gives us the bridge's own attribute
// class even when BufferAttribute and BufferGeometry are not public.
function makeBatch(T, root, capacity, order) {
  const g=new T.PlaneGeometry(1,1);
  const Attribute=g.attributes.position.constructor;
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const positions=new Attribute(new Float32Array(capacity*12),3);
  const colors=new Attribute(new Float32Array(capacity*16),4);
  positions.setUsage(T.DynamicDrawUsage ?? 35048);
  colors.setUsage(T.DynamicDrawUsage ?? 35048);
  const index=new Array(capacity*6);
  for(let i=0,j=0;i<capacity;i++,j+=6) {
    const v=i*4;
    index[j]=v;index[j+1]=v+1;index[j+2]=v+2;
    index[j+3]=v;index[j+4]=v+2;index[j+5]=v+3;
  }
  g.setIndex(index);g.setAttribute('position',positions);g.setAttribute('color',colors);
  const mat=new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
    toneMapped:false,fog:false
  });
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(g,mat);
  mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false;
  mesh.name=order===2?'DuelFX / snow marks':'DuelFX / ribbons';
  root.add(mesh);
  const p=positions.array, c=colors.array;
  let n=0;
  function vertex(x,y,z,t,a) {
    const k=n*3,m=n*4;
    p[k]=x;p[k+1]=y;p[k+2]=z;
    c[m]=t[0];c[m+1]=t[1];c[m+2]=t[2];c[m+3]=clamp(a);
    n++;
  }
  return {
    quad(x,y,z, u,v,w, l,m,h, i,j,k, color,a,b=a,d=a,e=a, end=color) {
      if(n>=capacity*4 || max(a,b,d,e)<.002) return;
      vertex(x,y,z,color,a);vertex(u,v,w,color,b);
      vertex(l,m,h,end,d);vertex(i,j,k,end,e);
    },
    begin(){n=0;},
    finish(){
      g.setDrawRange(0,n/4*6);mesh.visible=n>0;
      if(n) for (const attr of [positions,colors]) {
        attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);
        attr.needsUpdate=true;
      }
    },
    dispose(){g.dispose();mat.dispose();}
  };
}

// Refraction samples a local procedural sky. This deliberately requires no
// framebuffer readback, scene copy, screen quad, viewport or extra render pass.
const shaderHead=`
varying vec3 fxNorm;
varying vec3 fxDir;
uniform float fxClock, fxKind, fxFade;
float hash21(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float starLayer(vec2 u){
  vec2 id=floor(u);
  float s=hash21(id);
  vec2 p=fract(u)-.15-.7*vec2(hash21(id+22.),hash21(id+47.));
  float r=dot(p,p);
  float w=1.-smoothstep(.00008,.003+r*.16,r);
  return step(.71,s)*w*(.65+.3*sin(fxClock*1.6+s*110.));
}
`;
const shaderBody=`
float lenN=length(fxNorm);
float lenI=length(fxDir);
vec3 N=lenN>1e-5 ? fxNorm/lenN : vec3(0.,1.,0.);
vec3 I=lenI>1e-5 ? fxDir/lenI : vec3(0.,0.,1.);
float face=clamp(abs(dot(N,I)),0.,1.);
float limb=max(1e-4,1.-face);
float t=fxClock;
if(fxKind>1.5) {
  // Back wall of a finite hemisphere: bend the star layer across ripples.
  vec3 R=refract(I,-N,.72);
  vec2 uv=R.xz/(.62+max(0.,R.y));
  float y=N.y;
  float u=N.x*.8+N.z*.6;
  float warp=sin(u*5.5+sin(N.z*4.1+t*.5)+t*.6);
  float remap=y-.21-.12*warp-.07*sin(t+N.x*11.);
  uv+=.012*vec2(warp,sin(y*20.+t))+.009*t;
  float mist=exp(-24.*remap*remap);
  float edge=exp(-1800.*remap*remap);
  float star=starLayer(uv*27.);
  #ifndef FX_SMALL
    star+=starLayer(uv*49.+19.)*.53;
  #endif
  float prism=pow(limb,3.);
  vec3 dusk=mix(vec3(.010,.016,.083),vec3(.059,.034,.225),.48+.5*warp);
  vec3 veil=mix(dusk,vec3(.052,.28,.61),mist*.55+edge*.35);
  vec3 warm=mix(vec3(.26,.027,.02),vec3(1.,.34,.04),mist*.35+edge*.5);
  vec3 field=fxKind>2.5 ? warm : veil;
  vec3 light=fxKind>2.5 ? vec3(1.,.81,.31) : vec3(.54,.91,1.);
  diffuseColor.rgb=mix(field,light,clamp(star*1.7+prism*.78,0.,1.));
  float strength=fxKind>2.5 ? .11 : .3;
  diffuseColor.a=fxFade*min(.89,strength+.14*mist+.09*edge+.6*star+prism*.19)
      *smoothstep(0.,.055,y);
} else {
  // Swirling filament shell, glancing violet light and a nearly black pupil.
  float w=sin(10.*N.y+6.*N.x+sin(7.*N.z-t*3.)*2.+t*2.1);
  float b=sin(7.*N.z+N.x*8.+N.y*3.+2.*w-t*3.6);
  float fil=pow(max(1e-4,abs(b)),12.)*.55+pow(max(1e-4,abs(w)),22.)*.27;
  float ring=exp(-180.*(face-.43)*(face-.43));
  float fres=pow(limb,2.);
  vec3 base=fxKind<.5 ? vec3(.003,.037,.2) : vec3(.011,.001,.032);
  vec3 hue=fxKind<.5 ? vec3(.014,.4,1.) : vec3(.36,.016,.89);
  vec3 rim=fxKind<.5 ? vec3(.52,1.,1.) : vec3(1.,.51,1.);
  float band=fxKind<.5 ? .33+fil*.62 : (.05+fil*.84)*smoothstep(.02,.44,limb);
  diffuseColor.rgb=base+hue*(band+ring*.74+limb*.41)+rim*(fres+.3*ring);
  diffuseColor.a=fxFade*(.93+.06*face);
}
`;

function makeShells(T,root,small) {
  const orb=new T.SphereGeometry(1,small?20:36,small?14:22);
  const dome=new T.SphereGeometry(1,small?32:56,small?12:22,0,TAU,0,PI*.5);
  dome.scale(-1,1,1); // inward winding, so the near wall never hides the fight
  const limit=small?3:6;
  const slots=[];
  const orbs=Array.from({length:limit},()=>({kind:0,x:0,y:0,z:0,r:0,age:0,a:0}));
  const domes=Array.from({length:limit},()=>({kind:0,x:0,y:0,z:0,r:0,age:0,a:0}));
  let orbCount=0,domeCount=0;
  function create() {
    const uniforms={fxClock:{value:0},fxFade:{value:0},fxKind:{value:0}};
    const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,fog:false,toneMapped:false});
    material.customProgramCacheKey=()=>small?'qy-duel-small-1':'qy-duel-1';
    material.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms);
      s.vertexShader='varying vec3 fxNorm, fxDir;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        fxNorm=mat3(modelMatrix)*position;
        fxDir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
      `);
      s.fragmentShader=(small?'#define FX_SMALL\n':'')+shaderHead+s.fragmentShader
        .replace('#include <color_fragment>',shaderBody);
    };
    const mesh=new T.Mesh(orb,material);mesh.name='DuelFX / lens';
    mesh.frustumCulled=false;
    root.add(mesh);
    return {mesh,uniforms};
  }
  function commit(used,req) {
    const {mesh,uniforms}=slots[used]??(slots[used]=create());
    mesh.geometry=req.kind>=2?dome:orb;mesh.renderOrder=req.kind>=2?1:3;
    mesh.visible=true;mesh.position.set(req.x,req.y,req.z);mesh.scale.setScalar(req.r);
    uniforms.fxClock.value=req.age;uniforms.fxFade.value=req.a;uniforms.fxKind.value=req.kind;
  }
  return {
    begin(){orbCount=0;domeCount=0;},
    place(kind,x,y,z,r,age,a){
      if(a<.005 || r<.008)return;
      if(kind<2) {
        if(orbCount>=limit)return;
        const o=orbs[orbCount++];
        o.kind=kind;o.x=x;o.y=y;o.z=z;o.r=r;o.age=age;o.a=clamp(a);
      } else {
        if(domeCount>=limit)return;
        const d=domes[domeCount++];
        d.kind=kind;d.x=x;d.y=y;d.z=z;d.r=r;d.age=age;d.a=clamp(a);
      }
    },
    finish(){
      // Reserve shell slots for active blue/purple core spheres first so domain
      // and clash domes never evict them under the mobile 3-shell limit.
      let used=0;
      for(let i=0;i<orbCount && used<limit;i++)commit(used++,orbs[i]);
      for(let i=0;i<domeCount && used<limit;i++)commit(used++,domes[i]);
      for(let i=used;i<slots.length;i++)slots[i].mesh.visible=false;
    },
    dispose(){for(const s of slots)s.mesh.material.dispose();slots.length=0;orb.dispose();dome.dispose();}
  };
}

export function createDuelFX({THREE:T, scene, camera, origin={}, lowPower=false}={}) {
  if(!T?.Group || !T.MeshBasicMaterial || !T.Mesh || !T.PlaneGeometry ||
     !T.SphereGeometry || !T.Vector3 || !scene?.add || !scene?.remove)
    throw new TypeError('DuelFX requires a THREE r170 scene or group and compatible constructors.');
  const small=!!lowPower, maxEvents=small?12:24;
  const root=new T.Group();
  root.name='DuelFX';
  root.position.set(num(origin?.x),num(origin?.y),num(origin?.z));
  scene.add(root);
  const floorFX=makeBatch(T,root,small?1800:4000,2);
  const air=makeBatch(T,root,small?2600:6500,4);
  const shells=makeShells(T,root,small);
  const active=[],free=Array.from({length:maxEvents},()=>({}));
  const right=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0),eye=new T.Vector3();
  const forward=new T.Vector3(0,0,-1);
  let dead=false, serial=0;
  const swing={player:0,bot:0};
  const stepCount=small?32:56;
  const ground=.046;
  function orient(){
    if(!camera?.matrixWorld || !camera.updateWorldMatrix)return;
    camera.updateWorldMatrix(true,false);root.updateWorldMatrix(true,false);
    const cm=camera.matrixWorld;
    eye.setFromMatrixPosition(cm);
    right.setFromMatrixColumn(cm,0).add(eye);
    up.setFromMatrixColumn(cm,1).add(eye);
    root.worldToLocal(eye);root.worldToLocal(right);root.worldToLocal(up);
    right.sub(eye).normalize();up.sub(eye).normalize();
    forward.crossVectors(up,right).normalize();
  }
  // A thick 3D stroke facing the camera, tapered independently at both ends.
  function stroke(x,y,z,u,v,w,h,k,color,a,b=a,end=color,batch=air) {
    const dx=u-x,dy=v-y,dz=w-z;
    const nx=dy*forward.z-dz*forward.y,ny=dz*forward.x-dx*forward.z,nz=dx*forward.y-dy*forward.x;
    const inv=.5/max(.00001,hypot(nx,ny,nz));
    const i=nx*inv,j=ny*inv,l=nz*inv;
    batch.quad(x-i*h,y-j*h,z-l*h,x+i*h,y+j*h,z+l*h,
      u+i*k,v+j*k,w+l*k,u-i*k,v-j*k,w-l*k,color,a,a,b,b,end);
  }
  function spark(x,y,z,r,c,a,stretch=1) {
    const s=r*stretch;
    air.quad(x-right.x*r,y-right.y*r,z-right.z*r,x+up.x*s,y+up.y*s,z+up.z*s,
      x+right.x*r,y+right.y*r,z+right.z*r,x-up.x*s,y-up.y*s,z-up.z*s,c,a,a,a*.72,a*.72);
  }
  function halo(x,y,z,r,c,a,inner=0) {
    const count=small?12:22;
    for(let i=0;i<count;i++) {
      const p=i*TAU/count,q=(i+1)*TAU/count;
      const x0=r*(right.x*cos(p)+up.x*sin(p)),y0=r*(right.y*cos(p)+up.y*sin(p)),z0=r*(right.z*cos(p)+up.z*sin(p));
      const x1=r*(right.x*cos(q)+up.x*sin(q)),y1=r*(right.y*cos(q)+up.y*sin(q)),z1=r*(right.z*cos(q)+up.z*sin(q));
      air.quad(x+x0*inner,y+y0*inner,z+z0*inner,x+x1*inner,y+y1*inner,z+z1*inner,
        x+x1,y+y1,z+z1,x+x0,y+y0,z+z0,c,a,a,0,0);
    }
  }
  function ring(x,z,r,width,c,a,angle=0,span=TAU,y=ground,batch=floorFX,outer=a) {
    if(a<=.002 || r<.01)return;
    const n=max(2,Math.ceil(stepCount*abs(span)/TAU)),inR=max(0,r-width);
    for(let i=0;i<n;i++) {
      const p=angle+i*span/n,q=angle+(i+1)*span/n;
      const b=sin(p),d=cos(p),f=sin(q),g=cos(q);
      batch.quad(x+b*inR,y,z+d*inR,x+f*inR,y,z+g*inR,
        x+f*r,y,z+g*r,x+b*r,y,z+d*r,c,a,a,outer,outer);
    }
  }
  function tick(x,z,dx,dz,len,width,c,a,tip=width,y=ground+.007){
    floorFX.quad(x+dz*width*.5,y,z-dx*width*.5,x-dz*width*.5,y,z+dx*width*.5,
      x+dx*len-dz*tip*.5,y,z+dz*len+dx*tip*.5,x+dx*len+dz*tip*.5,y,z+dz*len-dx*tip*.5,c,a);
  }
  function seal(x,z,r,p,charge,a,dir=1,rot=0) {
    ring(x,z,r,r,p[1],a*.03,0,TAU,ground,floorFX,.18*a);
    ring(x,z,r,.074,p[0],.87*a);
    ring(x,z,r-.016,.027,p[3],a);
    ring(x,z,r*.94,.045,p[1],a,-rot,TAU*charge);
    for(let i=0;i<12;i++) {
      const f=rot+i*TAU/12,d=sin(f),e=cos(f),h=r*(dir>0?.82:.975);
      tick(x+d*h,z+e*h,d,e,dir*r*.15,i%3===0?.18:.09,p[0],a*.8,.002);
      tick(x+d*h,z+e*h,d,e,dir*r*.105,i%3===0?.09:.05,p[2],a,.002);
    }
  }
  function rail(e,at,start,end,width,c,a,tip=width) {
    tick(e.x+at*e.dz+start*e.dx,e.z-at*e.dx+start*e.dz,e.dx,e.dz,end-start,width,c,a,tip);
  }
  function warning(e,p,q,a) {
    const r=e.r,len=e.dist;
    rail(e,0,0,len,2*r,p[1],a*(.07+.1*q));
    for(const side of [-1,1]){
      rail(e,side*r,0,len,.105,p[0],a*.85);
      rail(e,side*r,0,len*q,.048,p[3],a);
      rail(e,side*r*.91,0,len,.026,p[1],.65*a);
      for(let i=0;i<len-.7;i+=1.65) {
        const s=i+fract(q*2)*.78;
        const x=e.x+e.dx*s+e.dz*side*r*.86,z=e.z+e.dz*s-e.dx*side*r*.86;
        tick(x,z,e.dx*.8-e.dz*side*.6,e.dz*.8+e.dx*side*.6,.35,.072,p[0],a*.85,.016);
      }
    }
    rail(e,0,0,len,.038,p[0],.62*a);
    rail(e,0,0,len*q,.025,p[2],a);
  }
  // Ballistic chips leave the ground in the direction of the impulse.
  function spray(x,z,y,dx,dz,r,t,a,count,seed,cone=PI,base=0,lift=1) {
    const yaw=Math.atan2(dx,dz);
    const n=small?Math.ceil(count*.48):count;
    for(let i=0;i<n;i++) {
      const j=seed+i*5.21,age=(t-random(j)*.19)*1.24;
      if(age<0 || age>=1)continue;
      const f=yaw+(random(j+1)*2-1)*cone,d=sin(f),b=cos(f);
      const reach=base+r*(.36+random(j+2)*.64)*age;
      const h=y*(1-age)+.08+age*(1-age)*lift*(1.1+random(j+3)*3.1);
      const s=(.016+.05*random(j+4))*(1-age*.64);
      const opacity=a*(1-smooth((age-.62)*2.64));
      const px=x+d*reach,pz=z+b*reach;
      if(i%4===0)stroke(px,h,pz,px-d*.23,h+(age-.5)*.31,pz-b*.23,s,0,ICE,opacity,0);
      else spark(px,h,pz,s,i%3===0?SHADE:WHITE,opacity,1.5);
    }
  }
  // Share edges between segments, including at oblique camera angles.
  const curve=new Float32Array(4*48);
  function point(i,x,y,z,w) {
    i*=4;curve[i]=x;curve[i+1]=y;curve[i+2]=z;curve[i+3]=w;
  }
  function ribbon(n,c,a,h=0,k=1) {
    let u,v,w,l,m,f;
    for(let j=0;j<=n*4;j+=4) {
      const prev=max(0,j-4),next=min(n*4,j+4);
      const dx=curve[next]-curve[prev],dy=curve[next+1]-curve[prev+1],dz=curve[next+2]-curve[prev+2];
      const nx=dy*forward.z-dz*forward.y,ny=dz*forward.x-dx*forward.z,nz=dx*forward.y-dy*forward.x;
      const inv=curve[j+3]*k*.5/max(.00001,hypot(nx,ny,nz));
      const x=curve[j],y=curve[j+1]+h,z=curve[j+2],ox=nx*inv,oy=ny*inv,oz=nz*inv;
      if(j)air.quad(u,v,w,l,m,f,x+ox,y+oy,z+oz,x-ox,y-oy,z-oz,c,a);
      u=x-ox;v=y-oy;w=z-oz;l=x+ox;m=y+oy;f=z+oz;
    }
  }
  function curl(x,y,z,startR,endR,phase,span,rise,tilt,width,c,a,n=18) {
    if(a<.003)return;
    if(small)n=max(5,n>>1);
    for(let i=0;i<=n;i++) {
      const t=i/n,f=phase+t*span,r=mix(startR,endR,t);
      const px=x+r*sin(f),py=y+t*rise+tilt*cos(f),pz=z+r*cos(f);
      const thick=width*sin(t*PI)*(.52+t);
      point(i,px,py,pz,thick);
    }
    ribbon(n,c,a);
  }
  function implosion(e,q,t,a) {
    const {tx:x,tz:z,r,age}=e, power=(.28+.72*q)*(1-smooth((t-.59)/.41));
    const inv=1-smooth((t-.14)*1.9);
    seal(x,z,r,aqua,q,.91*a*inv,-1,age*.42);
    const h=.72+q*.39+t*.12, ball=(.14+.38*q)*power;
    halo(x,h,z,ball*2.4,aqua[1],.51*power,.23);
    shells.place(0,x,h,z,ball,age,a*power);
    const whorl=age*5.2+smooth(t)*1.9;
    for(let i=0;i<(small?4:7);i++) {
      const f=i*TAU/(small?4:7)+whorl;
      const rr=(.6+.38*inv)*(i%2===0?1:.72);
      curl(x,.08,z,r*rr,.24,f,3.55,h-.11,.14,.09+q*.062,
        i%2===0?aqua[1]:aqua[2],power*.81,24);
      curl(x,.11,z,r*rr*.96,.3,f+.12,3.48,h-.02,.14,.036,WHITE,power,21);
    }
    curl(x,h,z,ball*1.66,ball*.91,-whorl,-5.2,0,.41,.063,ICE,power,23);
    for(let i=0;i<(small?59:144);i++) {
      const key=e.seed+3*i,l=fract(random(key)+age*(.98+random(key+1)*.62));
      const f=random(key+2)*TAU+l*(3+l*3.2)+whorl*.5;
      const dist=r*(1-l*.92)*(.65+.34*random(key+4));
      const x1=x+sin(f)*dist,z1=z+cos(f)*dist;
      const y=.09+pow(l,1.44)*(h+random(key+5)*.84)+.18*l*cos(f);
      const b=sin(l*PI)*power,s=.018+random(key+3)*.046;
      if(i%4===0)stroke(x1,y,z1,x+sin(f-.2)*dist*1.09,y-.06,z+cos(f-.2)*dist*1.09,s,0,ICE,b,0);
      else spark(x1,y,z1,s,i%7===0?aqua[0]:i%3===0?SHADE:WHITE,b,1.45);
    }
    // A narrowing wake toward the caster makes the pull direction legible.
    if(t>0 && e.dist>1) {
      const d=min(4,e.dist-.65)*ease(t*1.8);
      for(let i=-1;i<=1;i++){
        const s=i*.24;
        stroke(x+e.dz*s,.9,z-e.dx*s,x-e.dx*d+e.dz*s*.2,.42,z-e.dz*d-e.dx*s*.2,.14,0,aqua[2],a*.69,0);
      }
    }
  }
  function repulsion(e,q,t,a) {
    const {x,z,r,age}=e;
    const hit=e.age>=e.delay;
    seal(x,z,r,red,q,a*(1-smooth(t*2.2)),1,-age*.4);
    const spin=age*5;
    if(!hit) {
      for(let i=0;i<3;i++)curl(x,.18,z,1.11,.45,spin+i*2.094,3.55,1.26,.22,.095,red[1],.9);
      halo(x,1.14,z,1.3,red[1],.24*q);
    } else {
      const k=ease(t*1.28),h=.12+.47*sin(PI*k),wave=r*(.11+.89*k);
      const fade=a*(1-smooth((t-.55)/.45));
      ring(x,z,wave,.17,red[0],.88*fade);
      ring(x,z,wave-.05,.059,red[3],fade);
      ring(x,z,wave,wave*.41,red[1],.005*fade,0,TAU,ground+.018,floorFX,.38*fade);
      for(let i=0;i<(small?5:9);i++) {
        const az=spin*.27+TAU*i/(small?5:9);
        const dh=.23+random(i)*.75;
        curl(x,h,z,wave*.87,wave,az,1.06,dh,.13,.17+dh*.2,red[1],.8*fade,10);
        curl(x,h+.095,z,wave*.87,wave,az,1.06,dh,.13,.06,red[3],fade,10);
      }
      for(let i=0;i<(small?19:35);i++) {
        const d=sin(i*2.4),b=cos(i*2.4),len=wave*(.5+.46*random(i));
        const z0=h+.73*random(i+11);
        stroke(x+d*len*.6,z0*.7,z+b*len*.6,x+d*len,z0,z+b*len,.006,.083,red[1],0,.7*fade);
      }
      spray(x,z,.04,0,1,r,t,a,109,e.seed,PI,wave*.67,1.1);
    }
  }
  function snowTrail(e,p,d,t,a,isPurple) {
    const {dx,dz,x,z,dist,r}=e;
    const w=r*.84;
    for(const s of [-1,1]) {
      rail(e,s*w,0,d,.16,p[0],a*.76,.046);
      rail(e,s*w,0,d,.068,ICE,a);
      rail(e,s*w*.86,0,d,.26,p[1],a*.26,.12);
    }
    const n=small?55:125;
    for(let i=0;i<n;i++) {
      const seed=e.seed+4*i,at=dist*(i+random(seed)*.85)/n;
      if(at>d)break;
      const elapsed=t-at/dist*(isPurple?.69:.62);
      const k=elapsed*1.75;
      if(k<=0 || k>=1)continue;
      const s=i%2===0?-1:1;
      const speed=.55+random(seed+1)*1.5,offset=s*(w*.78+speed*k);
      const h=.09+4*k*(1-k)*(.33+random(seed+2)*(isPurple?1.6:.85));
      const b=a*(1-k*k),px=x+dx*at+dz*offset,pz=z+dz*at-dx*offset;
      const size=.03+random(seed+3)*.073;
      if(i%3===0)stroke(px,h,pz,px-s*dz*.19-dx*.32,h+(k-.5)*.6,pz+s*dx*.19-dz*.32,size,.003,WHITE,b,.08*b);
      else spark(px,h,pz,size,i%4===0?SHADE:ICE,b,1.78);
    }
  }
  function lineCast(e,q,t,a,isPurple) {
    const {x,z,dx,dz,r,dist,age}=e, p=isPurple?violet:ember;
    if(dist<.01)return;
    const ready=age>=e.delay;
    warning(e,p,q,a*(1-smooth(t*1.88)));
    const travel=isPurple?.69:.62;
    const d=min(dist,dist*t/travel);
    if(ready) {
      // Core resolves the whole segment after the wind-up.
      rail(e,0,0,dist,r*1.85,p[2],.35*(1-smooth(t*3.3)));
      rail(e,0,0,dist,.104,p[3],.84*(1-smooth(t*3.5)));
      snowTrail(e,p,d,t,a,isPurple);
    }
    const near=min(.92,dist*.3);
    const cx=x+dx*max(near,d),cz=z+dz*max(near,d),cy=1.19;
    if(isPurple) {
      const power=.24+smooth(q)*.76;
      const size=r*(ready?.73:.14+.49*q)*power*(1-.74*smooth((t-travel)/(1-travel)));
      const spin=age*4.4;
      if(!ready){
        const shift=(1-smooth(q))*.95;
        for(let s=-1;s<2;s+=2) {
          const color=s===1?aqua:red;
          const px=cx+s*dz*shift,pz=cz-s*dx*shift;
          halo(px,cy,pz,.52,color[1],.8*(1-q*q));
          spark(px,cy,pz,.1,color[3],1-q*q,1.7);
          curl(cx,cy-.23,cz,1.24,.28,spin+s*PI/2,2.8,.64,.31,.086,color[1],1-q*q,16);
        }
      }
      halo(cx,cy,cz,size*1.88,p[1],.63*a,.35);
      shells.place(1,cx,cy,cz,size,age,a);
      const swirls=small?3:5;
      for(let i=0;i<swirls;i++) {
        const f=i*TAU/swirls+spin,tilt=size*(i%2===0?.88:-.93);
        curl(cx,cy-size*.38,cz,size*1.5,size*1.08,f,3.45,size*.82,tilt,size*.124,p[i%3+1],.93*a,21);
        curl(cx,cy-size*.34,cz,size*1.5,size*1.08,f+.12,3.36,size*.82,tilt,size*.038,p[3],a,19);
      }
      if(ready && d>size)for(let i=0;i<(small?7:13);i++) {
        const f=i*2.4+spin,l=min(d,2.2+random(i)*6.5);
        const o=cos(f)*size*.94,b=sin(f)*size*.94,j=min(l*.43,size*.86);
        const px=cx-dx*j+dz*o,py=cy+b,pz=cz-dz*j-dx*o;
        const color=i%3===1?p[3]:i%3===2?p[1]:p[0];
        const width=i%3===1?.038:.108;
        stroke(cx+dz*o,cy+b,cz-dx*o,px,py,pz,.004,width,color,.1*a,.77*a,color,floorFX);
        stroke(px,py,pz,cx-dx*l+dz*o*.38,cy+b*.58,cz-dz*l-dx*o*.38,
          width,.002,color,.77*a,0,color,floorFX);
      }
    } else {
      const opacity=ready?a*(1-smooth((t-.58)*2.7)):.45+.55*q;
      const s=ready?r:r*(.31+.5*q);
      for(let j=0;j<3;j++) {
        const lift=.76+j*.29;
        const n=small?14:26;
        for(let i=0;i<=n;i++) {
          const k=i/n,b=(k*2-1)*s,l=-(j*.25+b*b*.72);
          const xx=cx+dx*l+dz*b,yy=lift+b*.35,zz=cz+dz*l-dx*b;
          const h=sin(PI*k)*(j===1?.31:.13);
          point(i,xx,yy,zz,h);
        }
        ribbon(n,p[1],opacity);
        ribbon(n,p[3],opacity,.024,.37);
      }
      if(ready)for(let i=0;i<7;i++) {
        const o=(random(i)*2-1)*s,h=.45+i*.18,l=min(d,.95+3*random(i+11));
        stroke(cx+dz*o,h,cz-dx*o,cx+dz*o-dx*l,h+.24,cz-dx*o-dz*l,.052,0,GOLD,opacity*.7,0,GOLD,floorFX);
      }
    }
  }

  function field(e,q,t,a) {
    const {x,z,r,age,bot}=e,p=bot?ember:night;
    const k=age>=e.delay ? 1 : smooth(q), f=(bot?-1:1)*age*.36;
    const shell=r*(.13+.87*k), alpha=a*(.22+.78*k);
    if(q<1)seal(x,z,r,p,q,(1-q*q)*.91,1);
    shells.place(bot?3:2,x,.02,z,shell,age,alpha);
    ring(x,z,shell,.19,p[0],alpha*.86);
    ring(x,z,shell-.05,.054,p[2],alpha);
    ring(x,z,shell*.92,.033,p[1],alpha);
    const n=small?24:48;
    for(let i=0;i<n;i++) {
      const u=f+i*TAU/n,s=sin(u),c=cos(u);
      tick(x+s*shell*.965,z+c*shell*.965,-s,-c,i%3?.26:.71,i%3?.065:.14,p[2],alpha,.012);
      const h=fract(random(i)+age*(bot?.41:.17)),y=.16+h*shell*.72;
      const rr=shell*sqrt(1-.54*h*h)*.99;
      const bx=x+s*rr,bz=z+c*rr;
      if(bot) {
        stroke(bx,y,bz,bx+s*.14,y-.85,bz+c*.14,.072,.012,p[2],alpha*sin(h*PI),0);
      } else {
        const sz=(.039+random(i+2)*.061)*sin(h*PI);
        spark(bx,y,bz,sz,p[3],alpha,2.1);
        if(i%3===0)halo(bx,y,bz,sz*4.8,p[2],alpha*.46);
      }
    }
    for(let i=0;i<(bot?4:2);i++) {
      const h=bot?.28+.6*i:.52+1.9*i;
      const headroom=shell-h;
      if(headroom<=.28)continue;
      const rr=sqrt(shell*shell-h*h);
      const band=alpha*smooth((headroom-.28)/.55);
      const rise=min(.58,headroom*.48), tilt=min(.44,headroom*.34);
      ring(x,z,rr,bot?.12:.06,p[1],band*.94,i*PI/2+f*(i+1),PI*1.58,h,air);
      ring(x,z,rr+.024,.038,p[3],band*.84,i*PI/2+f*(i+1),PI*1.37,h+.03,air);
      curl(x,h,z,rr,rr*.96,f*2+i*2,PI*1.61,rise,tilt,.092,p[2],band*.78,35);
    }
  }
  function contest(e,t,a) {
    const {x,z,r,age}=e;
    const power=a*(1-smooth((t-.61)/.39)),u=ease(t*2.1);
    const reach=min(6.5,r),rr=reach*(.52+.48*u);
    for (const s of [-1,1]){
      const p=s===1?ember:night,offset=s*(1.9-1.1*u),cx=x+e.dx*offset,cz=z+e.dz*offset;
      shells.place(s===1?3:2,cx,.03,cz,rr,age,power*.64);
      for(let i=0;i<3;i++) {
        ring(cx,cz,rr-i*.34,.12,p[i],power,s*(age*2.3+i*.65),s*1.71*PI);
        curl(cx,.22,cz,rr,rr*.92,i*TAU/3+s*age*3,s*3.2,2.46,.86,.22,p[1],power,26);
      }
      for(let i=0;i<(small?14:30);i++) {
        const h=random(i+5),b=random(i+13),k=random(i+46);
        const at=(b-.5)*reach*1.4,speed=ease(t*.93);
        const jump=s*(.08+speed*reach*.6*k),len=s*(.19+speed*.71);
        const px=x+e.dx*jump-e.dz*at,py=.23+(h*3.3+2)*sin(PI*t),pz=z+e.dz*jump+e.dx*at;
        stroke(px,py,pz,px-e.dx*len,py-.18,pz-e.dz*len,.086,0,p[i%3+1],power,.04);
      }
    }
    for(let i=0;i<13;i++){
      const h=sin(PI*i/13),len=h*reach*(.39+.58*random(i))*(1-t*.86);
      const at=(i-6)*.59,off=sin(i*1.63)*.29;
      const pz=z+at*e.dx+off*e.dz,xx=x-at*e.dz+off*e.dx;
      stroke(xx,.08,pz,xx+.1,len,pz+.2,.22,0,INK,power);
      stroke(xx,.11,pz,xx+.1,len,pz+.2,.093,0,i%2?HONEY:ICE,power);
    }
    spray(x,z,.2,1,0,reach,t,a,88,e.seed);
  }
  function melee(e,q,t,a) {
    const {x,z,dx,dz,strong}=e,p=e.bot?ember:aqua;
    const yaw=Math.atan2(dx,dz),side=e.side;
    const d=strong?1.72:1.34;
    const phase=yaw+side*(-1.89+.55*q+1.76*ease(t*1.58));
    const span=side*(.46+1.84*q);
    const power=(.3+.7*q)*a*(1-smooth((t-.35)*1.52));
    ring(x,z,e.r,.055,p[0],.63*power,yaw-.78,1.56);
    for(let i=0;i<3;i++){
      const h=.72+.063*i,tilt=(strong?.31:.14)*side;
      curl(x,h,z,d*.78,d,phase,span,.54,tilt,[.25,.153,.046][i],p[[0,2,3][i]],power,19);
    }
    if(t>0)spray(x+dx*.48,z+dz*.48,0,dx,dz,d,t,power,20,e.seed,1.6,0,.65);
  }
  function dash(e,t,a,state) {
    const {x,z,dx,dz,dist}=e,actor=state?.[e.bot?'bot':'player'];
    let d=dist*clamp(e.age/.2);
    if(Number.isFinite(actor?.x)&&Number.isFinite(actor?.z))
      d=clamp((actor.x-x)*dx+(actor.z-z)*dz,0,dist);
    const p=e.bot?ember:aqua;
    for(let i=0;i<9;i++) {
      const off=(i%2?-1:1)*(.15+.29*random(i+4));
      const h=.13+random(i)*1.18,start=d*clamp(t*1.42-.45)+.14*random(i);
      stroke(x+dx*start+dz*off,h,z+dz*start-dx*off,
        x+dx*d+dz*off*.67,h+.16,z+dz*d-dx*off*.67,0,.08,i%2?p[2]:WHITE,0,.76*a);
    }
    for(const s of [-1,1])rail(e,s*.24,d*t,d,.08,p[0],.61*a,.008);
    spray(x,z,.04,-dx,-dz,1.36,t,a,38,e.seed,1.27,0,.62);
  }
  function impact(e,t,a,perfect) {
    const {dx,dz,strong}=e;
    const x=e.tx-dx*.35,z=e.tz-dz*.35;
    const r=perfect?1.68:strong?1.24:1.01,p=e.bot?ember:aqua;
    const burst=1-smooth(t*1.48),h=1.1;
    halo(x,h,z,r*.64,perfect?red[1]:p[1],burst*.51);
    if(!perfect){
      spark(x,h,z,.14*burst,p[3],burst,2.42);
      spark(x,h,z,.28*burst,WHITE,burst,.23);
    }
    const n=perfect?7:strong?13:9;
    for(let i=0;i<n;i++) {
      const seed=e.seed+5*i,yaw=Math.atan2(dx,dz)+(random(seed)*2-1)*(perfect?2.81:2.08);
      const kx=sin(yaw),kz=cos(yaw),ky=.86*random(seed+1)-.34;
      const d=r*(.47+random(seed+2)*.67)*ease(t*2.94+.19);
      if(perfect) {
        const alpha=1-smooth(e.age/.24);
        let u=x,v=h,w=z;
        for(let j=1;j<=4;j++) {
          const b=d*j*.25,offset=(random(seed+j)*2-1)*.22;
          const bx=x+kx*b+kz*offset,by=h+ky*b+offset,bz=z+kz*b-kx*offset;
          stroke(u,v,w,bx,by,bz,.16-j*.023,.13-j*.027,BLACK,alpha);
          stroke(u,v,w,bx,by,bz,.069-j*.012,.058-j*.013,red[1],alpha);
          if(j===2) {
            stroke(bx,by,bz,bx+kx*.37,by+.46,bz+kz*.37,.088,.004,BLACK,alpha);
            stroke(bx,by,bz,bx+kx*.37,by+.46,bz+kz*.37,.029,.002,red[2],alpha);
          }
          u=bx;v=by;w=bz;
        }
      } else {
        const b=d*t*.93;
        stroke(x+kx*b,h+ky*b,z+kz*b,x+kx*d,h+ky*d,z+kz*d,.122,0,p[0],burst);
        stroke(x+kx*b,h+ky*b,z+kz*b,x+kx*d,h+ky*d,z+kz*d,.058,0,p[3],burst);
      }
    }
    // Arrowhead pointing along the impulse, kept below the character.
    const ux=e.pull?-dx:dx,uz=e.pull?-dz:dz;
    tick(e.tx+ux*.37,e.tz+uz*.37,ux,uz,r*.92,.47,perfect?BLACK:p[0],.82*a,.01);
    tick(e.tx+ux*.39,e.tz+uz*.39,ux,uz,r*.77,.25,perfect?red[1]:p[3],.93*a,.01);
    spray(x,z,.76,ux,uz,r*1.36,t,a,perfect?79:32,e.seed,1.39,.1,.86);
  }
  function knockout(e,t,a){
    const {tx:x,tz:z,r}=e,p=e.bot?ember:night;
    const reach=r*ease(t*1.87);
    ring(x,z,reach,.076,p[0],.81*a);
    ring(x,z,reach*.94,.04,HONEY,.93*a);
    for(let i=0;i<5;i++){
      const f=i*TAU/5-t;
      ring(x,z,reach*.81,.13,p[2],a,f,.95);
      curl(x,1.38*(1-t),z,reach*.74,reach,f,1.36,-.45,.14,.075,p[2],a);
    }
    for(let i=0;i<(small?21:48);i++){
      const h=fract(random(i+6)+t*.73),f=i*2.4+t;
      spark(x+sin(f)*reach*h,.13+h*2.45,z+cos(f)*reach*h,.055,i%2?ICE:GOLD,a*sin(h*PI),2.54);
    }
    spray(x,z,.16,0,1,r,t,a,52,e.seed);
  }

  function ingest(raw,state) {
    if(!raw || typeof raw.type!=='string' || !Object.hasOwn(specs,raw.type))return;
    const type=raw.type,[radius,life,wind,priority]=specs[type],bot=raw.source==='bot';
    const caster=state?.[bot?'bot':'player'];
    const x=num(raw.x,num(caster?.x,NaN)),z=num(raw.z,num(caster?.z,NaN));
    if(!Number.isFinite(x)||!Number.isFinite(z)||max(abs(x),abs(z))>10000)return;
    const yaw=num(caster?.yaw,bot?PI:0);
    const tx=clamp(num(raw.tx,x),x-100,x+100),tz=clamp(num(raw.tz,z),z-100,z+100);
    const dist=hypot(tx-x,tz-z);
    const duration=clamp(num(raw.duration,life),.04,12);
    const delay=clamp(num(raw.delay,wind),0,duration-.01);
    let e=free.pop();
    if(!e) {
      let index=0;
      for(let i=1;i<active.length;i++)if(active[i].priority<=active[index].priority)index=i;
      if(active[index].priority>priority)return;
      e=active.splice(index,1)[0];
    }
    Object.assign(e,{type,x,z,tx,tz,bot,dist,priority,duration,delay,
      r:clamp(num(raw.radius,radius),.04,32),dx:dist>.0001?(tx-x)/dist:sin(yaw),
      dz:dist>.0001?(tz-z)/dist:cos(yaw),strong:!!raw.strong,
      age:0,seed:(++serial%65536)*19,side:1,cancel:0,pull:false});
    if(type==='attack') {
      // Sync left/right swing parity with motion.mjs (first attack per actor is Left -> -1).
      const hand=raw.hand==='L'||raw.hand==='R'?raw.hand:(++swing[bot?'bot':'player']%2?'L':'R');
      e.side=hand==='L'?-1:1;
    }
    if(type==='hit')e.pull=active.some(b=>b.type==='blue' && b.bot===bot &&
      abs(b.x-x)+abs(b.z-z)<.001 && abs(b.age-b.delay)<.10);
    if(type==='clash') {
      const cold=active.find(v=>v.type==='domain'&&!v.bot)??state?.player;
      const warm=active.find(v=>v.type==='domain'&&v.bot)??state?.bot;
      const vx=num(warm?.x)-num(cold?.x),vz=num(warm?.z)-num(cold?.z),d=hypot(vx,vz);
      e.dx=d>.001?vx/d:1;e.dz=d>.001?vz/d:0;
    }
    // Preserve warnings and field boundaries first under adversarial bursts.
    let i=0;
    while(i<active.length && active[i].priority>priority)i++;
    active.splice(i,0,e);
  }
  function draw(e,state) {
    const q=e.delay>0?clamp(e.age/e.delay):1;
    const t=clamp((e.age-e.delay)/(e.duration-e.delay));
    const fade=min(.32,e.duration*.35);
    const a=smooth((e.duration-e.age)/fade)*(e.cancel?clamp((e.cancel-e.age)/.18):1);
    switch(e.type) {
      case 'blue':implosion(e,q,t,a);break;
      case 'red':repulsion(e,q,t,a);break;
      case 'purple':lineCast(e,q,t,a,true);break;
      case 'slash':lineCast(e,q,t,a,false);break;
      case 'domain':field(e,q,t,a);break;
      case 'clash':contest(e,t,a);break;
      case 'attack':melee(e,q,t,a);break;
      case 'dash':dash(e,t,a,state);break;
      case 'perfect':impact(e,t,a,true);break;
      case 'hit':impact(e,t,a,false);break;
      case 'ko':knockout(e,t,a);break;
    }
  }
  function render(state) {
    floorFX.begin();air.begin();shells.begin();
    if(active.length) {
      orient();
      for(const e of active)draw(e,state);
    }
    floorFX.finish();air.finish();shells.finish();
    root.visible=active.length>0;
  }
  root.visible=false;
  let dirty=false;
  function step(dt,state) {
    if(dead)return;
    const elapsed=max(0,num(dt));
    for(let i=active.length-1;i>=0;i--) {
      const e=active[i];e.age+=elapsed;
      if(e.age>=e.duration || (e.cancel && e.age>=e.cancel)) {
        free.push(active.splice(i,1)[0]);
        dirty=true;
      }
    }
    const list=state?.events;
    if(Array.isArray(list)) {
      let clash=false;
      for(let i=max(0,list.length-64);i<list.length;i++) {
        ingest(list[i],state);
        if(list[i]?.type==='clash')clash=true;
      }
      if(clash)for(const e of active)if(e.type==='domain'&&!e.cancel)e.cancel=e.age+.18;
      if(list.length)dirty=true;
    }
    if(active.length && elapsed>0)dirty=true;
  }
  function sync(state) {
    if(dead)return;
    if(root.visible||active.length||dirty) {
      render(state);
      dirty=false;
    }
  }
  function update(dt,state) {
    step(dt,state);
    sync(state);
  }
  function reset(){
    if(dead)return;
    while(active.length)free.push(active.pop());
    serial=0;swing.player=0;swing.bot=0;dirty=false;render(null);
  }
  function dispose(){
    if(dead)return;
    reset();dead=true;
    root.removeFromParent();
    floorFX.dispose();air.dispose();shells.dispose();
    root.clear();free.length=0;
  }
  return {update,step,sync,reset,dispose};
}
