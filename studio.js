'use strict'
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const cards=window.places, light=$('#lightbox')
const mobile=matchMedia('(pointer:coarse), (max-width:760px)')
const pad=n=>String(n).padStart(2,'0'), imgURL=(s,size='')=>'assets/'+s+size+'.webp'
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
let toastTimer, selected, photo=0
function toast(t){clearTimeout(toastTimer);$('#toast').textContent=t;$('#toast').classList.add('active');toastTimer=setTimeout(()=>$('#toast').classList.remove('active'),2800)}
const panels=new Set(['#notes','#blocks','#bell','#guide','#help','#credits','#gallery'])
function openBox(selector){
 const box=$(selector)
 if(!box.open)box.showModal()
}
function syncPanel(){
 const hash=location.hash
 const target=panels.has(hash)?$('dialog'+hash):null
 for(const d of $$('dialog[open]'))if(d!==target)d.close()
 if(!target || target.open)return
 if(hash==='#gallery'&&!$('#grid').childElementCount)gallery('all')
 target.showModal()
}
function dismiss(d){
 if(panels.has('#'+d.id)&&location.hash==='#'+d.id){
  if(history.state?.panel){history.back();return}
  history.replaceState(null,'',location.pathname+location.search)
 }
 d.close()
}
for(const d of $$('dialog')){
 d.querySelector('.close').onclick=()=>dismiss(d)
 d.addEventListener('cancel',e=>{e.preventDefault();dismiss(d)})
 d.addEventListener('click',e=>{
  if(e.target!==d)return
  const r=d.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss(d)
 })
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.defaultPrevented)return
 const href=a.getAttribute('href')
 if(panels.has(href)){
  e.preventDefault()
  if(href!==location.hash)history.pushState({panel:true},'',href)
  syncPanel()
  return
 }
 if(!mobile.matches||a.id==='fullTrip')return
 const fine=href?.includes('fine=1')
 if((a.id==='explore'||fine)&&!navigator.connection?.saveData)return
 if(!/^campus\/(?:\?.*)?$/.test(href))return
 e.preventDefault()
 $('#fullTrip').href=href
 $('#tripText').textContent=fine?'行走时会加载附近的精细楼体。图书馆约 20 MB，其余每栋约 9～11 MB。建议连接无线网络后进入；苹果用户在微信/抖音内建议点右上角用 Safari 打开。':'手机默认均衡画质。点「均衡」可切换到高清，想省流量也可以先看平面图；苹果用户在微信/抖音内若遇闪退，请点右上角用 Safari 打开。'
 const label=fine?'最高精度漫游':href.includes('blocks=')?'方块校园':href.includes('story=')?'最后一次下课':href.includes('truck=')?'开大运':href.includes('tp=')?'第三人称漫游':'全校漫游'
 $('#fullTrip').textContent='进入'+label
 openBox('#trip')
})
window.addEventListener('hashchange',syncPanel)
window.addEventListener('popstate',syncPanel)
window.addEventListener('pageshow',e=>{if(e.persisted)$('#trip').close()})

$('#copyBtn').onclick=async()=>{const url=location.href.split('#')[0]
 try{await navigator.clipboard.writeText(url);toast('链接已复制')}catch{
  const ta=document.createElement('textarea');ta.value=url;ta.style='position:fixed;top:0;opacity:0';document.body.append(ta);ta.select();ta.setSelectionRange(0,url.length)
  let done=false;try{done=document.execCommand('copy')}catch{}ta.remove()
  if(done)toast('链接已复制');else prompt('长按复制链接',url)
 }}
