/* Compact campus shell. Regenerate the file list with workflow/update_shell.py. */
// BEGIN generated shell
const REVISION = '690f79912bb3bb0b';
const PRECACHE = [
  "./",
  "assets/arcade-e_recess-sm.webp",
  "assets/central-c_blue-sm.webp",
  "assets/central-c_blue.webp",
  "assets/central-c_plaza-sm.webp",
  "assets/central-c_plaza.webp",
  "assets/central-c_slots-sm.webp",
  "assets/east-dusk-sm.webp",
  "assets/east-dusk.webp",
  "assets/east-garden-sm.webp",
  "assets/flurries.svg",
  "assets/library-lib_east-sm.webp",
  "assets/library-lib_east.webp",
  "assets/library-lib_steps-sm.webp",
  "assets/plaza-pixel.png",
  "assets/quyuan.woff2",
  "assets/s-aerial-sm.webp",
  "assets/s-dusk.webp",
  "assets/s-roof-sm.webp",
  "assets/snowball.webp",
  "assets/volley.webp",
  "campus/campus.svg",
  "campus/map.html",
  "campus/mark.svg",
  "manifest.webmanifest",
  "mark.svg",
  "places.js",
  "studio.css?v=1226q2",
  "studio.js?v=1226q2",
  "study/"
];
// END generated shell
const ROOT = new URL(self.registration.scope);
const PREFIX = 'quyuan-shell:' + ROOT.pathname + ':';
const CACHE = PREFIX + REVISION;
const LIMIT = 1536 * 1024;
const ABS = rel => new URL(rel, ROOT).href;
const BOOT = new Set(PRECACHE.map(ABS));
const HOME = ABS('./');
const MAP = ABS('campus/map.html');
const SKIP = /\.(?:bin|glb|gltf|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|zip|tar|gz|7z|hdr|exr|ktx2|wasm)$/i;
const SHELL_FILE = /\.(?:css|svg|js|mjs|webp|png|woff2|json|webmanifest)$/i;
const ENGINE = /(?:^|\/)(?:walk|snow-game)-[a-z0-9_-]+\.js$/i;
const nonInteractive = /^(?:campus|walk|duel|snow|winter|lite)(?:\/|$)/;
function keyOf(url) {
  const path = url.pathname.slice(ROOT.pathname.length);
  if (path === '' || path === 'index.html') return HOME;
  if (path === 'campus/map' || path === 'campus/map.html') return MAP;
  if (path === 'study/index.html') return ABS('study/');
  // Query parameters configure the local UI, not the HTML body.
  if (/^(?:study|runner|fortune|postcard|gallery|quiz|arcade|play)\/$/.test(path)) return ABS(path);
  return url.href;
}
function eligible(res) {
  return res && res.status === 200 && res.type === 'basic' &&
    !/\b(?:no-store|private)\b/i.test(res.headers.get('cache-control') || '') &&
    Number(res.headers.get('content-length') || '0') <= LIMIT;
}
async function put(cache, key, response) {
  if (!eligible(response)) return false;
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > LIMIT) return false;
  // A clean navigation response avoids replaying a Pages redirect in offline mode.
  const headers = new Headers(response.headers);
  for (const h of ['content-encoding','transfer-encoding','content-length','vary']) headers.delete(h);
  await cache.put(key, new Response(bytes,{status:200,headers}));
  return true;
}
self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache = await caches.open(CACHE);
    const queue = [...BOOT];
    // Only activate a complete shell. Leave the previous working version intact on failure.
    async function batch() {
      while (queue.length) {
        const key = queue.shift();
        const res = await fetch(key,{cache:'no-cache',credentials:'same-origin'});
        if (keyOf(new URL(res.url)) !== key || !(await put(cache,key,res))) throw new Error('无法缓存 '+key);
      }
    }
    await Promise.all(Array.from({length:4},batch));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys = await caches.keys();
    for (const k of keys) {
      if ((k.startsWith(PREFIX) && k !== CACHE) || (k === 'quyuan-shell-v1' && (ROOT.pathname==='/'||ROOT.pathname==='/quyuan-december/'))) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.skipWaiting());
  if(event.data?.type==='SHELL_STATUS' && event.ports[0]) {
    event.waitUntil((async()=>{
      let ready=false;
      try {
        const cache=await caches.open(CACHE);
        const keys=new Set((await cache.keys()).map(req=>req.url));
        ready=Array.from(BOOT).every(k=>keys.has(k));
      } catch {}
      event.ports[0].postMessage({ready});
    })());
  }
});
function offline() {
  const href = HOME.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>暂时离线 · 曲园十二月</title>'+
   '<style>*{box-sizing:border-box}body{margin:0;color:#153b40;background:#f6f4ec;min-height:100svh;display:grid;place-items:center;padding:24px;font:16px/1.8 system-ui,sans-serif}main{max-width:30em}b{color:#a63820}h1{line-height:1.3}a{display:inline-block;padding:8px 15px;background:#155653;color:white;border-radius:20px;margin:6px 8px 0 0;text-decoration:none}</style>'+
   '<main><b>曲园十二月　／　芝麻冰</b><h1>这个页面需要联网</h1><p>当前处于离线状态。校园地图和自习室可以继续使用，联网后再打开三维场景或其他未缓存的页面。</p>'+
   '<a href="'+href+'">回到首页</a><a href="'+href+'campus/map.html">校园地图</a><a href="'+href+'study/">自习室</a><a href="">重试</a></main></html>',
   {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
self.addEventListener('fetch',event=>{
  const req = event.request;
  if(req.method!=='GET' || req.headers.has('range'))return;
  const url = new URL(req.url);
  if(url.origin!==ROOT.origin || !url.pathname.startsWith(ROOT.pathname) || SKIP.test(url.pathname) || ENGINE.test(url.pathname))return;
  const nav=req.mode==='navigate', key=keyOf(url), pinned=BOOT.has(key);
  const local=url.pathname.slice(ROOT.pathname.length);
  if(!nav && !pinned && !SHELL_FILE.test(url.pathname))return;
  const mayStore = pinned || (!nonInteractive.test(local) && (nav || SHELL_FILE.test(local)) &&
    !url.search && !/^(?:docs|workflow|build)\//.test(local));
  event.respondWith((async()=>{
    let cache;
    try {cache=await caches.open(CACHE);} catch {}
    if(cache && pinned && !nav && req.cache!=='reload' && req.cache!=='no-cache'){
      const hit=await cache.match(key).catch(()=>null);
      if(hit)return hit;
    }
    try {
      const res=await fetch(req);
      if(cache && mayStore && eligible(res) && keyOf(new URL(res.url))===key){
        const save=put(cache,key,res.clone()).catch(()=>false);
        event.waitUntil(save);
      }
      return res;
    } catch {
      const hit=cache && mayStore && await cache.match(key).catch(()=>null);
      if(hit)return hit;
      return nav ? offline() : new Response('',{status:504});
    }
  })());
});
