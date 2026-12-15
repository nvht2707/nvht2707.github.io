(()=>{
 const root=document.documentElement,head=document.querySelector('header'),card=document.querySelector('#project10 .hero10')
 const button=document.getElementById('glintSwitch'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),small=matchMedia('(max-width:870px)')
 const storage='tai-solar-light-effects-v1'
 let choice=null
 try{choice=localStorage.getItem(storage)}catch{}
 function make(tag,cls){let e=document.createElement(tag);e.className=cls;return e}
 function dust(parent,count){
   const rail=make('div','sunDust')
   rail.setAttribute('aria-hidden','true')
   if(parent===card){
    const curves=['M-5 100 Q122 68 230 32 T445 14','M15 148 Q148 157 290 88 T450 42']
    rail.innerHTML='<div class="haze"></div><svg class="trail" viewBox="0 0 400 180" preserveAspectRatio="none" fill="none" stroke-linecap="round">'+curves.map((d,n)=>{
      let c=n?'#75fbe1':'#ffce7f',k=n?' late':''
      return '<g stroke="'+c+'"><path d="'+d+'" stroke-width=".9" opacity=".36"/><path d="'+d+'" pathLength="100" class="travel'+k+'" stroke-width="1.8"/><path d="'+d+'" pathLength="100" class="tip'+k+'" stroke-width="6"/></g>'
    }).join('')+'</svg>'
   }
   for(let i=0;i<count;i++){
    const spark=i%5===0,p=make('i',spark?'ray':''),v=p.style
    const range=parent===card?[38,59]:small.matches?[29,32]:[13,72]
    v.left=(range[0]+range[1]*((i*.618+.03)%1))+'%'
    v.setProperty('--size',(spark?8+(i%3):1.5+i%3)+'px')
    v.setProperty('--hue',['#ffcd73','#a7f8e6','#fee6ad','#e1faff'][i%4])
    const d=(parent===head?4.8:7)+i%5*.94
    v.setProperty('--duration',d+'s')
    v.setProperty('--delay',-d*((.37*i+.17)%1)+'s')
    v.setProperty('--wind',((i%2?1:-1)*(11+i%6*3))+'px')
    rail.append(p)
   }
   parent.append(rail)
   const fit=()=>rail.style.setProperty('--lift',Math.max(1,parent.offsetHeight*1.15)+'px')
   if(typeof ResizeObserver==='function')new ResizeObserver(fit).observe(parent)
   else window.addEventListener('resize',fit)
   fit()
 }
 function build(){
  document.querySelectorAll('.sunDust').forEach(e=>e.remove())
  dust(head,small.matches?7:19);dust(card,small.matches?15:26)
 }
 function change(){
   const on=choice===null?!reduced.matches:choice==='on'
   root.classList.toggle('lit',on)
   button.setAttribute('aria-pressed',String(on))
   button.title=on?'Tắt hiệu ứng ánh sáng':'Bật hiệu ứng ánh sáng'
   if(on&& !head.querySelector('.sunDust'))build()
   if(!on)document.querySelectorAll('.glintBurst').forEach(e=>e.remove())
 }
 function burst(target){
  if(!root.classList.contains('lit')||document.hidden)return
  const r=target.getBoundingClientRect()
  if(!r.width||r.bottom<0||r.top>innerHeight)return
  const sparks=make('div','glintBurst')
  sparks.setAttribute('aria-hidden','true')
  sparks.style.left=(r.left+r.width/2)+'px';sparks.style.top=(r.top+3)+'px'
  for(let i=0;i<8;i++){
    let e=make('i',i%2?'':'ray'),v=e.style,theta=Math.PI*(.07+.86*i/7),radius=29+Math.random()*29
    v.setProperty('--dx',Math.cos(theta)*radius+'px')
    v.setProperty('--dy',-Math.sin(theta)*radius+'px')
    v.setProperty('--size',(i%2?4:10)+'px');v.setProperty('--hue',i%3?'#ffbd4e':'#3cd1ba')
    sparks.append(e)
  }
  document.body.append(sparks);setTimeout(()=>sparks.remove(),820)
 }
 button.addEventListener('click',()=>{
  choice=root.classList.contains('lit')?'off':'on'
  try{localStorage.setItem(storage,choice)}catch{}
  change();burst(button)
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('#pSave,#pNew,#pTab0,#pTab1,#pTab2,#mobile11>button[data-go],.switch button')
  if(b&&e.isTrusted)burst(b)
 },true)
 document.addEventListener('visibilitychange',()=>root.classList.toggle('pausedLights',document.hidden))
 if(reduced.addEventListener)reduced.addEventListener('change',()=>{choice=null;change()})
 if(small.addEventListener)small.addEventListener('change',()=>{if(root.classList.contains('lit'))build()})
 change()
})()
