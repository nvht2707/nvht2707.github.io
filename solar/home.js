(()=>{
const $=id=>document.getElementById(id)
const main=document.createElement('div')
main.id='sunHome'
main.innerHTML=`<div class="sunInner"><div class="sunBar"><strong><i>☀</i> TÀI SOLAR <small>V1.2</small></strong><button id="sunGo">Dự án ↗</button></div>
<div class="sunTitle"><div><small>MÔ PHỎNG · NHÀ Ở</small><h1 id="sunName"></h1></div><button id="sunMode">☾ Buổi tối</button></div>
<div class="sunStats"><div>Hệ pin<b id="sunPower"></b></div><div>Điện đã phát<b id="sunGen"></b></div><div>Điện đã dùng<b id="sunUse"></b></div></div>
<div id="sunScene"><section><div>☀ Mặt trời<b id="sunPV"></b></div><div id="sunGridLabel">Lưới điện<b id="sunGrid"></b></div></section>
<canvas id="sunModel" aria-label="Nhà 3D có pin trên mái, inverter, pin lưu trữ và lưới điện"></canvas>
<section><div>⌂ Phụ tải<b id="sunLoad"></b></div><div><span id="sunStatus"></span><b id="sunBat"></b></div></section>
<div class="sunTools"><button id="sunLeft" aria-label="Xoay trái">↶</button><button id="sunMinus" aria-label="Thu nhỏ">−</button><button id="sunReset">Góc gốc</button><button id="sunPlus" aria-label="Phóng to">+</button><button id="sunRight" aria-label="Xoay phải">↷</button></div></div>
<div class="sunTime"><b id="sunHour"></b><input aria-label="Giờ mô phỏng" type="range" id="sunSlider" min="0" max="95" value="44"><span>24 giờ</span></div>
<div class="sunLinks"><button data-tab="roofTab">Mái 3D</button><button data-tab="designTab">MPPT</button><button data-tab="batTab">Battery Lab</button><button data-tab="energyTab">Sản lượng</button></div>
<p id="sunInfo"></p><p>Vuốt để xoay, chụm hai ngón để thu nhỏ. Nhà minh họa dùng công suất từ MPPT. Phụ tải và pin 10 kWh là giả định, chưa kết nối thiết bị thực.</p></div>`
document.body.append(main)
let back=document.createElement('button');back.id='sunBack';back.textContent='⌂  Tổng quan năng lượng  ·  V1.2';document.querySelector('main.wrap').prepend(back)
function show(on,tab){
 document.body.classList.toggle('sunOpen',on);main.hidden=!on
 if(on){$('sunName').textContent=$('pTitle').textContent||'Nhà của Tài';update()}
 else if(tab)$(tab).click()
 window.scrollTo(0,0)
}
back.onclick=()=>show(true)
$('sunGo').onclick=()=>show(false,'projectTab')
for(let b of main.querySelectorAll('[data-tab]'))b.onclick=()=>show(false,b.dataset.tab)
const canvas=$('sunModel'),ctx=canvas.getContext('2d')
let yaw=.82,pitch=.37,zoom=1,count=8,day=true,pv=0,soc=.5
const fmt=(n,d=2)=>n.toLocaleString('vi-VN',{maximumFractionDigits:d,minimumFractionDigits:d})
function update(){
 count=Math.min(999,Math.max(1,Math.round(+$('countPV').value)||1))
 let watts=Math.max(0,+$('powerPV').value),kw=count*watts/1000,t=+$('sunSlider').value,gen=0,use=0,bat=5,load,charge,grid
 for(let i=0;i<=t;i++){
  let h=i/4;day=h>=6&&h<18
  pv=Math.min(Math.max(0,+$('acPV').value),kw*.78*Math.max(0,Math.sin((h-6)*Math.PI/12)))
  load=h<6?.38:h<9?1.25:h<17?1.83:h<22?2.36:.64
  charge=Math.min(3,(10-bat)*4,Math.max(-3,(1-bat)*4,pv-load))
  grid=load+charge-pv
  if(i<t){bat+=charge/4;gen+=pv/4;use+=load/4}
 }
 soc=bat/10
 let val=(id,n,u)=>$(id).innerHTML=fmt(n)+' <em>'+u+'</em>'
 val('sunPower',kw,'kWp');val('sunGen',gen,'kWh');val('sunUse',use,'kWh');val('sunPV',pv,'kW');val('sunGrid',Math.abs(grid),'kW');val('sunLoad',load,'kW');val('sunBat',Math.abs(charge),'kW')
 $('sunGridLabel').firstChild.nodeValue=grid<-.005?'↗ Dư lên lưới':grid>.005?'↙ Mua từ lưới':'◇ Lưới điện'
 $('sunStatus').textContent='Pin '+Math.round(soc*100)+'% · '+(charge>.005?'Sạc':charge<-.005?'Xả':'Chờ')
 $('sunHour').textContent=String(Math.floor(t/4)).padStart(2,'0')+':'+String(t%4*15).padStart(2,'0')
 $('sunMode').textContent=day?'☾ Buổi tối':'☀ Ban ngày'
 $('sunInfo').textContent=count+' tấm × '+watts+' Wp'+(count>24?' · Nhà minh họa tối đa 24 tấm':'')+' · Ngày nắng mẫu, cho phép phát dư lên lưới.'
 main.classList.toggle('sunDay',day);render()
}
function render(){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 let d=Math.min(2,devicePixelRatio||1);canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d)
 let c=Math.cos(yaw),s=Math.sin(yaw),v=Math.sin(pitch),u=Math.cos(pitch),k=Math.min(w/15,h/10.5)*zoom
 function proj([x,y,z]){x+=1;y-=3;return [w/2+k*(c*x+s*y),h*.52+k*(v*(s*x-c*y)-(z-2.35)*u)]}
 function face(points,color,edge,line=1,glow=0){
  let a=points.map(proj);ctx.beginPath();a.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  if(color){ctx.closePath();if(Array.isArray(color)){let ys=a.map(p=>p[1]),g=ctx.createLinearGradient(0,Math.min(...ys),0,Math.max(...ys)+1);color.forEach((q,i)=>g.addColorStop(i/(color.length-1),q));color=g}
   ctx.shadowBlur=glow;ctx.shadowColor='#ffb965';ctx.fillStyle=color;ctx.fill();ctx.shadowBlur=0}
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=line;ctx.stroke()}
 }
 function box(x,y,z,X,Y,Z,front,side,top){
  let A=c>0?y:Y,B=s>0?X:x
  face([[x,A,z],[X,A,z],[X,A,Z],[x,A,Z]],front)
  face([[B,y,z],[B,Y,z],[B,Y,Z],[B,y,Z]],side)
  face([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],top)
 }
 const wall=day?['#e6e8ee','#a7b6cc']:['#8993aa','#515b74'],side=day?['#a7b9cd','#657e98']:['#555f78','#343e58'],glass=day?['#87bbd2','#254463']:['#f9bc61','#fff0be','#f8b55c']
 let lawn=day?'#435e62':'#273849'
 box(-6.5,-1.25,-.4,4.6,7.4,0,'#37455a','#263143',lawn)
 for(let i=0;i<5;i++)box(-2+i*.89,-1.18,0,-1.19+i*.89,-.13,.055,'#394452','#444e62','#8996a4')
 function pole(){
  box(3.9,6.35,0,4.08,6.53,5.7,'#8294a5','#556777','#bac6cd')
  for(let z of [4.9,5.42]){box(3.13,6.27,z,4.83,6.55,z+.1,'#718192','#435066','#96abbf')
  for(let x of [3.25,4.65])face([[x,6.4,z+.1],[x+.22,7.4,z-.03],[x+.44,8.4,z+.1]],null,'#758697',1)}
 }
 function garage(){
  box(-5.95,.6,0,-2.45,5.6,2.72,wall,side,'#94a4b9')
  box(-6,.54,2.65,-2.4,5.67,2.85,'#344257','#273854','#afbed0')
  if(c>0){face([[-5.7,.58,0],[-2.74,.58,0],[-2.74,.58,2.31],[-5.7,.58,2.31]],['#162032','#343e50'])
  for(let i=1;i<=10;i++)face([[-5.7,.57,i*.21],[-2.74,.57,i*.21]],null,'#586277',.7)
  face([[-5.6,.55,2.39],[-2.85,.55,2.39]],null,'#ffda8b',2)}
 }
 let far=s*5-c*3.4<0;if(far)pole();if(s>0)garage()
 let Y=c>0?0:6,X=s>0?2.5:-2.5
 face([[-2.5,Y,0],[2.5,Y,0],[2.5,Y,3.35],[0,Y,5.65],[-2.5,Y,3.35]],wall)
 face([[X,0,0],[X,6,0],[X,6,3.35],[X,0,3.35]],side)
 for(let i=0;i<3;i++){
  let a=-2.16+i*1.48,b=a+1.36
  for(let row of [0,1]){
   let z=row?2.77:.19,top=x=>row?5.19-.92*Math.abs(x):2.62
   let pts=[[a,Y,z],[b,Y,z],[b,Y,top(b)]]
   if(row&&a<0&&b>0)pts.push([0,Y,5.19])
   pts.push([a,Y,top(a)]);face(pts,glass,'#33465c',1.6,day?0:10)
  }
 }
 if(s>0){
  for(let y of [.55,1.94])face([[X,y,.35],[X,y+1.18,.35],[X,y+1.18,2.74],[X,y,2.74]],glass,'#31425b',2,day?0:8)
  face([[X,4.34,3.35],[X,4.34,.55],[X,5.95,.55]],null,pv>0?'#ffcc59':'#8f9dac',2)
  box(X,3.87,1.58,2.79,4.83,2.56,'#99a9c2','#e2ebf1','#fff')
  face([[2.8,4.12,1.8],[2.8,4.5,1.8]],null,'#10caa5',3)
  box(X,3.86,0,2.91,4.87,1.28,'#586479','#22344a','#b5cadd')
  for(let i=0;i<7;i++)face([[2.92,4,.15+i*.15],[2.92,4.73,.15+i*.15]],null,i<Math.round(soc*7)?'#59e9a4':'#556477',Math.max(1,k*.095))
 }
 for(let sign of (s>0?[-1,1]:[1,-1])){
  let roof=(r,y,z=0)=>[sign*r,y,5.88-.92*r+z]
  face([roof(0,-.32),roof(2.85,-.32),roof(2.85,6.32),roof(0,6.32)],['#98a6bb','#53647c'],'#b7c4d5',1)
  face([roof(0,Y?6.32:-.32),roof(2.85,Y?6.32:-.32)],null,'#d4dfea',Math.max(2,k*.12))
  if(sign<0||.92*s*u+v<=0)continue
  let n=Math.min(24,count),cols=Math.ceil(Math.sqrt(2*n)),rows=Math.ceil(n/cols)
  for(let i=0;i<n;i++){
   let a=.25+2.28*Math.floor(i/cols)/rows,b=a+2.28/rows-.046,l=.12+5.76*(i%cols)/cols,r=l+5.76/cols-.046
   let pt=(x,y)=>roof(x,y,.055)
   face([pt(a,l),pt(a,r),pt(b,r),pt(b,l)],['#0b223e','#174677','#0c2a4d'],'#c5e1fc',.95)
   for(let j=1;j<5;j++){let t=a+(b-a)*j/5,q=l+(r-l)*j/5;face([pt(t,l),pt(t,r)],null,'#76a4c8',.48);face([pt(a,q),pt(b,q)],null,'#608ab4',.48)}
  }
 }
 if(s<=0)garage();if(!far)pole()
}
const fingers=new Map(),dist=()=>{let [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
function move(a=0,b=0,f=1){yaw+=a;pitch=Math.max(.16,Math.min(1.18,pitch+b));zoom=Math.max(.65,Math.min(2.25,zoom*f));render()}
canvas.onpointerdown=e=>{if(fingers.size<2){canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)}}
canvas.onpointermove=e=>{let old=fingers.get(e.pointerId);if(!old)return;let d=fingers.size===2?dist():0;fingers.set(e.pointerId,e);if(d)move(0,0,dist()/d);else move((e.x-old.x)*.012,(e.y-old.y)*.007)}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
$('sunLeft').onclick=()=>move(-.35);$('sunRight').onclick=()=>move(.35)
$('sunPlus').onclick=()=>move(0,0,1.17);$('sunMinus').onclick=()=>move(0,0,.85)
$('sunReset').onclick=()=>{yaw=.82;pitch=.37;zoom=1;render()}
$('sunMode').onclick=()=>{$('sunSlider').value=day?79:44;update()}
$('sunSlider').oninput=update
window.addEventListener('resize',render)
show(true)
})()