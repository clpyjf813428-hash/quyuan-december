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
  local pts=[Vector(-5848,1916,8),Vector(-5848,1865,8),Vector(-5848,1814,8),Vector(-5809,1926,8),Vector(-5848,1763,8),Vector(-7408,1979,8),Vector(-5809,1875,8),Vector(-7408,1928,8),Vector(-5809,1824,8),Vector(-7474,1940,8),Vector(-7408,1877,8),Vector(-7525,1940,8),Vector(-7474,1889,8),Vector(-7525,1889,8),Vector(-7408,1826,8),Vector(-5692,1850,8),Vector(-7474,1838,8),Vector(-7525,1838,8),Vector(-7408,1775,8)];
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
