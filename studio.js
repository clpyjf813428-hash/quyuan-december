'use strict'
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const cards=window.places, hero=$('.hero'), audio=$('#music'), light=$('#lightbox')
const mobile=matchMedia('(pointer:coarse), (max-width:760px)').matches
const pad=n=>String(n).padStart(2,'0'), imgURL=(s,size='')=>'assets/'+s+size+'.webp'
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
let idx=0, busy=0, toastTimer, selected, photo=0
function toast(t){clearTimeout(toastTimer);$('#toast').textContent=t;$('#toast').classList.add('active');toastTimer=setTimeout(()=>$('#toast').classList.remove('active'),2800)}
function menu(open){$('#menuBtn').setAttribute('aria-expanded',String(open));$('#nav').classList.toggle('open',open);$('#menuBtn use').setAttribute('href',open?'#close':'#menu')}
$('#menuBtn').onclick=()=>menu(!$('#nav').classList.contains('open'))
document.addEventListener('click',e=>{if(!e.target.closest('#menuBtn'))menu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
function openBox(s){if(s==='#guide'){const img=$('.portrait img');if(!img.src)img.src=img.dataset.src}const d=$(s);if(!d.open)d.showModal()}
for(const [button,id] of [['#guideBtn','#guide'],['#download','#downloadBox'],['#creditsBtn','#credits']])$(button).onclick=()=>openBox(id)
for(const d of $$('dialog')){
 d.querySelector('.close').onclick=()=>d.close()
 d.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))d.close()
  if(e.target!==d)return
  const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})
}
const sound=$('#soundBtn')
audio.volume=.46
function soundChange(){let playing=!audio.paused;let q=(playing?'暂停':'播放')+'配乐《檐下初灯》';sound.setAttribute('aria-pressed',playing);sound.setAttribute('aria-label',q);sound.title=q}
sound.onclick=async()=>{if(audio.paused){try{await audio.play();toast('正在播放 · 檐下初灯')}catch{toast('配乐加载失败，请检查网络')}}else audio.pause()}
audio.onplay=audio.onpause=soundChange
window.addEventListener('pagehide',()=>audio.pause())
$('#copyBtn').onclick=async()=>{const url=location.href.split('#')[0]
 try{await navigator.clipboard.writeText(url);toast('链接已复制')}catch{
  const ta=document.createElement('textarea');ta.value=url;ta.style='position:fixed;top:0;opacity:0';document.body.append(ta);ta.select();ta.setSelectionRange(0,url.length)
  let done=false;try{done=document.execCommand('copy')}catch{}ta.remove()
  if(done)toast('链接已复制');else prompt('长按复制链接',url)
 }}
