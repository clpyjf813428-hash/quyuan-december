::QFHost <- Entities.FindByClassname(null,"worldspawn")
::QFStart <- -1.0
::QFIndex <- 0
::QFPlayer <- null
::QFNext <- function(dt=0.001){DoEntFire("!self","RunScriptCode","::QFStep()",dt,::QFHost,::QFHost)}
::QFCmd <- function(cmd){SendToConsole(cmd)}
::QFPlace <- function(x,y,z,yaw,pitch){
 ::QFPlayer.SetOrigin(Vector(x,y,z));::QFPlayer.SnapEyeAngles(QAngle(pitch,yaw,0));
}
::QFTrace <- function(fr){
 local p=::QFPlayer;local z=0;local e=null;
 while((e=Entities.FindByClassname(e,"infected"))!=null) if(e.GetHealth()>0) z++;
 local o=p.GetOrigin();local a=p.EyeAngles();
 printl("QYTAKE "+fr+" "+Time()+" "+p.GetModelName()+" "+o.x+" "+o.y+" "+o.z+" "+a.x+" "+a.y+" commons "+z+" hp "+p.GetHealth());
}
::QFSpawn <- function(x,y,z,yaw,num,step=46,cols=6){
 local angle=yaw*0.0174532925;local dx=cos(angle);local dy=sin(angle);
 for(local n=0;n<num;n++){
  local across=((n%cols)-(cols-1)*0.5)*step;
  local depth=floor(n/cols)*54+((n*11)%17);
  local spot=Vector(x+dx*depth-dy*across,y+dy*depth+dx*across,z);
  ZSpawn({type=0,pos=spot,ang=QAngle(0,yaw+180,0),victim=::QFPlayer});
 }
}
::QFWipe <- function(){
 local e=null;local all=[];
 while((e=Entities.FindByClassname(e,"infected"))!=null) all.append(e);
 foreach(i in all) i.Kill();
}
::QFStep <- function(){
 try{
  local p=GetListenServerHost();local now=Time();
  if(!p||!p.IsSurvivor()||p.GetHealth()<=0||p.GetModelName()==""){::QFNext(0.23);return;}
  ::QFPlayer=p;
  if(::QFStart<0.0){::QFStart=now;printl("QYSTART "+now);}
  local fr=floor(0.5+(now-::QFStart)*30).tointeger();
  while(::QFIndex< ::QFCues.len() && ::QFCues[::QFIndex][0]<=fr){
   local entry=::QFCues[::QFIndex];::QFIndex++;
   printl("QYCUE "+entry[0]+" at "+fr);
   entry[1]();
  }
  if(fr%15==0)::QFTrace(fr);
  ::QFLens(fr);
  if(::QFIndex< ::QFCues.len())::QFNext();
 }catch(e){printl("QYFAIL "+e+" #"+::QFIndex);SendToConsole("endmovie");SendToConsole("quit");}
}



::QFLens <- function(fr){
if(fr>=89 && fr<359){
 local u=(fr-89)/270.0;
 ::QFCmd("c_thirdpersonshoulderdist "+(99+13.0*sin(3.1415926*u)));
}
}
::QFCues <- [
 [0,function(){::QFCmd("sb_takecontrol coach");}],
 [23,function(){::QFCmd("give autoshotgun");::QFCmd("cl_drawhud 1");::QFCmd("hidehud 0");::QFCmd("crosshair 0");::QFCmd("thirdpersonshoulder");::QFWipe();}],
 [48,function(){::QFPlace(-6085,-8190,-84,-93,1);::QFCmd("c_thirdpersonshoulderdist 100");::QFCmd("c_thirdpersonshoulderoffset 11");}],
 [71,function(){::QFCmd("nb_stop 1");::QFSpawn(-6178,-9780,-83,-93,35,43,7);}],
 [78,function(){::QFCmd("+speed");::QFCmd("+forward");}],
 [90,function(){::QFCmd("startmovie qyfilm_b07");}],
 [148,function(){::QFCmd("nb_stop 0");}],
 [151,function(){::QFCmd("-speed");}],
 [201,function(){::QFCmd("+attack");}],
 [205,function(){::QFCmd("-attack");}],
 [216,function(){::QFCmd("+attack");}],
 [220,function(){::QFCmd("-attack");}],
 [231,function(){::QFCmd("+attack");}],
 [235,function(){::QFCmd("-attack");}],
 [246,function(){::QFCmd("+attack");}],
 [250,function(){::QFCmd("-attack");}],
 [261,function(){::QFCmd("+attack");}],
 [265,function(){::QFCmd("-attack");}],
 [276,function(){::QFCmd("+attack");}],
 [280,function(){::QFCmd("-attack");}],
 [291,function(){::QFCmd("+attack");}],
 [295,function(){::QFCmd("-attack");}],
 [306,function(){::QFCmd("+attack");}],
 [310,function(){::QFCmd("-attack");}],
 [321,function(){::QFCmd("+attack");}],
 [325,function(){::QFCmd("-attack");}],
 [336,function(){::QFCmd("+attack");}],
 [340,function(){::QFCmd("-attack");}],
 [362,function(){::QFCmd("-forward");::QFCmd("-attack");}],
 [388,function(){::QFCmd("endmovie");}],
 [410,function(){::QFCmd("host_framerate 0");::QFCmd("quit");}],
]
::QFNext(0.08)
