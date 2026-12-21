// Closing Bell | quiet alarm guard. No polling. The original one-shot relay calls us once.
CBPlayed <- false;
function CBScreened(pos,crew){
 foreach(p in crew){
  local dist=(pos-p.GetOrigin()).Length();
  if(dist<564.0)return false;
  foreach(h in [14.0,65.0]){
   local tr={start=p.EyePosition(),end=pos+Vector(0,0,h),ignore=p,mask=16395};
   if(!TraceLine(tr))return false;
   if(!("fraction" in tr) || tr.fraction>0.973 || tr.fraction<0.015)return false;
  }
 }
 return true;
}
function CBAlarm(){
 if(CBPlayed)return;
 CBPlayed=true;
 try{
  local crew=[];local p=null;local focus=null;local o=self.GetOrigin();local r=440.0;
  while((p=Entities.FindByClassname(p,"player"))!=null){
   if(!p.IsSurvivor() || p.GetHealth()<=0)continue;
   crew.append(p);
   local d=(p.GetOrigin()-o).Length();if(d<r){r=d;focus=p;}
  }
  if(!focus || crew.len()==0)return;
  local ci=null;local close=0;local alive=0;
  while((ci=Entities.FindByClassname(ci,"infected"))!=null){
   if(ci.GetHealth()<=0)continue;
   alive++;if((ci.GetOrigin()-o).Length()<1120.0)close++;
  }
  local quota=6-close;if(quota>28-alive)quota=28-alive;
  if(quota<=0){printl("CBALARM busy "+close+" total "+alive);return;}
  local pts=[Vector(-9883,-2157,8),Vector(-9883,-2208,8),Vector(-9844,-2262,8),Vector(-9844,-2313,8),Vector(-9844,-2364,8),Vector(-9883,-2526,8),Vector(-9883,-2577,8),Vector(-9883,-2475,8),Vector(-9883,-2628,8),Vector(-9754,-2927,8),Vector(-9754,-2978,8),Vector(-9754,-2876,8),Vector(-9637,-2972,8),Vector(-9688,-2972,8),Vector(-9637,-2921,8),Vector(-9688,-2921,8),Vector(-9637,-2870,8),Vector(-9571,-2943,8),Vector(-9805,-264,8),Vector(-9805,-315,8),Vector(-9805,-213,8),Vector(-9805,-366,8),Vector(-9805,-162,8)];
  local n=0;
  foreach(v in pts){
   if(!CBScreened(v,crew))continue;
   local aim=o-v;
   ZSpawn({type=0,pos=v,ang=QAngle(0,atan2(aim.y,aim.x)*57.29578,0),victim=focus});
   n++;if(n>=quota)break;
  }
  printl("CBALARM screened "+n+" nearby "+close+" total "+alive);
 }catch(e){printl("CBALARM native fallback "+e);}
}
