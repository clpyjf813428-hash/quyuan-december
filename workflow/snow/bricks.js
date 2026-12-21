import * as T from 'three'
export class RoundedBoxGeometry extends T.BoxGeometry {
 constructor(x,y,z,segments=2,radius=.07){
   let side=2*segments+1
   super(1,1,1,side,side,side)
   const p=this.attributes.position,n=this.attributes.normal,out=new T.Vector3(),core=new T.Vector3()
   const coord=u=>Math.abs(u)===.5?u:Math.sign(u)*(.5-radius+radius*(Math.abs(u)-.5/side)/(.5-.5/side))
   for(let i=0;i<p.count;i++){
     out.fromBufferAttribute(p,i).set(coord(p.getX(i)),coord(p.getY(i)),coord(p.getZ(i)))
     core.copy(out).clampScalar(-.5+radius,.5-radius)
     out.sub(core).normalize()
     n.setXYZ(i,out.x,out.y,out.z)
     core.addScaledVector(out,radius)
     p.setXYZ(i,x*core.x,y*core.y,z*core.z)
   }
   this.clearGroups()
 }
}