if(mobile){
 document.addEventListener('click',e=>{
  const a=e.target.closest('a');if(!a||a.id==='fullTrip'||e.ctrlKey||e.metaKey||e.defaultPrevented)return
  const href=a.getAttribute('href')
  const fine=href?.includes('fine=1');if((a.id==='explore'||fine)&&!navigator.connection?.saveData)return
  if(!/^campus\/(?:\?.*)?$/.test(href))return
  e.preventDefault()
  $('dialog[open]')?.close()
  $('#fullTrip').href=href
  $('#tripText').textContent=fine?'行走时自动加载附近的精细楼体，图书馆约 20 MB，其余每栋约 9～11 MB。建议连接无线网络后进入。':'进入后可点「快跑」加速。手机默认均衡画质，点「均衡」可切换到高清。流量有限时，也可以先看平面图。'
  $('#fullTrip').textContent=fine?'进入最高精度漫游':href.includes('blocks=')?'进入方块校园':href.includes('story=')?'走一段放学路':'进入全校漫游'
  openBox('#trip')
 })
}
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
const strip=$('.previews')
cards.forEach((c,i)=>strip.append(thumb(c.title+' · '+c.shots[0][1],imgURL(c.shots[0][0],'-tn'),()=>changeSlide(i))))
function updateHero(){
 const c=cards[idx]
 pressed('.previews',idx)
 $('#counter').textContent=pad(idx+1)
 $('#total').textContent=pad(cards.length)
 $('.meter i').style.width=100*(idx+1)/cards.length+'%'
 $('#caption').textContent=c.place+' · '+c.title
 $('#secondary').href='winter/?v=361#'+c.key
 if(mobile&&navigator.connection?.saveData){
  $('#secondary').title='只载入当前建筑与庭院，导览中另有省流环看'
 }
}
async function changeSlide(n){
 const seq=++busy;n=(n+cards.length)%cards.length
 if(n===idx)return
 const pic=new Image();pic.className='frame';pic.alt='';pic.src=imgURL(cards[n].shots[0][0],mobile?'-sm':'')
 try{await pic.decode()}catch{if(seq===busy)toast('图片加载失败，请重试');return}
 if(seq!==busy)return
 const old=$$('.art img');$('.art').append(pic);void pic.offsetWidth;pic.classList.add('show')
 idx=n;updateHero()
 setTimeout(()=>old.forEach(n=>n.remove()),940)
}
updateHero();controls('.hero',d=>changeSlide(idx+d));swipe(hero,d=>changeSlide(idx+d))
const isNight=/dusk|blue/,detail=/(?:^|[-_])(ac|bike|slots|stairs|gold|fins|office|atrium|passage|light|sky|steps)$/
const fit=(s,f)=>f==='all'||(f==='night'?isNight.test(s):f==='detail'?detail.test(s):!isNight.test(s)&&!detail.test(s))
function gallery(f){
 const grid=$('#grid');grid.replaceChildren()
 let buildings=0,count=0
 for(const [i,c] of cards.entries()){
  const shots=c.shots.filter(([s])=>fit(s,f));if(!shots.length)continue
  buildings++;count+=shots.length
  let [slug,title]=shots[0]
  if(f==='all'&&c.key==='central')[slug,title]=c.shots[1]
  const b=document.createElement('button');b.type='button';b.className='tile'
  b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label','查看'+c.title+'图集，共'+shots.length+'张')
  b.innerHTML='<figure><img loading="lazy" decoding="async" alt="'+c.title+'，'+title+'" src="'+imgURL(slug,'-sm')+'"><em>'+svg('stack')+shots.length+'</em></figure><div class="label"><b>'+c.title+'</b><small>'+title+'</small></div>'
  b.onclick=()=>showPlace(c,shots,shots.findIndex(p=>p[0]===slug))
  grid.append(b)
 }
 $('.introCount').textContent=buildings+' 栋建筑，'+count+' 个视角'
 $$('.filters button').forEach(x=>x.setAttribute('aria-pressed',f===x.dataset.filter))
}
$$('.filters button').forEach(x=>x.onclick=()=>gallery(x.dataset.filter));gallery('all')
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
 else if(!$('dialog[open]')&&hero.getBoundingClientRect().bottom>100){e.preventDefault();changeSlide(idx+d)}
})
const player=$('#player'),film=$('#film')
let resumeAudio=false
$('#filmBtn').onclick=()=>{
 resumeAudio=!audio.paused
 if(resumeAudio)audio.pause()
 openBox('#film')
 $('#directFilm').hidden=true
 player.poster='assets/december-cover.webp?v=347'
 player.src='assets/december-35.mp4?v=347'
 const action=player.play()
 action?.catch(e=>{if(film.open&&e.name!=='AbortError'&&e.name!=='NotAllowedError')$('#directFilm').hidden=false})
}
player.onerror=()=>{if(film.open)$('#directFilm').hidden=false}
film.addEventListener('close',()=>{
 player.pause();player.removeAttribute('src');player.removeAttribute('poster');player.load()
 if(resumeAudio)audio.play().catch(()=>{})
 resumeAudio=false
})
