::QFHost <- Entities.FindByClassname(null,"worldspawn")
::QFBoot <- -1.0
::QFStart <- -1.0
::QFIndex <- 0
::QFPlayer <- null
::QFDone <- false
::QFMaxSec <- 18.0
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

}
::QFCues <- [
 [0,function(){::QFCmd("sb_takecontrol coach");}],
 [23,function(){::QFCmd("give autoshotgun");::QFCmd("cl_drawhud 1");::QFCmd("hidehud 0");::QFCmd("crosshair 0");::QFWipe();::QFCmd("c_thirdpersonshoulder 0");::QFCmd("thirdperson");::QFCmd("cam_idealyaw 152");::QFCmd("cam_idealdist 92");::QFCmd("cam_idealpitch 8");::QFCmd("cam_snapto 1");}],
 [42,function(){::QFPlace(-6506,-8358,-84,28,0);::QFCmd("nb_stop 1");}],
 [64,function(){::QFCmd("+speed");::QFCmd("+forward");}],
 [80,function(){::QFCmd("startmovie qyfilm_b09");}],
 [90,function(){::QFCmd("+attack");}],
 [94,function(){::QFCmd("-attack");}],
 [106,function(){::QFCmd("-forward");::QFCmd("-speed");}],
 [112,function(){::QFPlayer.SnapEyeAngles(QAngle(0,-35,0));::QFCmd("cam_idealyaw -145");::QFCmd("cam_idealdist 91");}],
 [122,function(){::QFCmd("+moveright");::QFCmd("+speed");}],
 [127,function(){::QFCmd("+attack");}],
 [131,function(){::QFCmd("-attack");}],
 [145,function(){::QFCmd("-moveright");::QFCmd("-speed");}],
 [150,function(){::QFPlace(-6512,-8400,-84,34,0);::QFCmd("cam_idealyaw 146");::QFCmd("cam_idealdist 99");::QFCmd("cam_idealpitch 10");}],
 [153,function(){::QFCmd("+attack");}],
 [157,function(){::QFCmd("-attack");}],
 [164,function(){::QFSpawn(-6733,-8383,-84,0,4,32,4);::QFCmd("+speed");::QFCmd("+moveleft");::QFCmd("nb_stop 0");}],
 [173,function(){::QFCmd("+attack");}],
 [177,function(){::QFCmd("-attack");}],
 [190,function(){::QFCmd("+attack");}],
 [193,function(){::QFCmd("-moveleft");::QFCmd("-speed");}],
 [194,function(){::QFCmd("-attack");}],
 [201,function(){::QFCmd("endmovie");::QFCmd("m_yaw 0.022");::QFCmd("m_pitch 0.022");}],
 [221,function(){::QFFinish("done");}],
]
::QFNext(0.08)
