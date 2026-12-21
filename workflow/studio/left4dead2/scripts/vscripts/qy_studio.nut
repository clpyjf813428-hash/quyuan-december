// Listen-server choreography. Mark a navigable patch with F5, step away, then F6.
// The game still checks the spawn position. A point off the nav mesh can fail.
::QYAnchor <- null
::QYLastWave <- -10.0
::QYMark <- function(){
 local host=GetListenServerHost()
 if(!host || !host.IsSurvivor()) return
 local p=host.GetOrigin()
 ::QYAnchor=Vector(p.x,p.y,p.z+3)
 printl("QY mark "+p.x+" "+p.y+" "+p.z)
}
::QYWave <- function(count=24){
 local host=GetListenServerHost()
 if (!host || !host.IsSurvivor() || host.GetHealth()<=0) return
 if (::QYAnchor==null){printl("QY mark a walkable spot first (F5)");return}
 if (Time()-::QYLastWave<1.0){printl("QY wait one second");return}
 local here=host.GetOrigin(),mid=::QYAnchor
 local x=mid.x-here.x,y=mid.y-here.y,len=sqrt(x*x+y*y)
 if(len<235){printl("QY move back at least 235 units");return}
 ::QYLastWave=Time()
 x=x/len; y=y/len
 local n=0
 while(n<count && n<36){
  local lateral=(n%6-2.5)*43.0
  local depth=floor(n/6)*54.0+(n*7)%15
  local spot=Vector(mid.x+x*depth-y*lateral,mid.y+y*depth+x*lateral,mid.z)
  ZSpawn({type=0,pos=spot,ang=QAngle(0,atan2(-y,-x)*57.29578,0),victim=host})
  n++
 }
 printl("QY wave requested "+n)
}
