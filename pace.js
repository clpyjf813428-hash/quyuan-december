(() => {
 const button=document.getElementById('sprint')
 const campus=document.getElementById('walkUI')
 const visible=()=>campus?!campus.hidden:document.body.classList.contains('walking')
 const holding=new Set()
 let firstRun=new URLSearchParams(location.search).get('run')==='1'
 let toggle=firstRun&&visible();if(toggle)firstRun=false
 function redraw(){
  const on=toggle||holding.size>0
  window.quyuanRunning=on
  button.setAttribute('aria-pressed',String(toggle))
  button.classList.toggle('running',on)
  button.querySelector('span').textContent=toggle?'快跑已开':on?'快跑中':'快跑'
  button.title=toggle?'切回步行':'切换快跑，也可以按住 Shift'
 }
 function release(){holding.clear();redraw()}
 button.addEventListener('click',()=>{
  if(!visible())return
  toggle=!toggle;redraw()
  if(matchMedia('(pointer:fine)').matches){if(campus)document.querySelector('#scene').focus({preventScroll:true});else button.blur()}
 })
 const observeTarget=campus||document.body
 new MutationObserver(()=>{if(!visible()){toggle=false;release()}else if(firstRun){toggle=true;firstRun=false;redraw()}}).observe(observeTarget,{attributes:true,attributeFilter:[campus?'hidden':'class']})
 addEventListener('keydown',e=>{
  if(!visible()||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select,dialog,[contenteditable]'))return
  if(e.code==='ShiftLeft'||e.code==='ShiftRight'){holding.add(e.code);redraw()}
 },true)
 addEventListener('keyup',e=>{if(holding.delete(e.code))redraw()},true)
 addEventListener('blur',release)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
 redraw()
})()