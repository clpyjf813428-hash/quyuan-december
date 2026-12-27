// Quyuan • shared walking and snow collision support.
// 7 m query cells are unchanged. A 4 x 4 group only schedules the source meshes
// overlapping that area. Each mesh is expanded at most once per visit.
const CELL = 7;
const TILE = CELL * 4;
const STEP = .36;
const WALL = .18;
const pageSize = 4096;
const idOf = (x, z) => x * 8192 + z;

function table(stride) {
  const pages = [];
  let next = 0;
  function add(...fields) {
    const id = next++;
    const page = pages[id >>> 12] ??= new Float64Array(pageSize * stride);
    page.set(fields, (id & 4095) * stride);
    return id;
  }
  const order = id => pages[id >>> 12][(id & 4095) * stride + stride - 1];
  return { pages, add, compare: (a, b) => order(a) - order(b) };
}

export function createQuyuanSurface(assets, Vec3, maskIndex, hidden) {
  const pending = new Map(), wide = [], cells = new Map();
  const floors = table(14), walls = table(9);
  const a = new Vec3(), b = new Vec3(), c = new Vec3();
  const hard = new Set(['site_granite','site_sand','site_slate','site_asphalt','site_earth','site_flagstone']);
  let offset = 0;
  for (const asset of assets.values()) {
    if (['plinth','lakes','road_lines'].includes(asset.id)) continue;
    const mask = maskIndex(asset.id);
    for (const node of asset.nodes) {
      const name = node.material?.name || '';
      if (node.userData.skipPhysics || name === 'botanic_proxy') continue;
      const geo = node.geometry;
      // Freeze the original world transform before any demolition animation.
      const matrix = node.matrixWorld.clone();
      const position = geo.attributes.position, index = geo.index?.array;
      const count = index ? index.length : position.count;
      const kind = name === 'site_turf' || name === 'site_olive' ? 1 : hard.has(name) ? 2 : 0;
      const task = {position,index,count,matrix,offset,mask,kind,tree:asset.group==='Trees'};
      offset += count;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const box = geo.boundingBox?.clone().applyMatrix4(matrix);
      if (!box || box.isEmpty()) { wide.push(task); continue; }
      // Extend the broad phase beyond the wall radius to absorb rounded model bounds.
      const x0 = Math.floor((box.min.x - .25) / TILE), x1 = Math.floor((box.max.x + .25) / TILE);
      const z0 = Math.floor((box.min.z - .25) / TILE), z1 = Math.floor((box.max.z + .25) / TILE);
      const area = (x1 - x0 + 1) * (z1 - z0 + 1);
      if (!Number.isFinite(area) || area > 256) { wide.push(task); continue; }
      for (let x=x0; x<=x1; x++) for (let z=z0; z<=z1; z++) {
        const key = idOf(x,z);
        let group = pending.get(key);
        if (!group) pending.set(key, group = []);
        group.push(task);
      }
    }
  }

  function fill(task) {
    if (!task.position) return;
    const {position,index,count,matrix,offset,mask,kind,tree} = task;
    const vertex = (target,i) => target.fromBufferAttribute(position,index?index[i]:i).applyMatrix4(matrix);
    for (let i=0; i<count; i+=3) {
      vertex(a,i); vertex(b,i+1); vertex(c,i+2);
      const low = Math.min(a.y,b.y,c.y), high = Math.max(a.y,b.y,c.y);
      if (low>8.6 || high< -5.1 || (tree && low>.1)) continue;
      const bx=b.x-a.x, bz=b.z-a.z, cx=c.x-a.x, cz=c.z-a.z;
      const by=b.y-a.y, cy=c.y-a.y, det=bx*cz-cx*bz;
      const flat = Math.abs(det)>1e-7 && Math.hypot(bz*cy-cz*by,cx*by-bx*cy)<Math.abs(det)*.94;
      let ref;
      if (flat) {
        ref=floors.add(a.x,a.z,a.y,cz/det,-cx/det,-bz/det,bx/det,by,cy,low,high,kind,mask,offset+i);
      } else {
        if (high-low<.012) continue;
        let x=a.x,z=a.z,dx=bx,dz=bz;
        if (cx*cx+cz*cz>dx*dx+dz*dz) { dx=cx; dz=cz; }
        if ((bx-cx)**2+(bz-cz)**2>dx*dx+dz*dz) { x=b.x; z=b.z; dx=cx-bx; dz=cz-bz; }
        ref=walls.add(x,z,dx,dz,1/Math.max(1e-8,dx*dx+dz*dz),low,high,mask,offset+i);
      }
      const margin = flat ? 0 : WALL;
      const x0=Math.floor((Math.min(a.x,b.x,c.x)-margin)/CELL),x1=Math.floor((Math.max(a.x,b.x,c.x)+margin)/CELL);
      const z0=Math.floor((Math.min(a.z,b.z,c.z)-margin)/CELL),z1=Math.floor((Math.max(a.z,b.z,c.z)+margin)/CELL);
      for (let x=x0; x<=x1; x++) for (let z=z0; z<=z1; z++) {
        const key=idOf(x,z);
        let cell=cells.get(key);
        if(!cell) cells.set(key,cell={floors:[],walls:[],ordered:false});
        (flat ? cell.floors : cell.walls).push(ref);
        cell.ordered=false;
      }
    }
    task.position=task.index=task.matrix=null;
  }

  function resolve(x,z) {
    if (wide.length) { for (const task of wide) fill(task); wide.length=0; }
    const key=idOf(Math.floor(x/TILE),Math.floor(z/TILE));
    const tasks=pending.get(key);
    if (tasks) { for (const task of tasks) fill(task); pending.delete(key); }
    const cell=cells.get(idOf(Math.floor(x/CELL),Math.floor(z/CELL)));
    // Preserve the original traversal order on coplanar floors and wall callbacks.
    if (cell && !cell.ordered) {
      cell.floors.sort(floors.compare); cell.walls.sort(walls.compare);
      cell.ordered=true;
    }
    return cell;
  }

  function floor(x,z,foot,probe) {
    const low=probe ? -5.1 : foot-.61, high=probe ? Math.max(foot+1.7,probe.head) : foot+1.7;
    const cell=resolve(x,z);
    if(!cell) return NaN;
    let ground=-Infinity, ceiling=Infinity;
    for(const ref of cell.floors) {
      const v=floors.pages[ref>>>12], k=(ref&4095)*14;
      if(hidden[v[k+12]] || v[k+10]<low || v[k+9]>high+.01) continue;
      const dx=x-v[k], dz=z-v[k+1];
      const s=dx*v[k+3]+dz*v[k+4], t=dx*v[k+5]+dz*v[k+6];
      if(s< -1e-5 || t< -1e-5 || s+t>1.00001) continue;
      const y=v[k+2]+v[k+7]*s+v[k+8]*t;
      if(y<=foot+STEP) ground=Math.max(ground,y);
      else ceiling=Math.min(ceiling,y);
    }
    if(ground<low || ceiling-ground<1.7 ||
        (probe && ceiling<Math.max(probe.head,ground<foot-.285?foot+1.7:-Infinity))) return NaN;
    for(const ref of cell.walls) {
      const v=walls.pages[ref>>>12], k=(ref&4095)*9;
      if(hidden[v[k+7]] || v[k+5]>=(probe?Math.max(ground+1.7,probe.head,ground<foot-.285?high:-Infinity):ground+1.7) ||
         v[k+6]<=ground+STEP) continue;
      const dx=x-v[k], dz=z-v[k+1], t=Math.max(0,Math.min(1,(dx*v[k+2]+dz*v[k+3])*v[k+4]));
      if((dx-t*v[k+2])**2+(dz-t*v[k+3])**2<WALL*WALL) {
        if(probe?.rearFace(v[k]+t*v[k+2],v[k+1]+t*v[k+3],v[k+6],foot,ground)) continue;
        return NaN;
      }
    }
    return ground;
  }
  floor.bed=(x,z)=>{
    const cell=resolve(x,z);
    if(!cell)return;
    let y=-2, kind=0;
    for(const ref of cell.floors){
      const v=floors.pages[ref>>>12], k=(ref&4095)*14;
      if(v[k+10]<y || v[k+9]>1.05)continue;
      const dx=x-v[k],dz=z-v[k+1],s=dx*v[k+3]+dz*v[k+4],t=dx*v[k+5]+dz*v[k+6];
      if(s<0 || t<0 || s+t>1)continue;
      const h=v[k+2]+v[k+7]*s+v[k+8]*t;
      if(h>=y){y=h;kind=v[k+11];}
    }
    if(kind)return [kind,y];
  };
  return floor;
}

// This is the same 1792 x 1408 orthographic projection as the original
// live WebGL overview. The interactive heading, route and position stay live.
export function overviewCanvas(invalidate, renderLive) {
  const url=document.getElementById('overviewTexture')?.href;
  if (!url || new URLSearchParams(location.search).get('map')==='live') return renderLive();
  const map=document.createElement('canvas');
  map.width=1792; map.height=1408;
  const pen=map.getContext('2d');
  pen.fillStyle='#cfdedb'; pen.fillRect(0,0,map.width,map.height);
  const image=new Image();
  image.onload=()=>{
    if (image.naturalWidth!==map.width || image.naturalHeight!==map.height) return fallback();
    pen.drawImage(image,0,0);
    map.dataset.overview='ready';
    invalidate();
  };
  function fallback() {
    const svg=new Image();
    svg.onload=()=>{
      pen.drawImage(svg,-27*1.28,-29*1.28,1454*1.28,1170*1.28);
      map.dataset.overview='vector';invalidate();
    };
    svg.onerror=()=>{
      pen.drawImage(renderLive(),0,0);
      map.dataset.overview='live';invalidate();
    };
    svg.src='./campus.svg';
  }
  image.onerror=fallback;
  image.src=url;
  return map;
}