function thumb(caption,src,fn){
 const b=document.createElement('button');b.type='button';b.className='thumb';b.title=caption
 b.setAttribute('aria-label',caption);b.setAttribute('aria-pressed','false')
 const p=new Image();p.alt='';p.src=src;b.append(p);b.onclick=fn;return b
}
function swipe(area,fn){
 let start=null
 area.addEventListener('touchstart',e=>{start=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true})
 area.addEventListener('touchend',e=>{if(!start||e.touches.length)return
 let x=e.changedTouches[0].clientX-start[0],y=e.changedTouches[0].clientY-start[1]
 if(Math.abs(x)>52&&Math.abs(x)>1.45*Math.abs(y))fn(x>0?-1:1)
 start=null},{passive:true})
}
function controls(where,change){
 $(where+' .prev').onclick=()=>change(-1);$(where+' .next').onclick=()=>change(1)
}
function pressed(selector,n){$$(selector+' button').forEach((q,i)=>q.setAttribute('aria-pressed',i===n))}
const isNight=/dusk|blue/,detail=/(?:^|[-_])(ac|bike|slots|stairs|gold|fins|office|atrium|passage|light|sky|steps)$/
const fit=(s,f)=>f==='all'||(f==='night'?isNight.test(s):f==='detail'?detail.test(s):!isNight.test(s)&&!detail.test(s))
function gallery(f){
 const grid=$('#grid');grid.replaceChildren()
 for(const c of cards){
  const shots=c.shots.filter(([s])=>fit(s,f));if(!shots.length)continue

  let [slug,title]=shots[0]
  if(f==='all'&&c.key==='central')[slug,title]=c.shots[1]
  const b=document.createElement('button');b.type='button';b.className='tile'
  b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label','查看'+c.title+'图集，共'+shots.length+'张')
  b.innerHTML='<figure><img loading="lazy" decoding="async" alt="'+c.title+'，'+title+'" src="'+imgURL(slug,'-sm')+'"><em>'+svg('stack')+shots.length+'</em></figure><div class="caption"><b>'+c.title+'</b><small>'+title+'</small></div>'
  b.onclick=()=>showPlace(c,shots,shots.findIndex(p=>p[0]===slug))
  grid.append(b)
 }

 $$('.filters button').forEach(x=>x.setAttribute('aria-pressed',f===x.dataset.filter))
}
$$('.filters button').forEach(x=>x.onclick=()=>gallery(x.dataset.filter))
function showPlace(c,shots,p){
 selected=shots;$('#lightName').textContent=c.title;$('#lightNote').textContent=c.note
 $('#thumbs').replaceChildren(...shots.map(([src,s],i)=>thumb(s,imgURL(src,'-sm'),()=>setPhoto(i))))
 $$('#lightbox .round,#thumbs').forEach(b=>b.style.visibility=shots.length>1?'':'hidden')
 setPhoto(p);openBox('#lightbox')
}
function setPhoto(n){
 photo=(n+selected.length)%selected.length
 const [slug,caption]=selected[photo];const img=$('#still')
 img.alt=$('#lightName').textContent+' · '+caption;img.src=imgURL(slug)
 $('#lightCount').textContent=pad(photo+1)+' / '+pad(selected.length)
 $('#lightShot').textContent=caption;pressed('#thumbs',photo)
}
light.addEventListener('close',()=>{$('#still').removeAttribute('src');$('#thumbs').replaceChildren()})
controls('#lightbox',d=>setPhoto(photo+d));swipe($('.stage'),d=>setPhoto(photo+d))
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
 const d=e.key==='ArrowLeft'?-1:1
 if(light.open){e.preventDefault();setPhoto(photo+d)}
})

syncPanel()
const syncOffline=()=>{const el=$('#offlineNotice');if(el)el.hidden=navigator.onLine}
window.addEventListener('online',syncOffline)
window.addEventListener('offline',syncOffline)
syncOffline()
const offlineState=$('#offlineState')
const explainOffline=text=>{if(offlineState)offlineState.textContent=text}
if ('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
  function shellStatus(){
    const worker=navigator.serviceWorker.controller
    if(!worker)return
    const channel=new MessageChannel()
    const timeout=setTimeout(()=>{ channel.port1.close();explainOffline('请保持联网并刷新页面，完成离线资源更新。') },5000)
    channel.port1.onmessage=e=>{
      clearTimeout(timeout);channel.port1.close()
      explainOffline(e.data?.ready?'已就绪。断网后仍可打开首页、校园地图和图书馆自习室。':'离线资源尚未备齐，请联网后刷新页面。')
    }
    worker.postMessage({type:'SHELL_STATUS'},[channel.port2])
  }
  navigator.serviceWorker.addEventListener('controllerchange',shellStatus)
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      .then(reg=>{
        const installing=reg.installing
        if(installing)installing.addEventListener('statechange',()=>{
          if(installing.state==='redundant'&&!navigator.serviceWorker.controller)explainOffline('缓存未完成，请联网后重试。')
        })
        return navigator.serviceWorker.ready
      }).then(shellStatus)
      .catch(()=>explainOffline('离线资源未能准备好，联网时仍可使用。'))
  },{once:true})
  if(navigator.serviceWorker.controller)shellStatus()
} else explainOffline('当前浏览器环境不支持离线缓存，请保持网络连接。')

/* Portal category controls */
function connectTabs(root, items, count) {
  const tabs = [...root.querySelectorAll('[data-cat]')];
  const allowed = new Set(tabs.map(el=>el.dataset.cat));
  const selected = ()=>new URL(location.href).searchParams.get('category');
  function show(selection, update=false) {
    const cat = allowed.has(selection) ? selection : 'all';
    let total=0;
    for (const card of items) {
      const visible=cat==='all'||card.dataset.cats.split(',').includes(cat);
      card.hidden=!visible;
      card.classList.toggle('hide',!visible);
      if (visible) total++;
    }
    for(const tab of tabs) {
      const on=tab.dataset.cat===cat;
      tab.classList.toggle('active',on);
      tab.setAttribute('aria-selected',String(on));
      tab.tabIndex=on?0:-1;
    }
    if(count)count.textContent='显示 '+total+' / '+items.length+' 项';
    if(update){
      try{
        const url=new URL(location.href);
        if (cat==='all')url.searchParams.delete('category');else url.searchParams.set('category',cat);
        history.replaceState(history.state,'',url);
      }catch{}
    }
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>show(tab.dataset.cat,true));
    tab.addEventListener('keydown',e=>{
      const n=tabs.length, pos={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
      if(pos===undefined)return;
      e.preventDefault();tabs[pos].focus();show(tabs[pos].dataset.cat,true);
    });
  });
  window.addEventListener('popstate',()=>show(selected()));
  show(selected());
}
connectTabs($('.zm-tabs'),$$('#siteCatalog [data-cats]'),$('#modeCount'))
