::QFHost <- Entities.FindByClassname(null,"worldspawn")
::QFBoot <- -1.0
::QFStart <- -1.0
::QFIndex <- 0
::QFPlayer <- null
::QFDone <- false
::QFMaxSec <- 22.0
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
if(fr>=93 && fr<305){
 local u=(fr-93)/212.0;local a=0.5-0.5*cos(3.14159*u);
 ::QFCmd("c_thirdpersonshoulderdist "+(93+16*a));
}
}
::QFCues <- [
 [0,function(){::QFCmd("sb_takecontrol coach");}],
 [23,function(){::QFCmd("give autoshotgun");::QFCmd("cl_drawhud 1");::QFCmd("hidehud 0");::QFCmd("crosshair 0");::QFCmd("thirdpersonshoulder");::QFWipe();}],
 [42,function(){::QFPlace(7300,-919,132,90,0);::QFCmd("c_thirdpersonshoulderdist 93");::QFCmd("c_thirdpersonshoulderoffset 14");}],
 [75,function(){::QFCmd("nb_stop 1");::QFSpawn(7300,125,129,90,32,42,5);}],
 [83,function(){::QFCmd("+speed");::QFCmd("+forward");}],
 [90,function(){::QFCmd("startmovie qyfilm_b02");}],
 [133,function(){::QFCmd("nb_stop 0");}],
 [145,function(){::QFCmd("impulse 100");}],
 [187,function(){::QFCmd("+attack");}],
 [191,function(){::QFCmd("-attack");}],
 [202,function(){::QFCmd("+attack");}],
 [206,function(){::QFCmd("-attack");}],
 [217,function(){::QFCmd("+attack");}],
 [219,function(){::QFCmd("-speed");}],
 [221,function(){::QFCmd("-attack");}],
 [232,function(){::QFCmd("+attack");}],
 [236,function(){::QFCmd("-attack");}],
 [247,function(){::QFCmd("+attack");}],
 [251,function(){::QFCmd("-attack");}],
 [262,function(){::QFCmd("+attack");}],
 [266,function(){::QFCmd("-attack");}],
 [277,function(){::QFCmd("+attack");}],
 [281,function(){::QFCmd("-attack");}],
 [292,function(){::QFCmd("+attack");}],
 [296,function(){::QFCmd("-attack");}],
 [307,function(){::QFCmd("+attack");}],
 [311,function(){::QFCmd("-attack");}],
 [313,function(){::QFCmd("-forward");::QFCmd("-speed");::QFCmd("-attack");}],
 [322,function(){::QFCmd("endmovie");::QFCmd("m_yaw 0.022");::QFCmd("m_pitch 0.022");}],
 [344,function(){::QFFinish("done");}],
]
::QFNext(0.08)
