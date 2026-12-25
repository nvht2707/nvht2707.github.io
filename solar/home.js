(()=>{
const $=id=>document.getElementById(id)
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches
const FX_KEY='tai-home-fx'
let fxOn=!reducedMotion
try{if(localStorage.getItem(FX_KEY)==='off')fxOn=false}catch{}

const main=document.createElement('div')
main.id='sunHome'
main.innerHTML=`<div class="sunInner">
<div class="sunBar">
  <strong><i>☀</i> TÀI SOLAR <small>V1.2</small></strong>
  <div class="sunBarRight">
    <button type="button" id="sunFx" aria-pressed="${fxOn}" aria-label="Bật hoặc tắt hiệu ứng chuyển động">✨ FX</button>
    <button type="button" id="sunGo">Dự án ↗</button>
  </div>
</div>
<div class="sunTitle">
  <div><small>MÔ PHỎNG · NHÀ Ở 3D</small><h1 id="sunName"></h1><p id="sunPhase"></p></div>
  <button type="button" id="sunMode">☾ Buổi tối</button>
</div>
<div class="sunStats">
  <div>Hệ pin<b id="sunPower"></b></div>
  <div>Điện đã phát<b id="sunGen"></b></div>
  <div>Điện đã dùng<b id="sunUse"></b></div>
</div>
<div id="sunScene">
  <section>
    <div class="sunNode" id="nodePV"><span class="nodeLabel"><span class="sunDot"></span>Mặt trời</span><b id="sunPV"></b></div>
    <div class="sunNode" id="nodeGrid"><span class="nodeLabel"><span class="sunDot"></span><span id="sunGridLabel">Lưới điện</span></span><b id="sunGrid"></b></div>
  </section>
  <canvas id="sunModel" aria-label="Nhà 3D có pin trên mái, inverter, pin lưu trữ và dòng năng lượng trực tiếp"></canvas>
  <section>
    <div class="sunNode load" id="nodeLoad"><span class="nodeLabel"><span class="sunDot"></span>Phụ tải</span><b id="sunLoad"></b></div>
    <div class="sunNode" id="nodeBat"><span class="nodeLabel"><span class="sunDot"></span><span id="sunStatus"></span></span><b id="sunBat"></b><div class="socTrack"><div class="socFill" id="sunSocBar"></div></div></div>
  </section>
  <div class="sunTools">
    <button type="button" id="sunLeft" aria-label="Xoay trái">↶</button>
    <button type="button" id="sunMinus" aria-label="Thu nhỏ">−</button>
    <button type="button" id="sunReset">Góc gốc</button>
    <button type="button" id="sunPlus" aria-label="Phóng to">+</button>
    <button type="button" id="sunRight" aria-label="Xoay phải">↷</button>
  </div>
  <div class="sunLegend" aria-hidden="true">
    <span><i style="background:#ffd166"></i>Nắng / PV</span>
    <span><i style="background:#47e8b8"></i>Sạc pin</span>
    <span><i style="background:#ffa36c"></i>Xả pin</span>
    <span><i style="background:#72d6ff"></i>Phụ tải</span>
    <span><i style="background:#60a5fa"></i>Phát dư</span>
    <span><i style="background:#fb7185"></i>Mua lưới</span>
  </div>
</div>
<div class="sunTime">
  <button type="button" id="sunPlay" aria-pressed="false" aria-label="Tự chạy 24 giờ">▶ 24h</button>
  <b id="sunHour"></b>
  <input aria-label="Giờ mô phỏng" type="range" id="sunSlider" min="0" max="95" value="44">
  <span>24 giờ</span>
</div>
<div class="sunLinks">
  <button type="button" data-tab="roofTab">Mái 3D</button>
  <button type="button" data-tab="designTab">MPPT</button>
  <button type="button" data-tab="batTab">Battery Lab</button>
  <button type="button" data-tab="energyTab">Sản lượng</button>
</div>
<p id="sunInfo"></p>
<p>Kéo để xoay, chụm hai ngón để phóng to/thu nhỏ, bấm đúp để về góc gốc. Nhà minh họa lấy công suất từ MPPT. Phụ tải và pin 10 kWh là giả định.</p>
</div>`
document.body.append(main)

const back=document.createElement('button')
back.id='sunBack'
back.type='button'
back.textContent='⌂  Tổng quan năng lượng 3D  ·  V1.2'
document.querySelector('main.wrap').prepend(back)

const canvas=$('sunModel'),ctx=canvas.getContext('2d')
let yaw=.82,pitch=.37,zoom=1,count=8,day=true,hour=11,pv=0,load=1.83,charge=0,grid=0,soc=.5
let rafId=0,lastTs=0,animT=0,playing=false,playAccum=0
let cachedW=0,cachedH=0,cachedDpr=1
let meteors=[]

// Deterministic starfield & drifting clouds (no jitter on resize)
const stars=Array.from({length:44},(_,i)=>({
  x:((i*73+17)%1000)/1000,
  y:((i*41+11)%580)/1000,
  r:.7+(i%3)*.55,
  p:i*1.37
}))
const clouds=[
  {x:.14,y:.18,s:1.05,v:.008},
  {x:.62,y:.13,s:.82,v:.0055},
  {x:.84,y:.26,s:1.18,v:.0068},
  {x:.38,y:.29,s:.68,v:.0045}
]

const fmt=(n,d=2)=>n.toLocaleString('vi-VN',{maximumFractionDigits:d,minimumFractionDigits:d})
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const lerp=(a,b,t)=>a+(b-a)*clamp(t,0,1)
const lerpRGB=(c1,c2,t)=>[Math.round(lerp(c1[0],c2[0],t)),Math.round(lerp(c1[1],c2[1],t)),Math.round(lerp(c1[2],c2[2],t))]
const rgb=(c,a=1)=>`rgba(${c[0]},${c[1]},${c[2]},${a})`

function skyPalette(h){
  if(h<5||h>=20)return{top:[7,13,29],mid:[17,28,56],glow:[54,108,195],glowA:.24,sunA:0,moonA:1,starA:.95,cloudA:0,name:'Ban đêm · dùng pin & lưới'}
  if(h<7){
    const t=(h-5)/2
    return{
      top:lerpRGB([7,13,29],[36,52,102],t),
      mid:lerpRGB([17,28,56],[178,104,98],t),
      glow:lerpRGB([54,108,195],[255,168,94],t),
      glowA:lerp(.24,.4,t),sunA:clamp((h-5.3)/1.4,0,1),moonA:1-t,starA:(1-t)*.8,cloudA:t*.55,
      name:'Bình minh · bắt đầu phát điện'
    }
  }
  if(h<9){
    const t=(h-7)/2
    return{
      top:lerpRGB([36,52,102],[22,68,128],t),
      mid:lerpRGB([178,104,98],[56,120,178],t),
      glow:lerpRGB([255,168,94],[145,212,255],t),
      glowA:.32,sunA:1,moonA:0,starA:0,cloudA:lerp(.55,.85,t),
      name:'Buổi sáng · nắng tăng dần'
    }
  }
  if(h<15.5)return{top:[20,62,118],mid:[44,104,160],glow:[130,204,255],glowA:.3,sunA:1,moonA:0,starA:0,cloudA:.85,name:'Giữa trưa · công suất cao'}
  if(h<18.5){
    const t=(h-15.5)/3
    return{
      top:lerpRGB([20,62,118],[58,36,88],t),
      mid:lerpRGB([44,104,160],[198,96,78],t),
      glow:lerpRGB([130,204,255],[255,152,78],t),
      glowA:lerp(.3,.44,t),sunA:1-t*.15,moonA:clamp((t-.6)/.4,0,.4),starA:clamp((t-.6)/.4,0,.55),cloudA:lerp(.85,.6,t),
      name:'Hoàng hôn · nắng giảm dần'
    }
  }
  const t=(h-18.5)/1.5
  return{
    top:lerpRGB([58,36,88],[7,13,29],t),
    mid:lerpRGB([198,96,78],[17,28,56],t),
    glow:lerpRGB([255,152,78],[54,108,195],t),
    glowA:lerp(.44,.24,t),sunA:1-t,moonA:lerp(.4,1,t),starA:lerp(.55,.95,t),cloudA:(1-t)*.55,
    name:'Buổi tối · chuyển sang pin lưu trữ'
  }
}

function setNodeVal(id,n,u){
  const target=$(id)
  if(!target)return
  const em=document.createElement('em')
  em.textContent=' '+u
  target.textContent=fmt(n)
  target.append(em)
}

function update(){
  count=Math.min(999,Math.max(1,Math.round(+$('countPV').value)||1))
  const watts=Math.max(0,+$('powerPV').value),kw=count*watts/1000,t=+$('sunSlider').value
  let gen=0,use=0,bat=5
  for(let i=0;i<=t;i++){
    const hi=i/4
    hour=hi
    day=hi>=6&&hi<18.5
    pv=Math.min(Math.max(0,+$('acPV').value),kw*.78*Math.max(0,Math.sin((hi-6)*Math.PI/12)))
    load=hi<6?.38:hi<9?1.25:hi<17?1.83:hi<22?2.36:.64
    charge=Math.min(3,(10-bat)*4,Math.max(-3,(1-bat)*4,pv-load))
    grid=load+charge-pv
    if(i<t){bat+=charge/4;gen+=pv/4;use+=load/4}
  }
  soc=clamp(bat/10,0,1)
  const pal=skyPalette(hour)
  main.style.setProperty('--sky-top',rgb(pal.top))
  main.style.setProperty('--sky-mid',rgb(pal.mid))
  main.style.setProperty('--sky-glow',rgb(pal.glow,pal.glowA))
  main.classList.toggle('sunDay',day)
  main.classList.toggle('fxOff',!fxOn)

  setNodeVal('sunPower',kw,'kWp')
  setNodeVal('sunGen',gen,'kWh')
  setNodeVal('sunUse',use,'kWh')
  setNodeVal('sunPV',pv,'kW')
  setNodeVal('sunGrid',Math.abs(grid),'kW')
  setNodeVal('sunLoad',load,'kW')
  setNodeVal('sunBat',Math.abs(charge),'kW')

  const gLabel=$('sunGridLabel')
  const gNode=$('nodeGrid')
  const gVal=$('sunGrid')
  if(grid<-.005){gLabel.textContent='↗ Dư lên lưới';gNode.className='sunNode export';gVal.className='isExport'}
  else if(grid>.005){gLabel.textContent='↙ Mua từ lưới';gNode.className='sunNode import';gVal.className='isImport'}
  else{gLabel.textContent='Lưới điện';gNode.className='sunNode';gVal.className=''}

  $('nodePV').className=pv>.05?'sunNode active':'sunNode'
  const bNode=$('nodeBat'),bVal=$('sunBat'),socBar=$('sunSocBar')
  const batState=charge>.005?'Sạc':charge<-.005?'Xả':'Chờ'
  $('sunStatus').textContent='Pin '+Math.round(soc*100)+'% · '+batState
  bNode.className=charge>.005?'sunNode charge':charge<-.005?'sunNode discharge':soc<=.15?'sunNode low':'sunNode'
  bVal.className=charge<-.005?'isDischarge':soc<=.15?'isLow':''
  socBar.style.width=Math.round(soc*100)+'%'
  socBar.className=soc<.25?'socFill low':'socFill'

  $('sunHour').textContent=String(Math.floor(t/4)).padStart(2,'0')+':'+String(t%4*15).padStart(2,'0')
  $('sunPhase').textContent=pal.name
  $('sunMode').textContent=day?'☾ Buổi tối':'☀ Ban ngày'
  $('sunInfo').textContent=count+' tấm × '+watts+' Wp'+(count>24?' · Nhà minh họa tối đa 24 tấm':'')+' · Ngày nắng mẫu, cho phép phát dư lên lưới.'
  render()
}

function syncCanvasSize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return false
  const dpr=Math.min(2,window.devicePixelRatio||1)
  if(w!==cachedW||h!==cachedH||dpr!==cachedDpr){
    cachedW=w;cachedH=h;cachedDpr=dpr
    canvas.width=Math.round(w*dpr)
    canvas.height=Math.round(h*dpr)
  }
  ctx.setTransform(dpr,0,0,dpr,0,0)
  return true
}

function drawFlow(p1,p2,color,speed,density,reverse=false,arcLift=0){
  if(speed<=.02)return
  const cx=(p1[0]+p2[0])/2
  const cy=(p1[1]+p2[1])/2-arcLift
  const q=(t)=>{
    const u=1-t
    return [u*u*p1[0]+2*u*t*cx+t*t*p2[0],u*u*p1[1]+2*u*t*cy+t*t*p2[1]]
  }
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(p1[0],p1[1])
  ctx.quadraticCurveTo(cx,cy,p2[0],p2[1])
  ctx.strokeStyle=color
  ctx.globalAlpha=.28
  ctx.lineWidth=2.6
  ctx.stroke()

  ctx.globalAlpha=.96
  ctx.shadowBlur=10
  ctx.shadowColor=color
  ctx.fillStyle=color
  const dir=reverse?-1:1
  for(let i=0;i<density;i++){
    const raw=((i/density)+animT*speed*.36*dir)%1
    const t=raw<0?raw+1:raw
    const pt=q(t)
    ctx.beginPath()
    ctx.arc(pt[0],pt[1],3.1,0,Math.PI*2)
    ctx.fill()
    const tt=(t-.045*dir+1)%1
    const tail=q(tt)
    ctx.globalAlpha=.45
    ctx.beginPath()
    ctx.arc(tail[0],tail[1],2,0,Math.PI*2)
    ctx.fill()
    ctx.globalAlpha=.96
  }
  ctx.restore()
}

function drawCloud(x,y,s,alpha){
  ctx.save()
  ctx.globalAlpha=alpha
  ctx.fillStyle='rgba(255,255,255,.78)'
  ctx.beginPath()
  ctx.ellipse(x,y,28*s,10*s,0,0,Math.PI*2)
  ctx.ellipse(x-16*s,y+2*s,16*s,8*s,0,0,Math.PI*2)
  ctx.ellipse(x+17*s,y+3*s,15*s,7.5*s,0,0,Math.PI*2)
  ctx.fill()
  ctx.restore()
}

function render(){
  if(!syncCanvasSize())return
  const w=cachedW,h=cachedH
  ctx.clearRect(0,0,w,h)

  const pal=skyPalette(hour)

  // Stars & occasional shooting star
  if(pal.starA>.02){
    ctx.save()
    for(const st of stars){
      const tw=fxOn?(.45+.55*Math.sin(animT*1.9+st.p)):.8
      ctx.globalAlpha=pal.starA*tw
      ctx.fillStyle='#dceaff'
      ctx.beginPath()
      ctx.arc(st.x*w,st.y*h,st.r,0,Math.PI*2)
      ctx.fill()
    }
    if(fxOn){
      for(const m of meteors){
        ctx.globalAlpha=m.life*pal.starA
        const grad=ctx.createLinearGradient(m.x,m.y,m.x-m.vx*28,m.y-m.vy*28)
        grad.addColorStop(0,'rgba(255,255,255,.95)')
        grad.addColorStop(1,'rgba(170,210,255,0)')
        ctx.strokeStyle=grad
        ctx.lineWidth=1.8
        ctx.beginPath()
        ctx.moveTo(m.x,m.y)
        ctx.lineTo(m.x-m.vx*28,m.y-m.vy*28)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // Sun arc (06:00 -> 18:00)
  let sunPos=null
  if(pal.sunA>.01&&hour>=5&&hour<=19.5){
    const p=clamp((hour-5.5)/13,0,1)
    const sx=w*(.1+p*.8)
    const sy=h*(.52-Math.sin(p*Math.PI)*.38)
    sunPos=[sx,sy]
    ctx.save()
    const halo=ctx.createRadialGradient(sx,sy,4,sx,sy,92)
    halo.addColorStop(0,`rgba(255,232,148,${.58*pal.sunA})`)
    halo.addColorStop(.38,`rgba(255,186,82,${.24*pal.sunA})`)
    halo.addColorStop(1,'rgba(255,160,60,0)')
    ctx.fillStyle=halo
    ctx.beginPath()
    ctx.arc(sx,sy,92,0,Math.PI*2)
    ctx.fill()

    ctx.save()
    ctx.translate(sx,sy)
    ctx.rotate(fxOn?animT*.18:0)
    ctx.strokeStyle=`rgba(255,226,142,${.32*pal.sunA})`
    ctx.lineWidth=2
    for(let i=0;i<10;i++){
      ctx.rotate(Math.PI/5)
      ctx.beginPath()
      ctx.moveTo(23,0)
      ctx.lineTo(34+(i%2)*6,0)
      ctx.stroke()
    }
    ctx.restore()

    ctx.fillStyle=pal.sunA>.6?'#ffe894':'#ffb06b'
    ctx.shadowBlur=22
    ctx.shadowColor='#ffc857'
    ctx.beginPath()
    ctx.arc(sx,sy,17,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
  }

  // Crescent moon at night
  if(pal.moonA>.05){
    const mx=w*.82,my=h*.19
    ctx.save()
    const mg=ctx.createRadialGradient(mx,my,2,mx,my,56)
    mg.addColorStop(0,`rgba(210,228,255,${.28*pal.moonA})`)
    mg.addColorStop(1,'rgba(140,175,240,0)')
    ctx.fillStyle=mg
    ctx.beginPath()
    ctx.arc(mx,my,56,0,Math.PI*2)
    ctx.fill()

    ctx.globalAlpha=pal.moonA
    ctx.fillStyle='#eef4ff'
    ctx.beginPath()
    ctx.arc(mx,my,14,0,Math.PI*2)
    ctx.fill()
    ctx.globalCompositeOperation='destination-out'
    ctx.beginPath()
    ctx.arc(mx+6,my-4,12,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
  }

  // Drifting clouds
  if(pal.cloudA>.05){
    for(const cl of clouds){
      const cx=((cl.x+(fxOn?animT*cl.v:0))%1.2-.1)*w
      drawCloud(cx,cl.y*h,cl.s,pal.cloudA*.28)
    }
  }

  // Soft horizon floor aura
  const floorG=ctx.createRadialGradient(w/2,h*.7,10,w/2,h*.7,Math.min(w,h)*.52)
  floorG.addColorStop(0,day?'rgba(85,180,210,.16)':'rgba(48,92,160,.18)')
  floorG.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=floorG
  ctx.beginPath()
  ctx.ellipse(w/2,h*.72,Math.min(w,h)*.52,h*.18,0,0,Math.PI*2)
  ctx.fill()

  // 3D Isometric projection
  const c=Math.cos(yaw),s=Math.sin(yaw),v=Math.sin(pitch),u=Math.cos(pitch),k=Math.min(w/15.2,h/10.8)*zoom
  const proj=([x,y,z])=>{
    x+=.9;y-=3
    return [w/2+k*(c*x+s*y),h*.56+k*(v*(s*x-c*y)-(z-2.35)*u)]
  }
  const face=(points,color,edge,line=1,glow=0,glowCol='#ffb965')=>{
    const a=points.map(proj)
    ctx.beginPath()
    a.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    if(color){
      ctx.closePath()
      if(Array.isArray(color)){
        const ys=a.map(p=>p[1])
        const g=ctx.createLinearGradient(0,Math.min(...ys),0,Math.max(...ys)+1)
        color.forEach((q,i)=>g.addColorStop(i/(color.length-1),q))
        color=g
      }
      if(glow>0){ctx.shadowBlur=glow;ctx.shadowColor=glowCol}
      ctx.fillStyle=color
      ctx.fill()
      ctx.shadowBlur=0
    }
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=line;ctx.stroke()}
  }
  const box=(x,y,z,X,Y,Z,front,side,top)=>{
    const A=c>0?y:Y,B=s>0?X:x
    face([[x,A,z],[X,A,z],[X,A,Z],[x,A,Z]],front)
    face([[B,y,z],[B,Y,z],[B,Y,Z],[B,y,Z]],side)
    face([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],top)
  }

  // Dynamic soft shadow offset based on sun hour
  const sunShift=day?clamp((hour-12)/6,-1,1)*1.4:0
  const shPts=[[-6.3+sunShift,-1.1,-.42],[4.8+sunShift,-1.1,-.42],[4.8+sunShift,7.5,-.42],[-6.3+sunShift,7.5,-.42]].map(proj)
  ctx.save()
  ctx.fillStyle=day?'rgba(6,16,32,.36)':'rgba(2,6,16,.52)'
  ctx.beginPath()
  shPts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Warm sunset / dawn tint on walls
  const warm=(hour>=5&&hour<8)||(hour>=15.5&&hour<18.8)
  const wall=day?(warm?['#f2dfd2','#b4a5b2']:['#eef2f7','#adc0d6']):['#8a95ae','#4c5670']
  const side=day?(warm?['#c4a6b0','#6d6d89']:['#aac0d6','#627c98']):['#55617c','#313a54']
  const glass=day?(warm?['#f7cb9e','#5d799a']:['#92c9e2','#284e73']):['#ffbd5e','#fff3c4','#f5ac49']
  const lawn=day?(warm?['#4c6c5f','#34524a']:['#446e63','#2e4f4b']):['#243944','#1a2a36']

  // Ground slab + stone path
  box(-6.6,-1.3,-.42,4.7,7.5,0,'#2e3c52','#1e2a3c',lawn)
  face([[-6.6,-1.3,0],[4.7,-1.3,0]],null,'rgba(170,220,210,.22)',1.2)
  for(let i=0;i<5;i++)box(-2.05+i*.9,-1.18,0,-1.22+i*.9,-.12,.06,'#3c4959','#4b576c','#9fb0c0')

  function tree(tx,ty,scale=1){
    const r=.52*scale
    const gp=proj([tx,ty,0])
    ctx.save()
    ctx.fillStyle='rgba(8,18,28,.35)'
    ctx.beginPath()
    ctx.ellipse(gp[0]+3,gp[1]+2,k*.55*scale,k*.26*scale,0,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
    box(tx-.12*scale,ty-.12*scale,0,tx+.12*scale,ty+.12*scale,.62*scale,'#6e4d37','#4d3424','#8a6348')
    const top=[tx,ty,2.15*scale],mid=[tx,ty,1.35*scale]
    const c1=day?['#5cb07c','#2f7a58']:['#2e6a5e','#1e4742']
    const c2=day?['#42946a','#246348']:['#24574e','#173834']
    face([[tx-r,ty-r,.62*scale],[tx+r,ty-r,.62*scale],mid],c1)
    face([[tx+r,ty-r,.62*scale],[tx+r,ty+r,.62*scale],mid],c2)
    face([[tx-r,ty+r,.62*scale],[tx-r,ty-r,.62*scale],mid],c2)
    face([[tx+r,ty+r,.62*scale],[tx-r,ty+r,.62*scale],mid],c1)
    const r2=r*.76
    face([[tx-r2,ty-r2,1.12*scale],[tx+r2,ty-r2,1.12*scale],top],c1)
    face([[tx+r2,ty-r2,1.12*scale],[tx+r2,ty+r2,1.12*scale],top],c2)
    face([[tx-r2,ty+r2,1.12*scale],[tx-r2,ty-r2,1.12*scale],top],c2)
    face([[tx+r2,ty+r2,1.12*scale],[tx-r2,ty+r2,1.12*scale],top],c1)
  }

  function lamp(lx,ly){
    box(lx-.05,ly-.05,0,lx+.05,ly+.05,.92,'#3f4d62','#283447','#7b8da2')
    const glow=!day
    if(glow){
      const lp=proj([lx,ly,1.02])
      ctx.save()
      const lg=ctx.createRadialGradient(lp[0],lp[1],2,lp[0],lp[1],38)
      lg.addColorStop(0,'rgba(255,214,120,.55)')
      lg.addColorStop(1,'rgba(255,190,80,0)')
      ctx.fillStyle=lg
      ctx.beginPath()
      ctx.arc(lp[0],lp[1],38,0,Math.PI*2)
      ctx.fill()
      ctx.restore()
    }
    box(lx-.09,ly-.09,.92,lx+.09,ly+.09,1.12,glow?'#ffe496':'#9fb2c5',glow?'#ffbe57':'#6c8094',glow?'#fff7d6':'#c8d6e4')
  }

  function pole(){
    box(3.88,6.32,0,4.1,6.54,5.75,'#8798aa','#566879','#c2cfd7')
    for(const z of [4.9,5.44]){
      box(3.12,6.25,z,4.85,6.56,z+.11,'#768799','#425066','#9cb1c5')
      for(const x of [3.26,4.66])face([[x,6.4,z+.11],[x+.22,7.4,z-.03],[x+.44,8.4,z+.11]],null,'#8397aa',1.1)
    }
    const topP=proj([3.99,6.43,5.88])
    const pColor=grid<-.005?'#60a5fa':grid>.005?'#fb7185':'#8aa0b8'
    ctx.save()
    ctx.fillStyle=pColor
    if(Math.abs(grid)>.005){ctx.shadowBlur=12;ctx.shadowColor=pColor}
    ctx.beginPath()
    ctx.arc(topP[0],topP[1],3.4,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
  }

  function garage(){
    box(-5.95,.6,0,-2.45,5.6,2.72,wall,side,'#8ea1b8')
    box(-6,.54,2.65,-2.4,5.67,2.86,'#334359','#243550','#b7c8da')
    for(let i=1;i<=3;i++)face([[-5.95,.6+i*1.25,2.87],[-2.45,.6+i*1.25,2.87]],null,'rgba(255,255,255,.16)',.8)
    if(c>0){
      // Paved driveway strip in front of garage
      face([[-5.55,-1.18,.02],[-2.88,-1.18,.02],[-2.88,.58,.02],[-5.55,.58,.02]],'#283446','rgba(200,220,240,.22)',1)
      // Open dark garage interior with warm ceiling strip light
      face([[-5.7,.59,0],[-2.74,.59,0],[-2.74,.59,2.31],[-5.7,.59,2.31]],['#0d1524','#1d2a40'])
      face([[-5.7,.59,0],[-2.74,.59,0],[-2.74,3.1,0],[-5.7,3.1,0]],'#1a2536')
      face([[-5.25,.66,2.24],[-3.15,.66,2.24]],null,'#ffe8a6',3.2,day?8:16,'#ffd36b')

      // Lamborghini parked inside garage (Giallo yellow wedge profile!)
      const carClose=(Math.hypot(taiPos.x-(-4.2),taiPos.y-.05)<1.55)
      const lightsOn=!day||carClose
      // Floor underglow / shadow
      const cg=proj([-4.22,1.12,.04])
      ctx.save()
      ctx.fillStyle='rgba(0,0,0,.55)'
      ctx.beginPath()
      ctx.ellipse(cg[0],cg[1]+2,k*1.08,k*.34,0,0,Math.PI*2)
      ctx.fill()
      if(lightsOn){
        // Headlight beams spilling onto driveway!
        const lb1=proj([-4.82,.55,.22]),lb2=proj([-5.35,-1.18,.04]),lb3=proj([-4.38,-1.18,.04])
        const rb1=proj([-3.62,.55,.22]),rb2=proj([-4.02,-1.18,.04]),rb3=proj([-3.08,-1.18,.04])
        const bg=ctx.createLinearGradient(0,lb1[1],0,lb2[1])
        bg.addColorStop(0,day?'rgba(255,244,185,.34)':'rgba(255,245,195,.62)')
        bg.addColorStop(1,'rgba(255,240,175,0)')
        ctx.fillStyle=bg
        ctx.beginPath();ctx.moveTo(lb1[0],lb1[1]);ctx.lineTo(lb2[0],lb2[1]);ctx.lineTo(lb3[0],lb3[1]);ctx.closePath();ctx.fill()
        ctx.beginPath();ctx.moveTo(rb1[0],rb1[1]);ctx.lineTo(rb2[0],rb2[1]);ctx.lineTo(rb3[0],rb3[1]);ctx.closePath();ctx.fill()
      }
      ctx.restore()

      // Lower chassis & front bumper (facing -Y out of garage)
      const lY=['#ffd426','#e5a400'],lSide=['#d69400','#9e6900'],lTop=['#ffe766','#ffc81f'],lGlass=['#101e33','#29486b']
      // Rear spoiler (carbon black)
      box(-4.92,2.22,.72,-3.52,2.44,.79,'#18212e','#111822','#364659')
      // Main body block (low, wide supercar stance)
      box(-4.98,.58,.15,-3.46,2.38,.52,lY,lSide,lTop)
      // Sloped front hood
      face([[-4.9,.28,.21],[-3.54,.28,.21],[-3.46,.98,.52],[-4.98,.98,.52]],lTop,'#fff099',.7)
      // Front aggressive splitter + air intakes
      face([[-4.96,.25,.14],[-3.48,.25,.14],[-3.48,.28,.24],[-4.96,.28,.24]],'#141c28')
      face([[-4.83,.25,.18],[-4.5,.25,.18],[-4.52,.26,.25],[-4.81,.26,.25]],'#050910')
      face([[-3.94,.25,.18],[-3.61,.25,.18],[-3.63,.26,.25],[-3.92,.26,.25]],'#050910')
      // Side air intake vent
      if(s>0)face([[-3.45,1.28,.24],[-3.45,1.82,.24],[-3.45,1.9,.44],[-3.45,1.38,.44]],'#121a26')
      else face([[-4.99,1.28,.24],[-4.99,1.82,.24],[-4.99,1.9,.44],[-4.99,1.38,.44]],'#121a26')
      // Cabin / low sleek windshield & roof
      face([[-4.76,.8,.51],[-3.68,.8,.51],[-3.76,1.5,.79],[-4.68,1.5,.79]],lGlass,'#6899c4',.8)
      face([[-4.68,1.5,.79],[-3.76,1.5,.79],[-3.7,2.08,.67],[-4.74,2.08,.67]],lTop,'#fff099',.6)
      if(s>0)face([[-3.68,.8,.51],[-3.46,1.02,.52],[-3.5,1.88,.52],[-3.7,2.08,.67],[-3.76,1.5,.79]],lGlass,'#4e7499',.6)
      else face([[-4.76,.8,.51],[-4.98,1.02,.52],[-4.94,1.88,.52],[-4.74,2.08,.67],[-4.68,1.5,.79]],lGlass,'#4e7499',.6)
      // Center badge on hood
      const bdg=proj([-4.22,.56,.37])
      ctx.fillStyle='#151b26';ctx.beginPath();ctx.arc(bdg[0],bdg[1],1.8,0,Math.PI*2);ctx.fill()
      // Wheels & alloy rims
      for(const [wx,wy] of [[-4.98,.78],[-4.98,1.98],[-3.46,.78],[-3.46,1.98]]){
        if((s>0&&wx<-4)||(s<=0&&wx>-4))continue
        const wp=proj([wx,wy,.18])
        ctx.save()
        ctx.fillStyle='#111722'
        ctx.beginPath();ctx.ellipse(wp[0],wp[1],Math.max(3,k*.21),Math.max(2.6,k*.17),0,0,Math.PI*2);ctx.fill()
        ctx.fillStyle='#b8c7d6'
        ctx.beginPath();ctx.ellipse(wp[0],wp[1],Math.max(1.5,k*.11),Math.max(1.3,k*.09),0,0,Math.PI*2);ctx.fill()
        ctx.restore()
      }
      // Iconic Y-shaped LED headlights
      const hlCol=lightsOn?'#fffef0':'#d5e5f5'
      ctx.save()
      if(lightsOn){ctx.shadowBlur=12;ctx.shadowColor='#fff2b0'}
      face([[-4.9,.3,.27],[-4.6,.33,.32]],null,hlCol,lightsOn?2.4:1.6)
      face([[-3.54,.3,.27],[-3.84,.33,.32]],null,hlCol,lightsOn?2.4:1.6)
      ctx.restore()

      // Raised roller door slats at the top (showing open garage!)
      face([[-5.7,.56,1.88],[-2.74,.56,1.88],[-2.74,.56,2.31],[-5.7,.56,2.31]],['#1e293d','#39475e'])
      for(let i=0;i<3;i++)face([[-5.7,.55,1.96+i*.12],[-2.74,.55,1.96+i*.12]],null,'#64748b',.9)
      face([[-5.6,.54,2.4],[-2.85,.54,2.4]],null,day?'#ffe29a':'#ffcf6a',day?2:3.2)
    }else{
      face([[-5.2,5.61,.9],[-3.2,5.61,.9],[-3.2,5.61,2.0],[-5.2,5.61,2.0]],glass,'#2b3d54',1.4,day?0:8)
    }
  }

  // Cute voxel/isometric character + optional mini activity icon
  function drawPerson(px,py,pz,shirt,pants,hair,walkAmp,phase,icon){
    const bob=fxOn?Math.abs(Math.sin(phase))*.045*walkAmp:0
    const swing=fxOn?Math.sin(phase)*.2*walkAmp:0
    // Soft ground shadow
    const sp=proj([px,py,pz])
    ctx.save()
    ctx.fillStyle='rgba(0,0,0,.36)'
    ctx.beginPath()
    ctx.ellipse(sp[0],sp[1]+1,Math.max(4,k*.26),Math.max(2,k*.12),0,0,Math.PI*2)
    ctx.fill()
    ctx.restore()

    // Legs
    box(px-.14,py-.08+swing,pz,px-.02,py+.08+swing,pz+.38,pants,'#1b2434',pants)
    box(px+.02,py-.08-swing,pz,px+.14,py+.08-swing,pz+.38,pants,'#1b2434',pants)
    // Torso
    box(px-.16,py-.1,pz+.38+bob,px+.16,py+.1,pz+.78+bob,shirt,'#9eb2c7',shirt)
    // Arms
    box(px-.24,py-.07-swing,pz+.46+bob,px-.16,py+.07-swing,pz+.74+bob,'#f1c49d','#d9a77e','#f5d0ad')
    box(px+.16,py-.07+swing,pz+.46+bob,px+.24,py+.07+swing,pz+.74+bob,'#f1c49d','#d9a77e','#f5d0ad')
    // Head & hair
    box(px-.14,py-.11,pz+.78+bob,px+.14,py+.11,pz+1.06+bob,'#f2c59c','#d8a57c','#f6d5b2')
    box(px-.15,py-.12,pz+.98+bob,px+.15,py+.12,pz+1.12+bob,hair,'#111622',hair)
    // Tiny eyes facing front
    if(c>0){
      const e1=proj([px-.055,py-.115,pz+.92+bob]),e2=proj([px+.055,py-.115,pz+.92+bob])
      ctx.fillStyle='#192231'
      ctx.fillRect(e1[0]-1,e1[1]-1,2,2.4)
      ctx.fillRect(e2[0]-1,e2[1]-1,2,2.4)
    }

    // Crisp vector activity bubble above head
    if(icon){
      const bp=proj([px,py,pz+1.52+bob+(fxOn?Math.sin(animT*3.6)*.06:0)])
      ctx.save()
      ctx.fillStyle='rgba(12,22,40,.84)'
      ctx.strokeStyle=icon==='car'?'#ffd426':icon==='ac'?'#7ce6ff':icon==='pv'?'#52f0ad':'#9be0ff'
      ctx.lineWidth=1.4
      ctx.beginPath()
      ctx.arc(bp[0],bp[1],Math.max(7.5,k*.24),0,Math.PI*2)
      ctx.fill();ctx.stroke()
      ctx.translate(bp[0],bp[1])
      if(icon==='car'){
        ctx.fillStyle='#ffd426'
        ctx.fillRect(-4.5,-1,9,3.5);ctx.beginPath();ctx.moveTo(-3,-1);ctx.lineTo(-1.2,-3.5);ctx.lineTo(1.8,-3.5);ctx.lineTo(3.2,-1);ctx.fill()
      }else if(icon==='ac'){
        ctx.strokeStyle='#7ce6ff';ctx.lineWidth=1.4
        for(let a=0;a<3;a++){ctx.save();ctx.rotate(a*Math.PI/3);ctx.beginPath();ctx.moveTo(-4,0);ctx.lineTo(4,0);ctx.stroke();ctx.restore()}
      }else if(icon==='fan'){
        ctx.strokeStyle='#9be0ff';ctx.lineWidth=1.4
        ctx.rotate(fxOn?animT*7:0)
        for(let a=0;a<3;a++){ctx.save();ctx.rotate(a*Math.PI*2/3);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(4,0);ctx.stroke();ctx.restore()}
      }else if(icon==='pv'){
        ctx.fillStyle='#52f0ad'
        ctx.beginPath();ctx.moveTo(1,-4.5);ctx.lineTo(-3,.5);ctx.lineTo(0,.5);ctx.lineTo(-1,4.5);ctx.lineTo(3,-.5);ctx.lineTo(0,-.5);ctx.closePath();ctx.fill()
      }
      ctx.restore()
    }
  }

  // Appliance schedules tied to simulation hour & load
  const acOn=hour>=9&&hour<22&&load>=1.2
  const fanOn=hour>=6.5&&hour<23
  const tvOn=!day||hour>=17.5

  // Character 1 (Tài): loops out front door -> inspects Lambo -> checks inverter/AC -> back in!
  const loopT=(fxOn?(animT*.042+.36):.40)%1
  let taiPos={x:-.9,y:-.55,walk:1,icon:null}
  if(loopT<.16){
    const u=loopT/.16;taiPos={x:lerp(-.9,-.9,u),y:lerp(.05,-.62,u),walk:1,icon:null}
  }else if(loopT<.34){
    const u=(loopT-.16)/.18;taiPos={x:lerp(-.9,-4.1,u),y:-.62,walk:1,icon:'car'}
  }else if(loopT<.50){
    taiPos={x:-4.1,y:-.52,walk:0,icon:'car'}
  }else if(loopT<.74){
    const u=(loopT-.50)/.24;taiPos={x:lerp(-4.1,3.35,u),y:lerp(-.52,-.35,u),walk:1,icon:null}
  }else if(loopT<.88){
    taiPos={x:3.35,y:lerp(-.35,2.2,Math.min(1,(loopT-.74)/.08)),walk:(loopT-.74)<.08?1:0,icon:acOn?'ac':'pv'}
  }else{
    const u=(loopT-.88)/.12;taiPos={x:lerp(3.35,-.9,u),y:lerp(2.2,.05,u),walk:1,icon:null}
  }

  // Character 2 (inside living room visible through glass!)
  const roomT=(fxOn?(animT*.055+.55):.52)%1
  const inX=roomT<.35?lerp(-1.5,.2,roomT/.35):roomT<.7?lerp(.2,1.2,(roomT-.35)/.35):lerp(1.2,-1.5,(roomT-.7)/.3)
  const inIcon=inX<-.5&&acOn?'ac':Math.abs(inX)<.65&&fanOn?'fan':null

  const far=s*5-c*3.4<0
  if(far)pole()
  if(s>0){tree(-5.2,-.45,.95);garage()}
  else{tree(3.85,.1,.88);lamp(3.15,-.45)}

  // Main house body
  const Y=c>0?0:6,X=s>0?2.5:-2.5
  face([[-2.5,Y,0],[2.5,Y,0],[2.5,Y,3.35],[0,Y,5.65],[-2.5,Y,3.35]],wall)
  face([[X,0,0],[X,6,0],[X,6,3.35],[X,0,3.35]],side)

  // Draw indoor interior behind front glass when facing front (Y===0)!
  if(c>0){
    // Dark cozy room backing behind lower front windows so appliances & person pop!
    face([[-2.18,.04,.19],[2.18,.04,.19],[2.18,.04,2.62],[-2.18,.04,2.62]],day?'#19324a':'#342c28')
    // Indoor TV on right wall
    box(1.18,.12,.68,1.98,.2,1.25,'#0e1522','#1b2535','#2c3a4f')
    if(tvOn){
      const flicker=fxOn?(.7+.3*Math.sin(animT*5.2)):.85
      face([[1.22,.11,.72],[1.94,.11,.72],[1.94,.11,1.2],[1.22,.11,1.2]],`rgba(105,195,255,${flicker})`,null,0,8,'#60a5fa')
    }
    // Standing fan in living room center (animated spinning blades!)
    const fanBase=proj([.05,.24,.22]),fanHead=proj([.05,.24,1.16])
    ctx.save()
    ctx.strokeStyle='#c7d6e6';ctx.lineWidth=2.2
    ctx.beginPath();ctx.moveTo(fanBase[0],fanBase[1]);ctx.lineTo(fanHead[0],fanHead[1]);ctx.stroke()
    ctx.fillStyle='#dce9f5'
    ctx.beginPath();ctx.ellipse(fanBase[0],fanBase[1],5.5,2.4,0,0,Math.PI*2);ctx.fill()
    // Fan cage
    ctx.fillStyle='rgba(20,40,65,.55)'
    ctx.strokeStyle=fanOn?'#9ce6ff':'#8da2b8'
    ctx.lineWidth=1.5
    ctx.beginPath();ctx.arc(fanHead[0],fanHead[1],Math.max(6.5,k*.26),0,Math.PI*2);ctx.fill();ctx.stroke()
    // 3 spinning blades
    ctx.save();ctx.translate(fanHead[0],fanHead[1]);ctx.rotate(fxOn&&fanOn?animT*11:.4)
    ctx.fillStyle=fanOn?'#e0f7ff':'#9ab0c4'
    for(let b=0;b<3;b++){ctx.rotate(Math.PI*2/3);ctx.beginPath();ctx.ellipse(Math.max(3,k*.12),0,Math.max(3,k*.12),2.1,0,0,Math.PI*2);ctx.fill()}
    ctx.restore()
    if(fanOn&&fxOn){
      // Soft airflow ripples from fan
      for(let wv=0;wv<2;wv++){
        const off=((animT*1.6+wv*.5)%1)
        ctx.strokeStyle=`rgba(145,230,255,${(1-off)*.55})`
        ctx.lineWidth=1.4
        ctx.beginPath();ctx.arc(fanHead[0]+off*14,fanHead[1]+off*4,5+off*4,-.5,.5);ctx.stroke()
      }
    }
    ctx.restore()

    // Indoor AC wall unit on upper-left window + cool air waves!
    box(-1.95,.1,2.08,-.98,.26,2.4,'#f0f5fa','#cbd8e6','#ffffff')
    face([[-1.88,.09,2.14],[-1.05,.09,2.14]],null,acOn?'#5ce1ff':'#889bb0',1.8)
    if(acOn){
      ctx.save()
      for(let i=0;i<3;i++){
        const phase=(fxOn?animT*1.9:0)+i*.85
        const drop=(phase%1)*14
        const p=proj([-1.72+i*.27,.08,2.06])
        ctx.strokeStyle=`rgba(124,230,255,${fxOn?(1-(phase%1))*.8:.55})`
        ctx.lineWidth=1.8
        ctx.beginPath()
        ctx.moveTo(p[0],p[1]+drop)
        ctx.quadraticCurveTo(p[0]+4,p[1]+drop+6,p[0]-2,p[1]+drop+11)
        ctx.stroke()
      }
      ctx.restore()
    }

    // Person walking inside the living room
    drawPerson(inX,.24,.2,'#36bfa0','#243247','#3a2b25',1,animT*7,inIcon)
  }

  // Gable windows (semi-transparent on lower front so interior shows clearly!)
  const glassLower=c>0?(day?(warm?['rgba(247,203,158,.26)','rgba(93,121,154,.3)']:['rgba(146,201,226,.22)','rgba(40,78,115,.28)']):['rgba(255,189,94,.28)','rgba(255,243,196,.24)','rgba(245,172,73,.28)']):glass
  for(let i=0;i<3;i++){
    const a=-2.16+i*1.48,b=a+1.36
    for(const row of [0,1]){
      const z=row?2.77:.19
      const top=x=>row?5.19-.92*Math.abs(x):2.62
      const pts=[[a,Y,z],[b,Y,z],[b,Y,top(b)]]
      if(row&&a<0&&b>0)pts.push([0,Y,5.19])
      pts.push([a,Y,top(a)])
      face(pts,row===0&&c>0?glassLower:glass,'#30445b',1.6,(day||row===0&&c>0)?0:11,'#ffbe63')
    }
  }

  // Side windows + AC outdoor unit + Inverter + Battery unit
  if(s>0){
    for(const y of [.55,1.94])face([[X,y,.35],[X,y+1.18,.35],[X,y+1.18,2.74],[X,y,2.74]],glass,'#2f415a',2,day?0:9,'#ffbe63')
    // AC outdoor condenser unit with spinning fan!
    box(X,1.95,.62,2.87,2.82,1.28,'#cfdbe8','#edf2f7','#fff')
    const acFan=proj([2.88,2.34,.95])
    ctx.save()
    ctx.fillStyle='#243347'
    ctx.beginPath();ctx.ellipse(acFan[0],acFan[1],Math.max(4,k*.17),Math.max(4.5,k*.19),0,0,Math.PI*2);ctx.fill()
    ctx.translate(acFan[0],acFan[1]);ctx.rotate(fxOn&&acOn?animT*12:.5)
    ctx.strokeStyle=acOn?'#8ee8ff':'#7c8fa3';ctx.lineWidth=1.7
    for(let b=0;b<3;b++){ctx.rotate(Math.PI*2/3);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.max(3.5,k*.14),0);ctx.stroke()}
    ctx.restore()
    if(acOn&&fxOn){
      const puff=((animT*1.4)%1)
      ctx.save()
      ctx.strokeStyle=`rgba(190,235,255,${(1-puff)*.45})`
      ctx.lineWidth=1.5
      ctx.beginPath();ctx.arc(acFan[0]+6+puff*10,acFan[1]+puff*2,4+puff*4,-.6,.6);ctx.stroke()
      ctx.restore()
    }

    face([[X,4.34,3.35],[X,4.34,.55],[X,5.95,.55]],null,pv>.05?'#ffd166':'#8999aa',2.2)
    box(X,3.87,1.58,2.79,4.83,2.56,'#a3b4cb','#e8f0f6','#fff')
    const invCol=pv>.05?'#3be8b0':Math.abs(charge)>.05?'#64d8ff':'#70859c'
    ctx.save()
    if(pv>.05||Math.abs(charge)>.05){
      const pulse=fxOn?(.7+.3*Math.sin(animT*4)):1
      ctx.shadowBlur=12*pulse
      ctx.shadowColor=invCol
    }
    ctx.strokeStyle=invCol
    ctx.lineWidth=3.2
    const i1=proj([2.81,4.1,1.82]),i2=proj([2.81,4.55,1.82])
    ctx.beginPath();ctx.moveTo(i1[0],i1[1]);ctx.lineTo(i2[0],i2[1]);ctx.stroke()
    ctx.restore()

    box(X,3.86,0,2.91,4.87,1.28,'#5a687e','#1f3147','#bcd1e4')
    const lit=Math.round(soc*7)
    const chgIdx=fxOn?Math.floor(animT*3.5)%7:-1
    for(let i=0;i<7;i++){
      let col='#48586c'
      if(i<lit)col=soc<.25?'#ff8b66':'#52f0ad'
      if(fxOn&&charge>.05&&i===Math.min(6,lit+(chgIdx%2)))col='#a7ffe2'
      face([[2.92,4,.15+i*.15],[2.92,4.73,.15+i*.15]],null,col,Math.max(1.4,k*.095))
    }
  }else{
    for(const y of [1.0,3.1])face([[X,y,.7],[X,y+1.4,.7],[X,y+1.4,2.45],[X,y,2.45]],glass,'#2e4159',1.8,day?0:8,'#ffbe63')
  }

  // Roof planes + Solar array (with active shimmer!)
  let panelCenter=null
  for(const sign of (s>0?[-1,1]:[1,-1])){
    const roof=(r,y,z=0)=>[sign*r,y,5.88-.92*r+z]
    const roofCol=day?(warm?['#b6a5b2','#68627a']:['#a5b6ca','#576982']):['#6e7d98','#39465e']
    face([roof(0,-.32),roof(2.85,-.32),roof(2.85,6.32),roof(0,6.32)],roofCol,'#c2d0df',1)
    const showPanels=!(sign<0||.92*s*u+v<=0)
    if(!showPanels){
      for(let i=1;i<6;i++){
        const yy=-.32+i*1.106
        face([roof(.1,yy,.01),roof(2.75,yy,.01)],null,'rgba(255,255,255,.15)',.9)
      }
      if(sign<0){
        face([roof(.65,1.7,.03),roof(1.75,1.7,.03),roof(1.75,3.2,.03),roof(.65,3.2,.03)],glass,'#9eb2c7',1.3,day?0:9,'#ffbe63')
      }
    }
    face([roof(0,Y?6.32:-.32),roof(2.85,Y?6.32:-.32)],null,'#dce7f2',Math.max(2,k*.12))
    if(!showPanels)continue

    const n=Math.min(24,count),cols=Math.ceil(Math.sqrt(2*n)),rows=Math.ceil(n/cols)
    panelCenter=proj(roof(1.38,3.0,.09))
    for(let i=0;i<n;i++){
      const a=.25+2.28*Math.floor(i/cols)/rows,b=a+2.28/rows-.046
      const l=.12+5.76*(i%cols)/cols,r=l+5.76/cols-.046
      const pt=(x,y)=>roof(x,y,.055)
      const glint=fxOn&&pv>.1?Math.max(0,Math.sin(animT*2.2-(i%cols)*.65-Math.floor(i/cols)*.45)):0
      const pTop=glint>.72?'#2c7cc4':'#184a7d'
      face([pt(a,l),pt(a,r),pt(b,r),pt(b,l)],['#0a203b',pTop,'#0c2a4e'],glint>.72?'#e8f6ff':'#b8d8f8',.95)
      for(let j=1;j<4;j++){
        const t=a+(b-a)*j/4,q=l+(r-l)*j/4
        face([pt(t,l),pt(t,r)],null,'#73a4cc',.42)
        face([pt(a,q),pt(b,q)],null,'#5a89b3',.42)
      }
    }
  }

  if(s<=0){garage();tree(-5.2,-.45,.95)}
  else{tree(3.85,.1,.88);lamp(3.15,-.45)}
  lamp(-2.8,-.6)
  // Draw Tài walking around outside (yard, Lamborghini, inverter/AC!)
  if(c>0||taiPos.x>2.6||taiPos.y<-.1){
    drawPerson(taiPos.x,taiPos.y,0,'#f4f7fc','#243550','#1a202c',taiPos.walk,animT*8,taiPos.icon)
  }
  if(!far)pole()

  // Animated energy flow beams
  if(fxOn){
    const invPt=proj([2.8,4.35,2.08])
    const batPt=proj([2.85,4.35,.68])
    const homePt=proj([X>0?2.5:0,1.2,1.6])
    const polePt=proj([3.95,6.35,5.15])
    if(pv>.05){
      const sp=clamp(pv/4,.5,2.2)
      if(sunPos&&panelCenter)drawFlow(sunPos,panelCenter,'#ffd166',sp*.75,3,false,16)
      if(panelCenter)drawFlow(panelCenter,invPt,'#ffbc42',sp,3,false,10)
    }
    if(charge>.03)drawFlow(invPt,batPt,'#47e8b8',clamp(charge/2.2,.45,2),2,false,0)
    else if(charge<-.03)drawFlow(batPt,invPt,'#ffa36c',clamp(-charge/2.2,.45,2),2,false,0)
    if(load>.05)drawFlow(invPt,homePt,'#72d6ff',clamp(load/2,.4,1.8),2,false,14)
    if(grid<-.02)drawFlow(invPt,polePt,'#60a5fa',clamp(-grid/2.5,.45,2),3,false,28)
    else if(grid>.02)drawFlow(polePt,invPt,'#fb7185',clamp(grid/2.5,.45,2),3,false,28)
  }
}

function tick(ts){
  if(main.hidden||!document.body.classList.contains('sunOpen')||document.hidden){rafId=0;return}
  if(!lastTs)lastTs=ts
  const dt=Math.min(.06,(ts-lastTs)/1000)
  lastTs=ts
  animT+=dt

  if(fxOn&&(hour<5.2||hour>=19.8)&&meteors.length<1&&Math.random()<dt*.18){
    meteors.push({x:Math.random()*cachedW*.7+cachedW*.15,y:Math.random()*cachedH*.2+18,vx:3.6,vy:1.4,life:1})
  }
  for(const m of meteors){m.x+=m.vx*dt*60;m.y+=m.vy*dt*60;m.life-=dt*1.1}
  meteors=meteors.filter(m=>m.life>0)

  if(playing){
    playAccum+=dt*5.5
    if(playAccum>=1){
      const step=Math.floor(playAccum)
      playAccum-=step
      const slider=$('sunSlider')
      slider.value=String((Number(slider.value)+step)%96)
      update()
    }
  }
  render()
  if(fxOn||playing)rafId=requestAnimationFrame(tick)
  else rafId=0
}

function startLoop(){
  if(!rafId&&(fxOn||playing)&&!main.hidden&&document.body.classList.contains('sunOpen')){
    lastTs=0
    rafId=requestAnimationFrame(tick)
  }
}

function stopLoop(){
  if(rafId){cancelAnimationFrame(rafId);rafId=0}
}

function setPlay(on){
  playing=on
  const btn=$('sunPlay')
  btn.setAttribute('aria-pressed',String(on))
  btn.textContent=on?'❚❚ Dừng':'▶ 24h'
  if(on)startLoop()
  else if(!fxOn)stopLoop()
}

function show(on,tab){
  document.body.classList.toggle('sunOpen',on)
  main.hidden=!on
  if(on){
    $('sunName').textContent=$('pTitle').textContent||'Nhà của Tài'
    update()
    startLoop()
  }else{
    setPlay(false)
    stopLoop()
    if(tab)$(tab).click()
  }
  window.scrollTo(0,0)
}

back.onclick=()=>show(true)
$('sunGo').onclick=()=>show(false,'projectTab')
for(const b of main.querySelectorAll('[data-tab]'))b.onclick=()=>show(false,b.dataset.tab)

$('sunFx').onclick=()=>{
  fxOn=!fxOn
  $('sunFx').setAttribute('aria-pressed',String(fxOn))
  main.classList.toggle('fxOff',!fxOn)
  try{localStorage.setItem(FX_KEY,fxOn?'on':'off')}catch{}
  if(fxOn)startLoop()
  else if(!playing){stopLoop();render()}
}
$('sunPlay').onclick=()=>setPlay(!playing)

const fingers=new Map()
const ptXY=e=>({x:e.clientX??e.x,y:e.clientY??e.y})
const dist=()=>{const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
function move(a=0,b=0,f=1){
  yaw+=a
  pitch=Math.max(.16,Math.min(1.18,pitch+b))
  zoom=Math.max(.65,Math.min(2.25,zoom*f))
  render()
}
canvas.onpointerdown=e=>{
  if(fingers.size<2){canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,ptXY(e))}
}
canvas.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old)return
  const cur=ptXY(e)
  const d=fingers.size===2?dist():0
  fingers.set(e.pointerId,cur)
  if(d)move(0,0,dist()/d)
  else move((cur.x-old.x)*.012,(cur.y-old.y)*.007)
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
canvas.ondblclick=()=>{yaw=.82;pitch=.37;zoom=1;render()}

$('sunLeft').onclick=()=>move(-.35)
$('sunRight').onclick=()=>move(.35)
$('sunPlus').onclick=()=>move(0,0,1.17)
$('sunMinus').onclick=()=>move(0,0,.85)
$('sunReset').onclick=()=>{yaw=.82;pitch=.37;zoom=1;render()}
$('sunMode').onclick=()=>{$('sunSlider').value=day?'79':'44';update()}
$('sunSlider').oninput=update
window.addEventListener('resize',render)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLoop();else startLoop()})

const deepKwp=Number(new URLSearchParams(location.search).get('kwp'))
if(Number.isFinite(deepKwp)&&deepKwp>0)show(false,'energyTab')
else show(true)
})()
