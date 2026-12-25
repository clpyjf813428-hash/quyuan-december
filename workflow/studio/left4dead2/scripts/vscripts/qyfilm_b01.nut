::QFHost <- Entities.FindByClassname(null,"worldspawn")
::QFBoot <- -1.0
::QFStart <- -1.0
::QFIndex <- 0
::QFPlayer <- null
::QFDone <- false
::QFMaxSec <- 37.0
::QFNext <- function(dt=0.001){if(!::QFDone)DoEntFire("!self","RunScriptCode","::QFStep()",dt,::QFHost,::QFHost)}
::QFCmd <- function(cmd){SendToConsole(cmd)}
::QFFinish <- function(reason="done"){
 if(::QFDone)return;
 ::QFDone=true;
 try{printl("QYEXIT "+reason+" #"+::QFIndex);}catch(e){}
 SendToConsole("-attack");
 SendToConsole("-forward");
 SendToConsole("-speed");
 SendToConsole("-moveleft");
 SendToConsole("-moveright");
 SendToConsole("m_yaw 0.022");
 SendToConsole("m_pitch 0.022");
 SendToConsole("host_framerate 0");
 SendToConsole("endmovie");
 SendToConsole("quit");
}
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
 if(::QFDone)return;
 try{
  local p=GetListenServerHost();local now=Time();
  if(::QFBoot<0.0)::QFBoot=now;
  local dead=(p==null||!p.IsValid()||!p.IsSurvivor()||p.GetHealth()<=0);
  if(::QFStart>=0.0){
   if(dead){::QFFinish("player_dead");return;}
   if((now-::QFStart)> ::QFMaxSec){::QFFinish("timeout");return;}
  }else{
   if((now-::QFBoot)>20.0){::QFFinish("boot_timeout");return;}
   if(dead||p.GetModelName()==""){::QFNext(0.23);return;}
   ::QFStart=now;printl("QYSTART "+now);
  }
  ::QFPlayer=p;
  local fr=floor(0.5+(now-::QFStart)*30).tointeger();
  while(::QFIndex< ::QFCues.len() && ::QFCues[::QFIndex][0]<=fr){
   local entry=::QFCues[::QFIndex];::QFIndex++;
   printl("QYCUE "+entry[0]+" at "+fr);
   entry[1]();
   if(::QFDone)return;
  }
  if(fr%15==0)::QFTrace(fr);
  ::QFLens(fr);
  if(::QFIndex< ::QFCues.len())::QFNext();
  else ::QFFinish("complete");
 }catch(e){printl("QYFAIL "+e+" #"+::QFIndex);::QFFinish("error");}
}



::QFLens <- function(fr){
if(fr>=90 && fr<178){
 local u=(fr-90)/87.0;local a=0.5-0.5*cos(3.14159*u);
 ::QFCmd("cam_idealyaw "+(176+4*a));
 ::QFCmd("cam_idealdist "+(112-28*a));
}
if(fr>=492 && fr<758){
 local u=(fr-492)/266.0;::QFCmd("c_thirdpersonshoulderdist "+(98+23*u));
}
}
::QFCues <- [
 [0,function(){::QFCmd("sb_takecontrol coach");}],
 [23,function(){::QFCmd("give autoshotgun");::QFCmd("cl_drawhud 1");::QFCmd("hidehud 0");::QFCmd("crosshair 0");::QFWipe();::QFCmd("c_thirdpersonshoulder 0");::QFCmd("thirdperson");::QFCmd("cam_idealyaw 176");::QFCmd("cam_idealdist 112");::QFCmd("cam_idealpitch 6");::QFCmd("cam_snapto 1");}],
 [44,function(){::QFPlace(7300,-2710,7,-90,1);}],
 [72,function(){::QFCmd("nb_stop 1");::QFSpawn(7300,-2230,9,90,30,41,7);}],
 [90,function(){::QFCmd("startmovie qyfilm_b01");}],
 [94,function(){::QFCmd("+speed");::QFCmd("+forward");}],
 [121,function(){::QFCmd("nb_stop 0");}],
 [179,function(){::QFCmd("-speed");::QFCmd("-forward");::QFWipe();::QFCmd("cam_snapto 0");::QFCmd("cam_idealyaw 0");::QFCmd("cam_idealpitch 0");::QFCmd("firstperson");::QFCmd("c_thirdpersonshoulder 0");}],
 [181,function(){::QFPlace(7300,-3160,7,90,1);::QFCmd("c_thirdpersonshoulderdist 82");::QFCmd("thirdpersonshoulder");}],
 [207,function(){::QFCmd("nb_stop 1");::QFSpawn(7300,-2450,8,90,42,46,7);}],
 [230,function(){::QFCmd("nb_stop 0");::QFCmd("+speed");::QFCmd("+forward");}],
 [246,function(){::QFCmd("+attack");}],
 [250,function(){::QFCmd("-attack");}],
 [261,function(){::QFCmd("+attack");}],
 [265,function(){::QFCmd("-attack");}],
 [276,function(){::QFCmd("+attack");}],
 [280,function(){::QFCmd("-attack");}],
 [291,function(){::QFCmd("+attack");}],
 [295,function(){::QFCmd("-attack");}],
 [302,function(){::QFCmd("-speed");}],
 [306,function(){::QFCmd("+attack");}],
 [310,function(){::QFCmd("-attack");}],
 [321,function(){::QFCmd("+attack");}],
 [325,function(){::QFCmd("-attack");}],
 [336,function(){::QFCmd("+attack");}],
 [340,function(){::QFCmd("-attack");}],
 [351,function(){::QFCmd("+attack");}],
 [355,function(){::QFCmd("-attack");}],
 [366,function(){::QFCmd("+attack");}],
 [370,function(){::QFCmd("-attack");}],
 [373,function(){::QFCmd("-forward");}],
 [381,function(){::QFCmd("+attack");}],
 [385,function(){::QFCmd("-attack");}],
 [417,function(){::QFCmd("-attack");::QFCmd("-speed");::QFCmd("-forward");}],
 [447,function(){::QFWipe();::QFPlace(-10900,-4948,9,180,1);::QFCmd("c_thirdpersonshoulderdist 98");::QFCmd("give autoshotgun");}],
 [486,function(){::QFCmd("+speed");::QFCmd("+forward");}],
 [604,function(){DoEntFire("cb_bus_shutter","Disable","",0,::QFPlayer,::QFPlayer);}],
 [753,function(){::QFCmd("-forward");::QFCmd("-speed");}],
 [773,function(){::QFCmd("endmovie");::QFCmd("m_yaw 0.022");::QFCmd("m_pitch 0.022");}],
 [796,function(){::QFFinish("done");}],
]
::QFNext(0.08)
