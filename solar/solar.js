
const bridge10={}

const $=id=>document.getElementById(id),fmt=(n,d=2)=>n.toLocaleString('vi-VN',{maximumFractionDigits:d}),put=(id,s)=>$(id).textContent=s;
const fields=[
['modules','n','Số tấm',8,1,999,'tấm',1],['modules','w','Mỗi tấm',620,1,1500,'Wp',1],
['setup','ac','Công suất inverter',6,.1,2000,'kW'],['setup','sun','Giờ nắng đỉnh (PSH)',4.5,0,10,'h/ngày',.1],['setup','pr','Hiệu suất hệ thống (PR)',80,0,100,'%',1],
['cost','own','Tỷ lệ tự dùng',70,0,100,'%',1],['cost','rate','Giá điện tránh mua',3500,0,50000,'đ/kWh'],['cost','inv','Tổng vốn đầu tư',55,.01,100000,'triệu đ']]
const key='tai-pv-energy-02';let saved={},month=0,cash=false,rows=[];
try{saved=JSON.parse(localStorage.getItem(key))||{};if(saved.n)put('notice','Đã mở mẫu đã lưu')}catch{}
for(const [group,id,name,v,min,max,u,step] of fields){
const range=['sun','pr','own'].includes(id)
$(group).insertAdjacentHTML('beforeend','<label for="'+id+'">'+(range?'<div class="row">'+name+'<output id="o'+id+'"></output></div>':name)+(range?'':'<div class="entry">')+'<input required id="'+id+'" type="'+(range?'range':'number')+'" min="'+min+'" max="'+max+'" step="'+(step||'any')+'">'+(range?'':'<span>'+u+'</span></div>')+'</label>')
$(id).value=saved[id]??v}
const radCity=[141.9,176.8,186.1,168.6,129.1,103.5,103.5,111.6,103.5,116.3,119.8,121]
const radPlaces=[[10.8231,106.6297],[21.0285,105.8542],[16.0544,108.2022],[12.2388,109.1967],[10.0452,105.7469],[11.5643,108.9886]]
const radDays=y=>[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31],sumR=a=>a.reduce((x,y)=>x+y,0)
let activeR='city',lastR=null,job=0
function validR(r){return r&&Number.isInteger(r.year)&&r.year>=2000&&r.year<=2099&&[r.lat,r.lon,r.tilt,r.az].every(Number.isFinite)&&Math.abs(r.lat)<=90&&Math.abs(r.lon)<=180&&r.tilt>=0&&r.tilt<=90&&Math.abs(r.az)<=180&&Array.isArray(r.months)&&r.months.length===12&&r.months.every(n=>Number.isFinite(n)&&n>=0&&n<=1000)}
try{let obj=JSON.parse(localStorage.getItem('tai-rad05'));if(validR(obj?.last))lastR=obj.last;if(obj?.mode==='net'&&lastR)activeR='net';if(obj?.mode==='hand')activeR='hand'}catch{}
function irradiance(sun){
let net=activeR==='net',days=radDays(net?lastR.year:2025),h=net?lastR.months:activeR==='city'?radCity:days.map(n=>n*sun)
return {days,h,avg:sumR(h)/sumR(days)}}
function radSource(){
if(activeR==='hand')return 'PSH nhập tay · 365 ngày'
if(activeR==='city')return 'TP.HCM · Công báo 2012'
let r=lastR
return 'Open-Meteo / ERA5 · '+r.year+' · '+r.lat+'°, '+r.lon+'° · nghiêng '+r.tilt+'° · phương vị '+r.az+'° (Nam = 0°, Đông = −90°)'+(r.file?' · JSON nhập tay, góc và hướng do bạn xác nhận':'')}
function displayR(v){
let {days,h,avg}=irradiance(v.sun),manual=activeR==='hand',city=activeR==='city'
$('sun').closest('label').hidden=!manual;$('storedSolar').hidden=!lastR
for(let [id,cond] of [['citySolar',city],['handSolar',manual],['storedSolar',activeR==='net']])$(id).setAttribute('aria-pressed',cond)
put('solarBadge',city?'Dữ liệu tham khảo':manual?'Giá trị cố định':'Dữ liệu lịch sử')
put('totalRad',fmt(sumR(h),1)+' kWh/m²/năm');put('avgRad','≈ '+fmt(avg,3)+' giờ nắng đỉnh/ngày')
put('sourceRad','Đang dùng '+radSource()+(city?'. Dùng bức xạ tổng của thành phố làm xấp xỉ, chưa hiệu chỉnh độ nghiêng và hướng mái.':manual?'. Thay đổi thanh PSH trong Thông số hệ thống.':'. Tổng bức xạ trên mặt phẳng nghiêng, '+sumR(days)+' ngày.'))
$('radBody').innerHTML=h.map((z,i)=>'<tr><td>'+(i+1)+'</td><td>'+days[i]+'</td><td>'+fmt(z,2)+'</td><td>'+fmt(z/days[i],3)+'</td></tr>').join('')
put('radNote',manual?'Các tháng chỉ khác số ngày. Chọn cột để xem chi tiết.':'Chọn cột để xem bức xạ và sản lượng từng tháng. Nguồn đang dùng · '+radSource())
}
function radParse(raw,c,file=false){
let dates=raw?.hourly?.time,arr=raw?.hourly?.global_tilted_irradiance,len=sumR(radDays(c.year))*24,months=Array(12).fill(0)
if(raw?.utc_offset_seconds!==25200||raw?.hourly_units?.global_tilted_irradiance!=='W/m²'||!Array.isArray(arr)||!Array.isArray(dates)||dates.length!==len||arr.length!==len)throw Error('Cần đủ '+len+' giá trị giờ, đơn vị W/m², UTC+7.')
if(!Number.isFinite(raw.latitude)||!Number.isFinite(raw.longitude)||Math.abs(raw.latitude-c.lat)>.51||Math.abs(raw.longitude-c.lon)>.51)throw Error('Tọa độ dữ liệu không khớp với vị trí đã chọn.')
let start=Date.UTC(c.year,0,1)
for(let j=0;j<len;j++){let time=new Date(start+j*3600000)
if(dates[j]!==time.toISOString().slice(0,16)||!Number.isFinite(arr[j])||arr[j]<0)throw Error('Sai năm, thiếu giờ hoặc giá trị bức xạ không hợp lệ.')
months[time.getUTCMonth()]+=arr[j]/1000}
let r={...c,months,file};if(!validR(r)||sumR(months)<=0)throw Error('Bức xạ nằm ngoài phạm vi kiểm tra.');return r}
function initR(){
let end=Math.min(2099,new Date().getFullYear()-1)
for(let y=end;y>=2000;y--)$('sYear').add(new Option(y,y))
const cfg=()=>({lat:+$('sLat').value,lon:+$('sLon').value,year:+$('sYear').value,tilt:+$('sTilt').value,az:+$('sAz').value})
function url(c){return 'https://archive-api.open-meteo.com/v1/archive?'+new URLSearchParams({latitude:c.lat,longitude:c.lon,start_date:c.year+'-01-01',end_date:c.year+'-12-31',models:'era5',hourly:'global_tilted_irradiance',tilt:c.tilt,azimuth:c.az,timezone:'Asia/Ho_Chi_Minh'})}
function note(msg,err=false){put('solarMsg',msg);$('solarMsg').className=err?'err':''}
function cancel(){job++;$('sLoad').disabled=false;put('sLoad','Tải dữ liệu năm')}
function adjust(){cancel();let invalid=!!$('solarNet').querySelector('input:invalid')
$('sLoad').disabled=$('sFile').disabled=invalid
if(invalid)$('sRaw').removeAttribute('href');else $('sRaw').href=url(cfg())
note(invalid?'Kiểm tra tọa độ và độ nghiêng.':'Chưa áp dụng thông số mới. Nguồn đang dùng hiển thị bên dưới.',invalid)}
function storeR(){try{localStorage.setItem('tai-rad05',JSON.stringify({mode:activeR,last:lastR}));return true}catch{return false}}
function choose(m,info=''){cancel();activeR=m;bridge10.dirty?.();displayR(inputs());render();let success=storeR();note(info+(success?'':' Trình duyệt chặn lưu ngoại tuyến.'),!success)}
bridge10.cancelRad=()=>panel(false)
function panel(open){$('solarNet').hidden=!open;$('onlineSolar').setAttribute('aria-expanded',open);if(open)adjust();else{cancel();note('')}}
$('onlineSolar').onclick=()=>panel($('solarNet').hidden)
$('citySolar').onclick=()=>{panel(false);choose('city')}
$('storedSolar').onclick=()=>{panel(false);choose('net')}
$('handSolar').onclick=()=>{panel(false);choose('hand')}
$('sPlace').onchange=()=>{let loc=radPlaces[$('sPlace').selectedIndex];if(loc){$('sLat').value=loc[0];$('sLon').value=loc[1]}adjust()}
for(let id of ['sLat','sLon','sYear','sTilt','sAz'])$(id).oninput=()=>{if(id==='sLat'||id==='sLon')$('sPlace').selectedIndex=6;adjust()}
async function get(file){
if($('solarNet').querySelector('input:invalid'))return adjust()
let c=cfg(),token=++job,ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000)
$('sLoad').disabled=true;put('sLoad','Đang đọc…');note('Đang kiểm tra dữ liệu của cả năm.')
try{
let raw
if(file){if(file.size>5000000)throw Error('Tệp quá lớn.');raw=JSON.parse(await file.text())}
else{let res=await fetch(url(c),{signal:ctrl.signal,credentials:'omit'});if(!res.ok)throw Error('Open-Meteo trả mã '+res.status+'.');raw=await res.json()}
if(token!==job)return
lastR=radParse(raw,c,!!file);choose('net','Đã áp dụng đủ 12 tháng.')
}catch(e){if(token===job)note((e.name==='AbortError'?'Hết thời gian tải.':e instanceof TypeError?'Không kết nối được Open-Meteo.':e instanceof SyntaxError?'Tệp không phải JSON hợp lệ.':e.message)+' Vẫn giữ nguồn cũ. Có thể nhập JSON hoặc dùng bản TP.HCM.',true)}
finally{clearTimeout(timer);if(token===job)cancel()}}
$('sLoad').onclick=()=>get(null);$('sFile').onclick=()=>$('sJson').click()
$('sJson').onchange=()=>{let file=$('sJson').files[0];if(file)get(file);$('sJson').value=''}
$('sRaw').href=url(cfg())
$('sun').addEventListener('change',()=>{if(activeR==='hand')try{localStorage.setItem('tai-rad-sun',String($('sun').value))}catch{}})
try{if(activeR==='hand'&&localStorage.getItem('tai-rad-sun')!==null)$('sun').value=localStorage.getItem('tai-rad-sun')}catch{}
$('energyTab').click()
}
function calc({n,w,ac,sun,pr,own,rate,inv}){
let {h,days,avg}=irradiance(sun),kw=n*w/1000,y=kw*sumR(h)*pr/100,d=y/sumR(days),self=y*own/100,m=self*rate/1e6
return {kw,d,y,self,m,pay:m?inv/m:null,ratio:kw/ac,months:h.map(z=>{let e=kw*z*pr/100,a=e*own/100;return [e,a,e-a,a*rate]})}}
function inputs(){return Object.fromEntries(fields.map(([,id])=>[id,+$(id).value]))}
function render(){
 displayR(inputs())
let bad=fields.find(([,id])=>!$(id).validity.valid)
$('error').hidden=!bad;$('results').hidden=$('save').disabled=$('pdf').disabled=!!bad
if(bad){put('error',bad[2]+' cần nhập từ '+fmt(bad[4])+' đến '+fmt(bad[5])+(bad[7]===1?' (số nguyên).':'.'));return}
let v=inputs(),{kw,d,y,self,m,pay,ratio,months}=calc(v);rows=months;
for(let [,id,,, , ,u] of fields)if($('o'+id))put('o'+id,fmt(v[id])+' '+u)
put('annual',fmt(y,1));put('daily',fmt(d)+' kWh/ngày');put('capacity',fmt(kw,3)+' kWp  ·  '+v.n+' × '+v.w+' Wp')
put('use',fmt(self,1));put('money',fmt(m,3));put('years',pay===null?'Không hoàn vốn':fmt(pay,2))
$('math').innerHTML=[['Công suất DC',v.n+' × '+v.w+' ÷ 1.000 = '+fmt(kw,3)+' kWp'],['Tỷ lệ DC/AC',fmt(kw,3)+' ÷ '+fmt(v.ac,3)+' ≈ '+fmt(ratio,3)],['Điện trung bình / ngày',fmt(kw,3)+' × '+fmt(irradiance(v.sun).avg,4)+' × '+v.pr+'% ≈ '+fmt(d,3)+' kWh'],['Điện dư mỗi năm',fmt(y-self,1)+' kWh'],['Tiền giảm mỗi năm',fmt(self,2)+' × '+fmt(v.rate)+' ≈ '+fmt(m*1e6,0)+' đ'],['Hoàn vốn đơn giản',pay===null?'Không có khoản tiết kiệm':fmt(v.inv)+' triệu ÷ '+fmt(m,4)+' triệu/năm ≈ '+fmt(pay)+' năm']].map(([l,r])=>'<div class="row line"><span>'+l+'</span><b>'+r+'</b></div>').join('')
chart()}
function point(i){month=i;let [e,a,b,c]=rows[i];put('point','Tháng '+(i+1)+' · '+fmt(irradiance(inputs().sun).h[i])+' kWh/m² · '+(cash?'Giảm '+fmt(c,0)+' đ tiền điện':fmt(e,1)+' kWh  ·  Tự dùng '+fmt(a,1)+'  ·  Dư '+fmt(b,1)) );Array.from($('plot').children).forEach((el,j)=>{el.classList.toggle('active',j===i);el.setAttribute('aria-pressed',j===i)})}
function chart(){
$('energy').setAttribute('aria-pressed',!cash);$('cash').setAttribute('aria-pressed',cash)
$('legend').innerHTML='<span><i></i>'+(cash?'Tiết kiệm (đồng)</span>':'Tự dùng (kWh)</span><span><i class="gold"></i>Điện dư (kWh)</span>')
let max=Math.max(...rows.map(r=>r[cash?3:0]))||1
$('plot').replaceChildren()
rows.forEach(([e,a,b,c],i)=>{let el=document.createElement('button');el.className='bar';el.style.height=(cash?c:e)*94/max+'%';el.title='Tháng '+(i+1)+' · '+(cash?fmt(c,0)+' đ':fmt(e,1)+' kWh');el.setAttribute('aria-label',el.title);el.innerHTML='<i style="height:'+(cash?100:e?a/e*100:0)+'%"></i><span>'+(i+1)+'</span>';el.onclick=()=>point(i);$('plot').append(el)});point(month)}
$('form').oninput=()=>{put('notice','');render()};$('form').onsubmit=e=>e.preventDefault()
$('energy').onclick=()=>{cash=false;chart()};$('cash').onclick=()=>{cash=true;chart()}
$('save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(inputs()));put('notice','Đã lưu trên trình duyệt này')}catch{put('notice','Trình duyệt đang chặn lưu dữ liệu')}}
$('reset').onclick=()=>{fields.forEach(([,id,,v])=>$(id).value=v);month=0;cash=false;render();put('notice','Đã đặt lại. Bấm Lưu mẫu để ghi đè.')}
$('pdf').onclick=()=>window.print()
$('csv').onclick=()=>{let a=document.createElement('a');const outBlob11=new Blob(['\uFEFFNguồn;Tháng;Bức xạ (kWh/m²);Điện phát (kWh);Tự dùng (kWh);Điện dư (kWh);Tiết kiệm (đ)\r\n'+rows.map((r,i)=>[radSource(),i+1,irradiance(inputs().sun).h[i].toFixed(4).replace('.',','),...r.map(n=>n.toFixed(3).replace('.',','))].join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});a.download='Tai-Solar-12-thang.csv';offer11(a,outBlob11)}
const spec=[
['systemPV','countPV','Tổng số tấm',8,1,999,'tấm'],['systemPV','powerPV','Công suất tấm',620,1,1500,'Wp'],
['modulePV','voc','Voc',52,1,200,'V'],['modulePV','vmp','Vmp',43.6,1,200,'V'],['modulePV','isc','Isc',15.1,.01,100,'A'],['modulePV','imp','Imp',14.22,.01,100,'A'],
['modulePV','bv','βVoc',-.25,-1,0,'%/°C'],['modulePV','bm','βVmp',-.3,-1,0,'%/°C'],
['tempPV','cold','Thấp nhất',10,-80,100,'°C'],['tempPV','hot','Cao nhất',70,-80,120,'°C'],
['inverterPV','acPV','Công suất AC',6,.1,2000,'kW'],['inverterPV','maxV','DC tối đa',600,1,2000,'V'],
['inverterPV','lo','MPPT min',120,1,2000,'V'],['inverterPV','hi','MPPT max',550,1,2000,'V'],
['inverterPV','imax','Imp tối đa',16,.1,500,'A'],['inverterPV','smax','Isc tối đa',25,.1,600,'A'],
['inverterPV','total','Số MPPT',2,1,8,''],['inverterPV','ports','Chuỗi / MPPT tối đa',2,1,12,''],
['inverterPV','k','Hệ số Isc',1,1,3,'lần']]
const intIds=['countPV','powerPV','total','ports']
let pvSaved={},pvKey='tai-pv-design-02'
try{pvSaved=JSON.parse(localStorage.getItem(pvKey))||{}}catch{}
function field(group,id,title,value,min,max,unit,step){
let label=document.createElement('label');label.htmlFor=id;label.innerHTML=title+'<div class="entry"><input type="number" required id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"><span>'+unit+'</span></div>';$(group).append(label);$(id).value=value}
for(let [g,id,t,v,l,h,u] of spec)field(g,id,t,pvSaved[id]??({countPV:saved.n,powerPV:saved.w,acPV:saved.ac}[id]??v),l,h,u,intIds.includes(id)?1:'any')
function tracks(q=[]){
let n=+$('total').value;if(!Number.isInteger(n)||n<1||n>8)return;
$('tracks').innerHTML=''
for(let i=0;i<n;i++){
$('tracks').insertAdjacentHTML('beforeend','<div class="mppt"><b>MPPT '+(i+1)+'</b><div class="pair" id="tr'+i+'"></div></div>')
field('tr'+i,'s'+i,'Tấm nối tiếp (S)',q[i]?.[0]??4,1,999,'tấm',1)
field('tr'+i,'p'+i,'Chuỗi song song (P)',q[i]?.[1]??(i<2?1:0),0,12,'chuỗi',1)
}}
tracks(pvSaved.q)
function readPV(){
let v=Object.fromEntries(spec.map(([,id])=>[id,+$(id).value]))
v.q=Array.from($('tracks').children,(_,i)=>[+$('s'+i).value,+$('p'+i).value]);return v}
function design(v){
let {voc,vmp,bv,bm,cold,hot,lo,hi,maxV,imax,smax,imp,isc,k,ports,countPV,total}=v
let adj=(u,b,t)=>u*(1+b*(t-25)/100)
let oc=adj(voc,bv,cold),low=adj(vmp,bm,hot),high=adj(vmp,bm,cold)
let min=Math.ceil(lo/low-1e-10),max=Math.floor(Math.min(maxV/oc,hi/high)+1e-10),np=Math.floor(Math.min(imax/imp,smax/(isc*k),ports)+1e-10)
let used=0,hard=false,warn=false
let results=v.q.map(([s,p],i)=>{
if(!p)return null;used+=s*p
let tests=[
['Voc lạnh',s*oc,maxV,'V',false,true],
['Vmp nóng',s*low,lo,'V',true,false],
['Vmp lạnh',s*high,hi,'V',false,false],
['Imp tại STC',p*imp,imax,'A',false,false],
['Isc × k',p*isc*k,smax,'A',false,true],
['Số chuỗi',p,ports,'',false,true]]
for(let a of tests){a[6]=a[4]?a[1]+1e-8>=a[2]:a[1]<=a[2]+1e-8;if(!a[6]){if(a[5])hard=true;else warn=true}}
return {i,s,p,tests}})
let options=[]
for(let active=Number.isInteger(total)&&total<=8?total:0;active>=1;active--){
for(let p=1;p<=Math.min(12,np);p++){
let m=active*p,s=Math.floor(countPV/m),extra=countPV/p-s*active
if(countPV%p||s<min||Math.ceil(countPV/m)>max)continue
options.push(Array.from({length:total},(_,i)=>[s+(i<extra?1:0),i<active?p:0]))
}}
return {oc,low,high,min,max,np,used,hard,warn,results,options}}
function showPV(){
let v=readPV(),bad=spec.find(([,id])=>!$(id).validity.valid),msg=''
if(bad)msg=bad[2]+' cần nằm trong khoảng '+bad[4]+' đến '+bad[5]+(intIds.includes(bad[1])?' và là số nguyên.':'.')
else if(v.cold>v.hot)msg='Nhiệt độ thấp nhất phải nhỏ hơn hoặc bằng nhiệt độ cao nhất.'
else if(v.vmp>=v.voc||v.imp>=v.isc)msg='Kiểm tra lại datasheet. Cần Vmp < Voc và Imp < Isc.'
else if(v.lo>=v.hi||v.hi>v.maxV)msg='Cần MPPT min < MPPT max ≤ DC tối đa.'
else if(v.q.length!==v.total||$('tracks').querySelector('input:invalid'))msg='Nhập số nguyên cho mỗi MPPT. S từ 1 đến 999, P từ 0 đến 12.'
$('badpv').hidden=!msg;put('badpv',msg);$('summaryPV').hidden=$('analysisPV').hidden=$('pick').disabled=!!msg
$('match').innerHTML=$('suggest').innerHTML='';if(msg)return false
let {oc,low,high,min,max,np,used,hard,warn,results,options}=design(v)
let mismatch=Math.abs(v.powerPV-v.vmp*v.imp)/v.powerPV>.02
let ok=!hard&&!warn&&used===v.countPV&&!mismatch
$('summaryPV').innerHTML='<small>GIỚI HẠN ƯỚC TÍNH · '+fmt(v.countPV*v.powerPV/1000,3)+' kWp · DC/AC '+fmt(v.countPV*v.powerPV/1000/v.acPV)+'</small><strong>'+(min<=max?min+'–'+max+' tấm nối tiếp / chuỗi':'Không có dải điện áp phù hợp')+'</strong><p>Tối đa '+np+' chuỗi song song / MPPT theo dòng và số đầu vào.</p>'
let issues=[]
if(used!==v.countPV)issues.push('Đã phân bổ '+used+'/'+v.countPV+' tấm. '+(used<v.countPV?'Còn thiếu ':'Dư ')+Math.abs(used-v.countPV)+' tấm.')
if(hard)issues.push('Vượt giới hạn DC, Isc hoặc số chuỗi. Xem dòng đỏ bên dưới.')
if(warn)issues.push('Ngoài dải MPPT hoặc vượt dòng làm việc.')
if(mismatch)issues.push('Vmp × Imp = '+fmt(v.vmp*v.imp)+' W, lệch hơn 2% so với Wp. Kiểm tra thông số mẫu.')
$('match').innerHTML='<div class="flag '+(ok?'':hard?'fail':'warn')+'">'+(ok?'Đã phân bổ '+used+'/'+used+' tấm · Trong các giới hạn đã nhập.':issues.join(' '))+'</div>'
$('pick').disabled=!options.length
$('suggest').innerHTML=options.length?'<div class="guide"></div>':'<p>Không tìm thấy cách chia đều số chuỗi giữa các MPPT đang dùng. Hãy kiểm tra giới hạn hoặc thử chia thủ công.</p>'
options.slice(0,4).forEach(q=>{let b=document.createElement('button');b.textContent=q.filter(a=>a[1]).map(([s,p])=>s+'S'+p+'P').join(' + ');b.onclick=()=>{tracks(q);showPV()};$('suggest').firstChild.append(b)})
$('pick').onclick=()=>{if(options.length){tracks(options[0]);showPV()}}
let diagram='',cards=''
for(let x of results.filter(Boolean)){
let {i,s,p,tests}=x
let strip='<div class="series">'+'<span class="pvcell"></span>'.repeat(Math.min(s,12))+(s>12?' … ':'')+'<span class="leadwire"></span></div>'
diagram+='<div class="track"><div class="wire"><small>'+s+'S × '+p+'P · '+s*p+' tấm</small>'+strip.repeat(Math.min(p,3))+(p>3?'<small>+ '+(p-3)+' chuỗi</small>':'')+'</div><div class="inverter">MPPT '+(i+1)+'</div></div>'
cards+='<article class="panel"><div class="row"><h2>MPPT '+(i+1)+' · '+s+'S'+p+'P</h2><b>'+fmt(s*p*v.powerPV/1000,3)+' kWp</b></div><p>STC · Voc '+fmt(s*v.voc)+' V · Vmp '+fmt(s*v.vmp)+' V · Isc '+fmt(p*v.isc)+' A · Imp '+fmt(p*v.imp)+' A</p>'+tests.map(([name,value,limit,u,lower,critical,pass])=>'<div class="tableline"><span>'+name+'<small>'+(lower?'Tối thiểu ':'Tối đa ')+fmt(limit,4)+' '+u+'</small></span><b class="'+(pass?'oktext':'alerttext')+'">'+fmt(value,4)+' '+u+'<small>'+(pass?'Trong giới hạn':lower?'Dưới ngưỡng':'Vượt ngưỡng')+'</small></b></div>').join('')+'</article>'
}
$('analysisPV').innerHTML='<article class="panel"><h2>Sơ đồ nguyên lý DC</h2><div class="diagram">'+(diagram||'Chưa sử dụng MPPT nào')+'</div><p>Mỗi hàng biểu diễn một chuỗi. Sơ đồ rút gọn khi có hơn 12 tấm hoặc 3 chuỗi mỗi MPPT. Không dùng để thi công.</p></article>'+cards+'<article class="panel"><h2>Kiểm tra từng bước</h2><p>Voc lạnh = '+v.voc+' × [1 + ('+v.bv+'/100) × ('+v.cold+' − 25)] = '+fmt(oc,4)+' V/tấm.</p><p>Vmp nóng = '+fmt(low,4)+' V/tấm · Vmp lạnh = '+fmt(high,4)+' V/tấm.</p><p>S tối thiểu = ⌈'+v.lo+' / '+fmt(low,4)+'⌉ = '+min+'.</p><p>S tối đa = ⌊min('+v.maxV+' / '+fmt(oc,4)+' ; '+v.hi+' / '+fmt(high,4)+')⌋ = '+max+'.</p><p>P tối đa = ⌊min('+v.ports+' ; '+v.imax+' / '+v.imp+' ; '+v.smax+' / ('+v.isc+' × '+v.k+'))⌋ = '+np+'.</p><p>⌈ ⌉ làm tròn lên, ⌊ ⌋ làm tròn xuống. Phép tính dùng số chưa làm tròn.</p></article>'
return true}

function syncPV(){
for(let [a,b] of [['countPV','n'],['powerPV','w'],['acPV','ac']])$(b).value=$(a).value
render();showPV();put('notice','')}
$('pvform').onsubmit=e=>e.preventDefault()
$('pvform').oninput=e=>{if(e.target.id==='total')tracks(readPV().q);syncPV()}
$('tracks').oninput=()=>{showPV();put('notice','')}
$('form').addEventListener('input',()=>{for(let [a,b] of [['countPV','n'],['powerPV','w'],['acPV','ac']])$(a).value=$(b).value;showPV()})
function clearAll(){
fields.forEach(([,id,,v])=>$(id).value=v);spec.forEach(([,id,,v])=>$(id).value=v);tracks();month=0;cash=false;syncPV();put('notice','Đã đặt lại cả hai mục. Bấm Lưu mẫu để ghi đè.')}
$('clearPV').onclick=$('reset').onclick=clearAll
$('save').onclick=()=>{if(!showPV()){put('notice','Kiểm tra thông số chuỗi trước khi lưu.');return}try{localStorage.setItem(pvKey,JSON.stringify(readPV()));localStorage.setItem(key,JSON.stringify(inputs()));put('notice','Đã lưu hai mục PV trên trình duyệt này')}catch{put('notice','Trình duyệt đang chặn lưu dữ liệu')}}
function tabPV(first){
$('designer').hidden=!first;$('oldPV').hidden=first;$('designTab').setAttribute('aria-pressed',first);$('energyTab').setAttribute('aria-pressed',!first)
$('leadPV').textContent=first?'Bản 1.0.1 · Kiểm tra sơ bộ cấu hình DC · Dữ liệu mẫu':'Bản 1.0.1 · Hòa lưới không lưu trữ · Sản lượng lý thuyết chưa xét cảnh báo MPPT'
}
$('designTab').onclick=()=>tabPV(true);$('energyTab').onclick=()=>tabPV(false)
syncPV();tabPV(true)
const sizes=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400,500,630]
const defsW=[['wTop','wU','Điện áp',174.4,1,2000,'V'],['wTop','wP','Công suất tác dụng',2.479968,.000001,5000,'kW'],['wAC','wPF','cosφ trễ',.95,.01,1,''],['wAC','wX','Điện kháng X',.08,0,10,'Ω/km'],['wPair','wL','Chiều dài một chiều',30,.01,100000,'m'],['wLimit','wD','Mục tiêu sụt áp',2,.01,20,'%']]
for(const f of defsW)field(...f,'any')
$('wPair').className=''
$('wSize').innerHTML=sizes.map(s=>'<option value="'+s+'">'+fmt(s)+'</option>').join('')
$('wSize').value='4'
const wireIds=['wMode','wSize','wMetal',...defsW.map(f=>f[1])]
function getWire(){return Object.fromEntries(wireIds.map(id=>[id,$(id).value]))}
function wireCalc({wMode:m,wU:u,wP:p,wPF:pf,wX:x,wL:l,wSize:s,wD:d},metal){
let dc=m==='dc',three=m==='three',c=dc?1:+pf,sin=Math.sqrt(1-c*c),a=three?Math.sqrt(3):1,b=three?Math.sqrt(3):2,n=three?3:2,L=l/1000,I=p*1000/(a*u*c),rho=metal==='cu'?23.7:37.6,X=dc?0:+x
let drop=size=>b*I*L*(rho/size*c+X*sin)
let R=rho/s,du=drop(s),pct=100*du/u,loss=n*I*I*R*L,min=sizes.find(z=>drop(z)*100/u<=+d+1e-10)
return {I,R,du,pct,loss,min,ok:pct<=+d+1e-10,c,sin,L,n,rho,X,three,dc}}
function fw(n){return n>0&&n<.0001?'<0,0001':fmt(n,4)}
function importMenu(){
let dc=$('wMode').value==='dc'
$('wImport').innerHTML=''
let select=document.createElement('select');select.setAttribute('aria-label','Nguồn dữ liệu mẫu')
select.add(new Option(dc?'Nhập tay hoặc lấy từ MPPT':'Nhập tay hoặc lấy từ inverter',''))
if(dc)readPV().q.forEach(([s,p],i)=>{if(p>0){select.add(new Option('MPPT '+(i+1)+' · Một chuỗi',i+'-1'));if(p>1)select.add(new Option('MPPT '+(i+1)+' · Tổng '+p+' chuỗi',i+'-'+p))}})
else select.add(new Option('Lấy công suất AC đã nhập','ac'))
$('wImport').append(select)
select.onchange=()=>{
if(!select.value)return
if(!dc){if(!$('acPV').validity.valid){put('origin','Kiểm tra công suất inverter.');return}
$('wP').value=$('acPV').value;put('origin','Đã chép công suất AC danh định. Kiểm tra lại điện áp và cosφ.')}
else{
if(!showPV()){put('origin','Hãy sửa thông số ở mục Chuỗi pin & MPPT.');return}
let v=readPV(),[i,p]=select.value.split('-').map(Number),U=v.q[i][0]*v.vmp
$('wU').value=+U.toFixed(8);$('wP').value=+(U*p*v.imp/1000).toFixed(10)
put('origin','Đã chép '+select.selectedOptions[0].text+' tại STC theo Vmp và Imp. Kiểm tra cảnh báo MPPT riêng.')}
select.value='';put('saveNote','');wireRender()}
}
function wireRender(){
let v=getWire(),dc=v.wMode==='dc'
$('wAC').hidden=dc
$('wU').closest('label').firstChild.nodeValue=v.wMode==='three'?'Điện áp dây–dây':'Điện áp '+(dc?'DC':'một pha')
let bad=defsW.find(([g,id])=>!(dc&&g==='wAC')&&!$(id).validity.valid)
$('wErr').hidden=!bad;$('wOut').hidden=$('wSave').disabled=!!bad
if(!$('wire').hidden)$('pdf').disabled=!!bad
if(bad){put('wErr',bad[2]+' cần nằm trong khoảng '+bad[4]+' đến '+bad[5]+' '+bad[6]+'.');return}
let r=wireCalc(v,v.wMetal),{I,R,du,pct,loss,min,ok,c,sin,L,n,rho,X,three}=r
let mode=$('wMode').selectedOptions[0].text
put('wTitle',mode+' · '+$('wMetal').selectedOptions[0].text+' · '+fmt(+v.wSize)+' mm²')
put('wDrop',fw(pct)+'% sụt áp');put('wVolt','ΔU ≈ '+fw(du)+' V trên tuyến '+fmt(+v.wL)+' m')
let max=Math.max(pct*1.15,v.wD*1.5);$('fillW').style.width=pct/max*100+'%';$('fillW').style.background=ok?'#6ee5ca':'#ffc059';$('markW').style.left=v.wD/max*100+'%';put('maxW',fmt(max,3)+'%');put('wTarget','Mục tiêu '+fmt(+v.wD,4)+'%')
put('wAmp',fw(I));put('wLoss',fw(loss));put('wMin',min?fmt(min):'—')
$('wStatus').className='flag '+(ok?'':'warn')
put('wStatus',(ok?'Trong mục tiêu sụt áp.':'Vượt mục tiêu sụt áp.')+(!min?' Không có cỡ thỏa trong danh sách.':'')+(loss>=v.wP*1000||pct>10?' Chênh lệch lớn, mô hình gần đúng có thể không còn phù hợp.':''))
$('wTable').innerHTML=['cu','al'].map(m=>{let a=wireCalc(v,m);return '<tr class="'+(m===v.wMetal?'chosen':'')+'"><td>'+(m==='cu'?'Đồng':'Nhôm')+'</td><td>'+fw(a.pct)+'</td><td>'+fw(a.loss)+'</td><td>'+(a.min?fmt(a.min):'—')+'</td></tr>'}).join('')
let idx=sizes.indexOf(min||630);$('wChoices').innerHTML='Thử nhanh'
for(let z of sizes.slice(Math.max(0,idx-1),idx+2)){let b=document.createElement('button');b.textContent=fmt(z)+' mm²';b.className=z==v.wSize?'active':'';b.onclick=()=>{$('wSize').value=z;wireRender();put('saveNote','')};$('wChoices').append(b)}
let steps=[['Dòng I (A)',(three?'P / (√3 × U × cosφ)':dc?'P / U':'P / (U × cosφ)')+' ≈ '+fw(I)],['Điện trở R (Ω/km)',fmt(rho)+' / '+fmt(+v.wSize)+' ≈ '+fw(R)],['Chiều dài L (km)',fmt(+v.wL,5)+' / 1.000 = '+fmt(L,7)],['Sụt áp ΔU (V)',(dc?'2 × I × R × L':(three?'√3':'2')+' × I × (R cosφ + X sinφ) × L')+' ≈ '+fw(du)],['Tỷ lệ sụt áp','100 × ΔU / U ≈ '+fw(pct)+'%'],['Mất nhiệt (W)',n+' × I² × R × L ≈ '+fw(loss)]]
$('wSteps').innerHTML=steps.map(([a,b])=>'<div class="row line"><span>'+a+'</span><b>'+b+'</b></div>').join('')
put('wExplain','P = '+fmt(v.wP*1000,6)+' W. '+(dc?'Hệ số 2 tính cả dây đi và dây về.':('cosφ = '+fmt(c,5)+', sinφ ≈ '+fmt(sin,5)+', X = '+fmt(X,5)+' Ω/km. '+(three?'Sụt áp dây dùng √3, còn công suất mất nhiệt cộng cả 3 dây pha.':'Cả hai dây đều mang dòng.'))))
}
function initW(){
let a={};try{a=JSON.parse(localStorage.getItem('tai-wire-03'))||{}}catch{}
for(let id of wireIds)if(a[id]!=null)$(id).value=a[id]
$('wireForm').onsubmit=e=>e.preventDefault()
$('wireForm').oninput=e=>{put('saveNote','');if(['wP','wU'].includes(e.target.id))put('origin','');wireRender()}
$('wMode').onchange=()=>{let mode=$('wMode').value;$('wU').value=mode==='dc'?174.4:mode==='one'?220:380;$('wP').value=mode==='dc'?2.479968:6;put('origin','Đã nạp điện áp và công suất mẫu.');put('saveNote','');importMenu();wireRender()}
$('wReset').onclick=()=>{for(let [,id,,v] of defsW)$(id).value=v;$('wMode').value='dc';$('wSize').value='4';$('wMetal').value='cu';put('origin','');put('saveNote','Đã đặt lại mẫu dây.');importMenu();wireRender()}
$('wSave').onclick=()=>{try{localStorage.setItem('tai-wire-03',JSON.stringify(getWire()));put('saveNote','Đã lưu cấu hình dây trên trình duyệt này.')}catch{put('saveNote','Không lưu được. Hãy kiểm tra quyền trình duyệt.')}}
$('wCsv').onclick=()=>{
let v=getWire(),lines=[['Mạch','Vật liệu','U (V)','P (kW)','cosφ','X (Ω/km)','L (m)','I (A)','S (mm²)','ΔU (V)','ΔU (%)','Mất (W)','Mục tiêu (%)','Cỡ theo sụt áp (mm²)']]
for(let m of ['cu','al']){let r=wireCalc(v,m);lines.push([v.wMode,m,+v.wU,+v.wP,r.c,r.X,+v.wL,r.I,+v.wSize,r.du,r.pct,r.loss,+v.wD,r.min||'—'])}
let link=document.createElement('a');link.download='Tai-Solar-Day-dan.csv';const outBlob11=new Blob(['\uFEFF'+lines.map(row=>row.map(x=>typeof x==='number'?String(+x.toFixed(8)).replace('.',','):x).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});offer11(link,outBlob11)}
const originalSave=$('save').onclick
function switchW(w,first){
$('wire').hidden=!w;$('wireTab').setAttribute('aria-pressed',w)
$('save').onclick=w?()=>$('wSave').click():originalSave
put('notice','')
if(!w){tabPV(first);render();return}
$('designer').hidden=$('oldPV').hidden=true
for(let id of ['designTab','energyTab'])$(id).setAttribute('aria-pressed','false')
$('save').disabled=false
put('leadPV','Bản 1.0.1 · Dây dẫn và sụt áp · Tính cho một tuyến tại một điểm làm việc')
importMenu();wireRender()}
$('wireTab').onclick=()=>switchW(true);$('designTab').onclick=()=>switchW(false,true);$('energyTab').onclick=()=>switchW(false,false)
switchW(true)}
initW()
function battery(v){
let {load,hours,volts,ah,units,soc,dod,out,charge,dc,ac,src}=v
let p=load/1000, eta=out/100,ceil=x=>Math.max(1,Math.ceil(x-1e-10)),floor=100-dod,f=Math.max(0,soc-floor)/100
let e1=volts*ah/1000,E=e1*units,available=E*f*eta,request=p*hours
let need=f>0?request/(f*eta):Infinity,byE=ceil(need/e1),byP=ceil(p/(dc*eta)),cap=dc*units*eta
let inv=p>ac+1e-10,limited=p>cap+1e-10,count=inv?Infinity:Math.max(byE,byP)
let runtime=inv||limited?0:available/p,t=Math.min(hours,runtime),drain=p*t/eta,end=Math.max(0,soc-drain/E*100),missing=Math.max(0,request-p*t)
let refill=drain/(charge/100),recharge=refill/src,total=hours+recharge
let at=x=>x<=hours?Math.max(end,soc-Math.min(x,t)*p/eta/E*100):Math.min(soc,end+(x-hours)*src*charge/E)
return {p,floor,f,e1,E,available,request,need,byE,byP,cap,inv,limited,count,runtime,t,drain,end,missing,refill,recharge,total,at}}
function initB(){
const presets=[['LiFePO₄',90,95,95],['NMC',80,94,94],['Chì',50,85,85]]
const fs=[['bLoads','load','Tải AC',800,1,100000,'W'],['bLoads','hours','Mất điện',6,.01,720,'giờ'],['bPack','volts','Áp mỗi bộ',51.2,1,1500,'V'],['bPack','ah','Dung lượng',100,1,10000,'Ah'],['bBasic','units','Số bộ có sẵn',1,1,1000,'bộ'],['bBasic','dod','DoD tối đa',90,1,100,'%'],['bPower','dc','Xả DC liên tục mỗi bộ',2.5,.01,1000,'kW'],['bPower','ac','Inverter dự phòng liên tục',3,.01,1000,'kW'],['bPower','src','Công suất sạc AC khả dụng',1.5,.01,1000,'kW'],['bEta','out','Hiệu suất xả',95,1,100,'%'],['bEta','charge','Hiệu suất sạc',95,1,100,'%']]
const keyB='tai-battery04',F=(x,d=2)=>Number.isFinite(x)?(x>0&&x<10**(-d)?'dưới '+fmt(10**(-d),d):fmt(x,d)):'—'
let savedB={};try{savedB=JSON.parse(localStorage.getItem(keyB))||{}}catch{}
for(let [g,id,t,v,l,h,u] of fs)field(g,'bat_'+id,t,savedB[id]??v,l,h,u,id==='units'?1:'any')
$('bChem').selectedIndex=savedB.chem??0;$('bSoc').value=savedB.soc??90
function read(){return {...Object.fromEntries(fs.map(([,id])=>[id,+$('bat_'+id).value])),soc:+$('bSoc').value,chem:$('bChem').selectedIndex}}
const save=()=>{try{localStorage.setItem(keyB,JSON.stringify(read()));put('bSaved','Đã lưu Battery Lab trên trình duyệt này.');put('notice','Đã lưu cấu hình pin')}catch{put('bSaved','Trình duyệt chặn lưu dữ liệu.')}}
function update(){
let v=read(),bad=fs.find(([,id])=>!$('bat_'+id).validity.valid)
put('bSocVal',v.soc+'%');put('bSaved','');put('notice','')
$('bInvalid').hidden=!bad;$('bResult').hidden=!!bad
if(!$('bat').hidden)$('save').disabled=$('pdf').disabled=!!bad
if(bad){if(bad[0]==='bEta')$('bMore').open=true;put('bFloor','');put('bInvalid',bad[2]+' cần là '+(bad[1]==='units'?'số nguyên ':'số ')+'từ '+bad[4]+' đến '+bad[5]+' '+bad[6]+'.');return}
let r=battery(v),{p,E,e1,available,request,count,inv,limited,runtime,t,drain,end,missing,refill,recharge,total,floor,f,byE,byP}=r
put('bFloor','SOC sàn '+F(floor)+'% · Có thể rút '+F(f*100)+'% dung lượng danh định.')
put('bTime',F(runtime)+' giờ');put('bSummary',F(v.load)+' W trong '+F(v.hours)+' giờ cần '+F(request,3)+' kWh AC.')
put('bPercent','SOC đầu '+v.soc+'%')
$('bCells').innerHTML=Array.from({length:10},(_,i)=>'<i style="background:linear-gradient(90deg,#69ebc9 '+Math.min(100,Math.max(0,v.soc*10-i*100))+'%,#ffffff22 0)"></i>').join('')
put('bEnergy',F(E,3)+' kWh');put('bAh',F(v.ah*v.units)+' Ah ở '+F(v.volts)+' V')
put('bAvailable',F(available,3)+' kWh');put('bCount',F(count,0));put('bTotal',isFinite(count)?F(count*e1,3)+' kWh danh định':inv?'Quá tải inverter':'SOC không đủ')
let flags=[]
if(inv)flags.push('Tải vượt công suất inverter '+F(v.ac)+' kW. Thêm pin không khắc phục giới hạn này.')
if(limited)flags.push('Công suất xả quy đổi chỉ đạt '+F(r.cap,3)+' kW AC, thấp hơn tải '+F(p,3)+' kW.')
if(!f)flags.push('SOC ban đầu bằng hoặc thấp hơn mức dự trữ. Không xả pin.')
if(missing>1e-8)flags.push('Thiếu '+F(missing,3)+' kWh AC trong '+F(v.hours-t,3)+' giờ cuối của đợt mất điện.')
if(!flags.length)flags.push('Đủ tải theo giả định. Sau '+F(v.hours)+' giờ, SOC còn '+F(end)+'%.')
$('bReport').innerHTML=flags.map(msg=>'<div class="flag '+(inv||limited?'fail':missing>1e-8?'warn':'')+'">'+msg+'</div>').join('')
let x=z=>50+535*z/total,y=z=>168-z*1.5,off=x(v.hours)
let svg=''
for(let z of [0,25,50,75,100])svg+='<path stroke="#dde7ef" d="M50 '+y(z)+'H585"/><text x="44" y="'+(y(z)+6)+'" text-anchor="end">'+z+'%</text>'
function segment(a,b,col){if(b<=a)return;svg+='<path fill="'+col+'" fill-opacity=".12" d="M'+x(a)+' 168V'+y(r.at(a))+'L'+x(b)+' '+y(r.at(b))+'V168Z"/><path stroke="'+col+'" stroke-width="4" fill="none" d="M'+x(a)+' '+y(r.at(a))+'L'+x(b)+' '+y(r.at(b))+'"/>'}
segment(0,t,'#2374c9');segment(t,v.hours,'#dc8410');segment(v.hours,total,'#008573')
svg+='<path d="M50 '+y(floor)+'H585 M'+off+' 18V168" stroke="#93563c" stroke-width="1.5" stroke-dasharray="5 5"/><text x="50" y="195">0 h</text><text x="585" y="195" text-anchor="end">'+F(total)+' h</text>'
if(off>140&&off<460)svg+='<text x="'+off+'" y="195" text-anchor="middle">'+F(v.hours)+' h</text>'
$('bPlot').innerHTML='<g font-size="18" fill="#455d75">'+svg+'</g><path id="bVLine" stroke="#102d50" stroke-width="2"/><circle id="bDot" r="6" fill="#102d50" stroke="white" stroke-width="2"/>'
const phase=z=>z>=total?'Kết thúc':z>=v.hours?'Đang sạc':z<t?'Đang xả':'Không đủ tải'
function move(){let z=total*$('bCursor').value/1000,level=r.at(z);$('bDot').setAttribute('cx',x(z));$('bDot').setAttribute('cy',y(level));$('bVLine').setAttribute('d','M'+x(z)+' 18V168');put('bRead',F(z)+' giờ · SOC '+F(level)+'%');put('bPoint',phase(z)+' · Còn '+F(E*level/100,3)+' kWh trong pin.')}
$('bCursor').oninput=move;move()
put('bEnd','Sau '+F(v.hours)+' giờ mất điện, SOC còn '+F(end)+'%. '+(drain?'Sạc lại đến '+v.soc+'% cần khoảng '+F(recharge,3)+' giờ và '+F(refill,3)+' kWh AC.':'Chưa rút điện nên không có giai đoạn sạc lại.'))
$('bCompare').innerHTML=presets.map(([name,dod,out,charge],i)=>{let a=i===v.chem?v:{...v,dod,out,charge},o=battery(a);return '<tr class="'+(i===v.chem?'cur':'')+'"><td>'+name+'</td><td>'+F(a.dod)+'%</td><td>'+F(a.out*a.charge/100)+'%</td><td>'+F(o.runtime)+'</td><td>'+F(o.count,0)+'</td></tr>'}).join('')
let steps=[['Mỗi bộ',F(v.volts)+' V × '+F(v.ah)+' Ah / 1.000 = '+F(e1,4)+' kWh'],['Năng lượng AC khả dụng',F(E,3)+' × '+F(f*100)+'% × '+F(v.out)+'% ≈ '+F(available,3)+' kWh'],['Nhu cầu danh định',f?F(r.need,3)+' kWh · '+F(r.need*1000/v.volts)+' Ah tại '+F(v.volts)+' V':'Không có phần SOC khả dụng'],['Theo năng lượng',F(byE,0)+' bộ'],['Theo công suất xả',F(byP,0)+' bộ'],['Điện rút khỏi pin',F(drain,3)+' kWh'],['Hiệu suất chu kỳ',F(v.out)+'% × '+F(v.charge)+'% = '+F(v.out*v.charge/100)+'%']]
$('bCalc').innerHTML=steps.map(([a,b])=>'<div class="tableline"><span>'+a+'</span><b>'+b+'</b></div>').join('')
$('bCsv').onclick=()=>{
let times=[...new Set([0,t,v.hours,total,...Array.from({length:101},(_,i)=>total*i/100)])].sort((a,b)=>a-b)
let num=a=>a.toFixed(6).replace('.',',')
let data=times.map(z=>[num(z),num(r.at(z)),num(r.at(z)*E/100),phase(z)].join(';')).join('\r\n')
let a=document.createElement('a');const outBlob11=new Blob(['\uFEFFGiờ;SOC (%);Điện trong pin (kWh);Trạng thái\r\n'+data],{type:'text/csv;charset=utf-8'});a.download='Tai-Solar-SOC.csv';offer11(a,outBlob11)}
}
$('bForm').oninput=e=>{if(e.target.id==='bChem'){let [,d,o,c]=presets[e.target.selectedIndex];$('bat_dod').value=d;$('bat_out').value=o;$('bat_charge').value=c}update()}
$('bForm').onsubmit=e=>e.preventDefault()
$('bat').querySelectorAll('[data-load]').forEach(b=>b.onclick=()=>{$('bat_load').value=b.dataset.load;update()})
$('bReset').onclick=()=>{fs.forEach(([,id,,v])=>$('bat_'+id).value=v);$('bChem').selectedIndex=0;$('bSoc').value=90;$('bCursor').value=0;update()}
for(let id of ['wireTab','energyTab','designTab']){let old=$(id).onclick;$(id).onclick=()=>{$('bat').hidden=true;$('batTab').setAttribute('aria-pressed','false');old()}}
$('batTab').onclick=()=>{for(let id of ['wire','oldPV','designer'])$(id).hidden=true;for(let id of ['wireTab','designTab','energyTab'])$(id).setAttribute('aria-pressed','false')
$('bat').hidden=false;$('batTab').setAttribute('aria-pressed','true');$('save').onclick=save;put('leadPV','Bản 1.0.1 · Battery Lab · Mô phỏng một lần mất điện');update()}
Object.assign(bridge10,{bRead:read,bUpdate:update,bList:fs})
$('batTab').click()}
initB()
initR()
function initEq(){
const links=["https://static.longi.com/2_LR_7_72_HGD_585_620_M_V2_30_30_and_15_V05_EN_c6514bcafc.pdf#page=2","https://vertexsplus.trinasolar.com/wp-content/uploads/2024/04/Datasheet_Vertex-S_NEG9R.28_EN_2024_A_S1_web.pdf#page=2","https://solar.huawei.com/en/products/sun2000-3-4-5-6ktl-l1/specs/","https://www.solaxpower.com/uploads/file/x1-boost-g4%2Bpocket-wifi-v3.0%2820A%29-installation-manual-en.pdf#page=17"]
const panels=[],invs=[]
function pv(brand,idx,bv,values){for(let [powerPV,voc,vmp,isc,imp] of values)panels.push({brand,model:idx?'TSM-'+powerPV+'NEG9R.28':'LR7-72HGD-'+powerPV+'M',idx,par:{powerPV,voc,vmp,isc,imp,bv}})}
pv('LONGi',0,-.23,[[585,51.89,43.79,14.25,13.36],[590,52,43.90,14.33,13.44],[595,52.11,44.01,14.41,13.52],[600,52.22,44.12,14.49,13.60],[605,52.33,44.23,14.57,13.68],[610,52.44,44.34,14.65,13.76],[615,52.55,44.44,14.73,13.84],[620,52.66,44.55,14.81,13.92]])
pv('Trina Solar',1,-.24,[[430,51.4,43.2,10.59,9.96],[435,51.8,43.6,10.64,9.99],[440,52.2,44,10.67,10.01],[445,52.6,44.3,10.71,10.05],[450,52.9,44.6,10.74,10.09],[455,53.4,45,10.77,10.11]])
for(let [acPV,limit] of [[2,3000],[3,4500],[3.68,5520],[4,6000],[4.6,6900],[5,7500],[6,9000]])invs.push({brand:'Huawei',model:'SUN2000-'+acPV+'KTL-L1',idx:2,limit,start:100,par:{acPV,maxV:600,lo:90,hi:560,imax:12.5,smax:18,total:2,ports:1}})
for(let [code,limit] of [[2.5,6000],[3,6000],[3.3,6600],[3.6,7200],[4,8000],[4.2,8000],[5,10000],[6,12000]])invs.push({brand:'SolaX',model:'X1-BOOST-'+code+'K-G4',idx:3,limit,start:50,par:{acPV:code===3.6?3.68:code,maxV:600,lo:40,hi:560,imax:20,smax:25,total:2,ports:1}})
const selected=id=>(id==='p'?panels:invs)[+$(id+'Model').value]
function fill(id,model){
let list=id==='p'?panels:invs,b=$(id+'Brand'),m=$(id+'Model')
if(!b.options.length)for(let brand of new Set(list.map(o=>o.brand)))b.add(new Option(brand,brand))
if(model)b.value=model.brand
m.replaceChildren()
list.forEach((o,i)=>{if(o.brand===b.value)m.add(new Option(o.model,i))})
if(model)m.value=list.indexOf(model)}
function lines(arr){return arr.map(([l,v])=>'<div class="row line"><span>'+l+'</span><b>'+v+'</b></div>').join('')}
const match=list=>list.find(item=>Object.entries(item.par).every(([k,v])=>$(k).value!==''&&+$(k).value===v))
function diff(a,b){return Object.keys(a.par).filter(k=>a.par[k]!==+$(k).value).length}
function preview(){
let a=selected('p'),b=selected('i'),p=a.par,i=b.par,n=+$('countPV').value
put('eqPName',a.brand);put('eqPWatts',p.powerPV+' Wp · '+(a.idx?'Vertex S+':'Hi-MO 7'))
put('eqIName',b.brand);put('eqIWatts',fmt(i.acPV)+(b.idx===3?' kVA · G4 20 A':' kW · L1'))
$('pSheet').href=links[a.idx];$('iSheet').href=links[b.idx]
$('pParams').innerHTML=lines([['Voc · Hở mạch',fmt(p.voc)+' V'],['Vmp · Tại Pmax',fmt(p.vmp)+' V'],['Isc · Ngắn mạch',fmt(p.isc)+' A'],['Imp · Tại Pmax',fmt(p.imp)+' A'],['βVoc',fmt(p.bv,3)+' %/°C'],['βVmp · Giữ giá trị nhập',($('bm').value===''?'—':fmt(+$('bm').value,5))+' %/°C']])
$('iParams').innerHTML=lines([['DC tối đa / khởi động',i.maxV+' / '+b.start+' V'],['Dải MPPT',i.lo+' – '+i.hi+' V'],['Dòng vào / MPPT',fmt(i.imax)+' A'],['Isc giới hạn',i.smax+' A'],['MPPT × chuỗi mỗi MPPT','2 × 1'],[b.idx===2?'PV tối đa khuyến nghị':'PV tối đa',fmt(b.limit)+' Wp']])
put('pDetail',a.idx?'Bản EN 2024 A · NEG9R.28. Giá trị điện tại STC.':'Bản V05 EN · Tấm hai mặt. Bảng dùng STC mặt trước, chưa cộng bức xạ phản xạ phía sau.')
put('iDetail',b.idx===2?'Bản L1 12,5 A. Kiểm tra giới hạn Isc và điều kiện ghép theo đúng phiên bản tại công trình.':'Chỉ dùng bản G4 20 A. Quy đổi công suất biểu kiến sang kW với cosφ = 1 để mô phỏng.')
let ok=$('countPV').validity.valid
put('eqPreview',ok?n+' tấm · '+fmt(n*p.powerPV/1000,3)+' kWp · DC/AC '+fmt(n*p.powerPV/1000/i.acPV,3):'Cần nhập số tấm hợp lệ ở mục MPPT')
put('eqDesc','Sẽ cập nhật '+diff(a)+' ô tấm pin và '+diff(b)+' ô inverter. Số tấm và nhiệt độ giữ nguyên.'+(+$('total').value!==2?' Inverter mới dùng 2 MPPT, chỉ giữ hai phân bổ đầu.':''))
let alerts=[]
if(p.imp>i.imax)alerts.push('Imp '+fmt(p.imp)+' A vượt '+fmt(i.imax)+' A/MPPT, có thể giới hạn công suất.')
if(p.isc>i.smax)alerts.push('Isc một chuỗi vượt giới hạn.')
if(ok&&n*p.powerPV>b.limit)alerts.push('Tổng Wp vượt mức '+(b.idx===2?'khuyến nghị':'tối đa')+' của inverter.')
$('eqWarn').className='flag '+(alerts.length||!ok?'warn':'')
put('eqWarn',alerts.join(' ')||(!ok?'Chưa kiểm tra tổng công suất.':'Một chuỗi có Imp và Isc tại STC trong giới hạn đã nhập. Chưa kiểm tra điện áp chuỗi.'))}
function tag(){
let p=match(panels),i=match(invs),v=readPV()
let info=[]
if(p)info.push('βVmp = '+($('bm').value===''?'chưa nhập':fmt(v.bm,5)+' %/°C')+' là giá trị nhập tay.'+(p.idx===0?' Hiện dùng STC mặt trước.':''))
if(i)info.push('Khởi động '+i.start+' V. '+(i.idx===3?'Bản 20 A, giả định cosφ = 1.':'Bản 12,5 A.')+' Chưa mô phỏng khởi động.')
put('eqActiveP',p?p.brand+' '+p.model:'Tấm pin nhập tay')
put('eqActiveI',i?i.brand+' '+i.model:'Inverter nhập tay')
put('eqInfo',info.join(' ')||'Cấu hình mẫu hoặc nhập tay. Hãy đối chiếu đúng phiên bản thiết bị.')
let exceeds=i&&v.countPV*v.powerPV>i.limit
$('eqOver').hidden=!exceeds
if(exceeds)put('eqOver','Tổng công suất PV vượt mức '+(i.idx===2?'khuyến nghị':'tối đa')+' '+fmt(i.limit)+' Wp. Kết quả bên dưới chỉ xét chuỗi và MPPT.')}
function applyEq(p,i){
let before=readPV()
for(let item of [p&&selected('p'),i&&selected('i')].filter(Boolean))for(let [id,value] of Object.entries(item.par))$(id).value=value
if(i&&before.q.length!==2)tracks([before.q[0]||[4,0],before.q[1]||[4,0]])
syncPV();$('designTab').click();tag();put('notice','Đã áp dụng. Bấm Lưu mẫu để giữ cấu hình.')}
$('pApply').onclick=()=>applyEq(true,false);$('iApply').onclick=()=>applyEq(false,true);$('bothApply').onclick=()=>applyEq(true,true)
for(let id of ['p','i']){$(id+'Brand').onchange=()=>{fill(id);preview()};$(id+'Model').onchange=preview}
function demo(second){fill('p',panels[second?12:7]);fill('i',invs[second?5:14]);preview()}
$('eqDemo').onclick=()=>demo(false);$('eqDemo2').onclick=()=>demo(true)
$('eqList').onclick=()=>{
let head=['Hãng','Mã','Wp','Voc (V)','Vmp (V)','Isc (A)','Imp (A)','βVoc (%/°C)','AC (kW khi cosφ=1)','DC max (V)','MPPT min (V)','MPPT max (V)','I max (A)','Isc max (A)','MPPT','Chuỗi/MPPT','Khởi động V','Mức PV (Wp)','Ghi chú','Tài liệu']
let data=[head,...[...panels,...invs].map(o=>[o.brand,o.model,...['powerPV','voc','vmp','isc','imp','bv','acPV','maxV','lo','hi','imax','smax','total','ports'].map(k=>o.par[k]??''),o.start??'',o.limit??'',['V05 EN STC mặt trước','EN 2024 A STC','L1 12.5A - mức PV khuyến nghị','G4 20A - mức PV tối đa'][o.idx],links[o.idx]])]
let a=document.createElement('a');const outBlob11=new Blob(['\uFEFF'+data.map(row=>row.map(x=>typeof x==='number'?String(x).replace('.',','):x).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});a.download='Tai-Solar-29-thiet-bi.csv';offer11(a,outBlob11)}
for(let id of ['wireTab','designTab','energyTab','batTab']){let fn=$(id).onclick;$(id).onclick=()=>{$('equipment').hidden=true;$('eqTab').setAttribute('aria-pressed','false');$('save').hidden=false;fn();tag()}}
$('eqTab').onclick=()=>{for(let id of ['wire','designer','bat','oldPV','save'])$(id).hidden=true
for(let id of ['wireTab','designTab','energyTab','batTab'])$(id).setAttribute('aria-pressed','false')
$('equipment').hidden=false;$('pdf').disabled=false;$('eqTab').setAttribute('aria-pressed','true');put('leadPV','Bản 1.0.1 · Dữ liệu thiết bị theo tài liệu hãng');put('notice','');preview()}
$('eqBack').onclick=()=>$('eqTab').click()
$('pvform').addEventListener('input',tag);$('form').addEventListener('input',tag);$('clearPV').addEventListener('click',tag);$('reset').addEventListener('click',tag)
fill('p',match(panels)||panels[7]);fill('i',match(invs)||invs[14]);tag();$('eqTab').click();Object.assign(bridge10,{panels,invs,fill,preview,tag});initRoof({panels,fill,preview,applyEq,selected})}

// Rectangles and pitch in integer millimetres, origin upper left.
function roofArea(box,zones){
 const x0=box.x,x1=x0+box.w,y0=box.y,y1=y0+box.h
 const stops=[...new Set([x0,x1,...zones.flatMap(a=>[a.x,a.x+a.w]).filter(x=>x>x0&&x<x1)])].sort((a,b)=>a-b)
 let area=0
 for(let i=1;i<stops.length;i++){
   const left=stops[i-1],right=stops[i]
   const spans=zones.filter(a=>a.x<right&&a.x+a.w>left).sort((a,b)=>a.y-b.y)
   let end=y0
   for(let a of spans){let top=Math.max(end,a.y),bottom=Math.min(y1,a.y+a.h)
    if(bottom>top){area+=(right-left)*(bottom-top);end=bottom}}
 }
 return area
}
function outlineArea(p){return p.reduce((s,[x,y],i)=>{let b=p[(i+1)%p.length];return s+x*b[1]-y*b[0]},0)/2}
function validOutline(p){
 if(!Array.isArray(p)||p.length<3||p.length>32||p.some(a=>!Array.isArray(a)||a.length!==2||a.some(x=>!Number.isFinite(x)||x<0||x>1))||Math.abs(outlineArea(p))<.0001)return false
 const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x)
 const n=p.length
 for(let i=0;i<n;i++){
  const a=p[i],b=p[(i+1)%n],z=p[(i+2)%n]
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.001)return false
  if(Math.abs(cross(a,b,z))<1e-10&&(a[0]-b[0])*(z[0]-b[0])+(a[1]-b[1])*(z[1]-b[1])>0)return false
  for(let j=i+2;j<n;j++){
   if(!i&&j===n-1)continue
   let c=p[j],d=p[(j+1)%n]
   if([0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.min(a[k],b[k])>Math.max(c[k],d[k])))continue
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return false
  }
 }
 return true
}
// Intersect all horizontal cross sections of a strip. Remove the x projections
// of every boundary entering its interior, including re-entrant corners.
function roofIntervals(p,top,bottom,pad,blocks=[]){
 let mid=(top+bottom)/2,lo=top-pad,hi=bottom+pad,xs=[],cuts=[]
 for(let i=0;i<p.length;i++){
  let [x,y]=p[i],[u,v]=p[(i+1)%p.length]
  if(v<y){[x,u]=[u,x];[y,v]=[v,y]}
  let at=t=>x+(t-y)*(u-x)/(v-y)
  if(y<=mid&&v>mid)xs.push(at(mid))
  if(y>=hi||v<=lo)continue
  let a=v===y?x:at(Math.max(lo,y)),b=v===y?u:at(Math.min(hi,v))
  cuts.push([Math.min(a,b)-pad,Math.max(a,b)+pad])
 }
 for(let a of blocks)if(a.y<bottom&&a.y+a.h>top)cuts.push([a.x,a.x+a.w])
 xs.sort((a,b)=>a-b);cuts.sort((a,b)=>a[0]-b[0])
 let out=[]
 for(let i=0;i<xs.length;i+=2){
  let x=xs[i]+pad,r=xs[i+1]-pad
  for(let [l,h] of cuts){
   if(h<=x||l>=r)continue
   if(l>x)out.push([x,l])
   x=Math.max(x,h)
  }
  if(r>x)out.push([x,r])
 }
 return out
}
function aislePieces(p,a){
 let levels=[...new Set([a.y,a.y+a.h,...p.map(q=>q[1]).filter(y=>y>a.y&&y<a.y+a.h)])].sort((a,b)=>a-b),out=[]
 for(let j=1;j<levels.length;j++){
  let top=levels[j-1],end=levels[j],mid=(top+end)/2,edges=[]
  p.forEach(([x,y],i)=>{let [u,v]=p[(i+1)%p.length];if((y>mid)!==(v>mid))edges.push(t=>x+(u-x)*(t-y)/(v-y))})
  edges.sort((f,g)=>f(mid)-g(mid))
  for(let i=0;i<edges.length;i+=2){
   let f=edges[i],g=edges[i+1],q=[[f(top),top],[g(top),top],[g(end),end],[f(end),end]],b=corners8(a)
   for(let k of [1,3])q=half8(q,b[k],b[(k+1)%4],1)
   if(q.length>=3&&Math.abs(outlineArea(q))>.01)out.push(q)
  }
 }
 return out
}
function roofEstimate(o,blocks){
 let sum=0,n=400,step=o.H/n
 for(let i=0;i<n;i++){let y=(i+.5)*step;for(let [l,r] of roofIntervals(o.poly,y,y,o.pad,blocks))sum+=(r-l)*step}
 return Math.min(Math.abs(outlineArea(o.poly)),sum)
}

function roofPack(box,blocks,short,long,gap,how,flip,outline){
 const p=outline&&(flip?outline.map(([x,y])=>[y,x]):outline)
 const swap=a=>({x:a.y,y:a.x,w:a.h,h:a.w})
 const b=flip?swap(box):box, obs=flip?blocks.map(swap):blocks
 const shapes=how==='auto'?[[short,long],[long,short]]:how==='portrait'?[[short,long]]:[[long,short]]
 if(flip)for(let a of shapes)a.reverse()
 const bottom=b.y+b.h,right=b.x+b.w,cache=new Map()
 const events=[...new Set(obs.map(a=>a.y+a.h).filter(z=>z>b.y&&z<bottom))].sort((a,b)=>a-b)
 if(p){
  for(let [,y] of p)events.push(Math.ceil(y+b.y))
  for(let j=1;j<32;j++)events.push(Math.round(b.y+b.h*j/32))
  events.sort((x,y)=>x-y)
 }
 function band(y,w,h){
   let segments=[],end=b.x,count=0,next=b.x
   function fit(left,bound){
     left=Math.max(left,next);let n=Math.floor((bound-left+gap)/(w+gap))
     if(n>0){let offset=Math.floor((bound-left-n*w-(n-1)*gap)/2)
       segments.push([left+offset,n]);next=left+offset+n*(w+gap);count+=n}
   }
   if(p){
    for(let [l,r] of roofIntervals(p,y,y+h,b.x,obs))fit(Math.max(b.x,Math.ceil(l-1e-7)),Math.min(right,Math.floor(r+1e-7)))
    return {segments,count}
   }
   let spans=obs.filter(a=>a.y<y+h&&a.y+a.h>y&&a.x<right&&a.x+a.w>b.x).sort((a,b)=>a.x-b.x)
   for(let a of spans){fit(end,a.x);end=Math.max(end,a.x+a.w)}
   fit(end,right)
   return {segments,count}
 }
 function choose(y){
   if(y>=bottom)return {n:0}
   if(cache.has(y))return cache.get(y)
   let best={n:0}
   for(let [w,h] of shapes){
     if(y+h>bottom||w>b.w)continue
     const row=band(y,w,h)
     if(!row.count)continue
     const tail=choose(y+h+gap),n=row.count+tail.n
     if(n>best.n)best={n,y,w,h,segments:row.segments,tail}
   }
   const skip=events.find(t=>t>y)
   if(skip){let later=choose(skip);if(later.n>best.n)best=later}
   cache.set(y,best);return best
 }
 let row=choose(b.y),result=[]
 while(row&&row.n){
   for(let [x,n] of row.segments)for(let j=0;j<n;j++){
     let cell={x:x+j*(row.w+gap),y:row.y,w:row.w,h:row.h}
     result.push(flip?swap(cell):cell)
   }
   row=row.tail
 }
 return result.sort((a,b)=>a.y-b.y||a.x-b.x)
}
function roofSolve(o){
 const box={x:o.pad,y:o.pad,w:o.W-2*o.pad,h:o.H-2*o.pad}
 const aisle=o.way==='off'?null:o.way==='y'?{x:o.pos,y:0,w:o.lane,h:o.H}:{x:0,y:o.pos,w:o.W,h:o.lane}
 const blocks=aisle?[...o.obs,aisle]:o.obs
 const packs={}
 for(let mode of ['portrait','landscape','auto']){
   let a=roofPack(box,blocks,o.short,o.long,o.gap,mode,false,o.poly),b=roofPack(box,blocks,o.short,o.long,o.gap,mode,true,o.poly)
   packs[mode]=a.length>=b.length?a:b
 }
 for(let mode of ['portrait','landscape'])if(packs[mode].length>packs.auto.length)packs.auto=packs[mode]
 if(o.poly){
   let inner=roofEstimate(o,[]),usable=roofEstimate(o,blocks)
   return {box,aisle,blocks,packs,blocked:inner-usable,usable,inner}
 }
 const blocked=roofArea(box,blocks),usable=box.w*box.h-blocked
 return {box,aisle,blocks,packs,blocked,usable}
}
function roofDraw(o,plan,slots,off,exporting=false){
 let viewW=880,viewH=530,k=Math.min(771/o.W,422/o.H),W=o.W*k,H=o.H*k,ox=(viewW-W)/2,oy=(viewH-H)/2+5
 let x=u=>ox+u*k,y=u=>oy+u*k,F=n=>fmt(n/1000,3)+' m'
 let tag=(a,attr)=>'<rect x="'+x(a.x)+'" y="'+y(a.y)+'" width="'+a.w*k+'" height="'+a.h*k+'" '+attr+'/>'
 let label=(h,v,content,size=16,attr='')=>'<text x="'+h+'" y="'+v+'" font-size="'+size+'" text-anchor="middle" dominant-baseline="central" '+attr+'>'+content+'</text>'
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 530" width="880" height="530" role="group" aria-label="Mặt bằng tấm pin trên mái" font-family="Segoe UI,Arial,sans-serif" fill="#ecf5ff"><defs>'+
 '<pattern id="rDots" patternUnits="userSpaceOnUse" width="20" height="20"><circle cx="3" cy="3" r="1" fill="#416585"/></pattern>'+
 '<pattern id="rWalk" patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(40)"><rect width="10" height="10" fill="#76512d"/><path d="M0 0V10" stroke="#ffcc65" stroke-width="4"/></pattern>'+
 '<linearGradient id="rBlue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#307ed3"/><stop offset="1" stop-color="#163f87"/></linearGradient>'+
 '<pattern id="rKeep" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#344d65"/><path stroke="#536d82" d="M0 0V8" stroke-width="2"/></pattern></defs>'+
 '<rect width="880" height="530" fill="#0d253e"/><rect width="880" height="530" fill="url(#rDots)" opacity=".55"/>'
 if(o.poly){
  const points=o.poly.map(([u,v])=>[x(u),y(v)]).join(' ')
  s+='<defs><clipPath id="plate11"><polygon points="'+points+'"/></clipPath></defs><polygon points="'+points+'" fill="#193950" stroke="#c5e4ff" stroke-width="2"/><g clip-path="url(#plate11)"><polygon points="'+points+'" fill="none" stroke="#91aabe" stroke-width="'+2*k*o.pad+'" opacity=".38"/></g>'
 }else{
 s+=tag({x:0,y:0,w:o.W,h:o.H},'fill="url(#rKeep)" stroke="#bed3e8" stroke-width="2"')
 s+=tag(plan.box,'fill="#193950" stroke="#d7e6f5" stroke-dasharray="5 4"')
 }
 const top=oy-21,left=ox-23
 s+='<g stroke="#99bddb" stroke-width="1.4"><path d="M'+ox+' '+top+'h'+W+'m0 -7v14M'+ox+' '+(top-7)+'v14M'+left+' '+oy+'v'+H+'m-7 0h14M'+(left-7)+' '+oy+'h14"/></g>'
 s+='<g font-weight="600" stroke="#0d253e" stroke-width="8" paint-order="stroke">'+label(ox+W/2,top,F(o.W),19)+label(left,oy+H/2,F(o.H),19,'transform="rotate(-90 '+left+' '+(oy+H/2)+')"')+'</g>'
 if(plan.aisle)s+=tag(plan.aisle,(o.poly?'clip-path="url(#plate11)" ':'')+'fill="url(#rWalk)" stroke="#ffcf74" stroke-width="1.5"')
 let n=0
 slots.forEach((a,i)=>{
   let skip=off.has(i);if(skip&&exporting)return
   const X=x(a.x),Y=y(a.y),w=a.w*k,h=a.h*k,d=Math.min(w,h)
   const horizontal=w>h
   const state=skip?'đang bỏ':'đang chọn'
   const tip='Vị trí '+(i+1)+' · '+state+' · '+a.w+' × '+a.h+' mm'
   s+='<g '+(exporting?'':'data-cell="'+i+'" role="button" tabindex="'+(slots.length<=100?'0':'-1')+'" aria-pressed="'+!skip+'" aria-label="'+tip+'"')+'><title>'+tip+'</title>'
   s+=tag(a,skip?'fill="#1c344b" stroke="#7698b4" stroke-dasharray="3 3"':'fill="url(#rBlue)" stroke="#b3d8ff" stroke-width="'+Math.min(1.5,d*.05)+'"')
   if(!skip){
     n++
     if(d>14){
       let fine='',nx=horizontal?10:5,ny=horizontal?5:10
       for(let j=1;j<nx;j++)fine+='M'+(X+w*j/nx)+' '+Y+'v'+h
       for(let j=1;j<ny;j++)fine+='M'+X+' '+(Y+h*j/ny)+'h'+w
       s+='<path d="'+fine+'" stroke="#badbff" stroke-width=".7" opacity=".45"/>'
       if(d>=22)s+=label(X+w/2,Y+h/2,n,Math.min(d*.33,17),'paint-order="stroke" font-weight="600" stroke="#1c508f" stroke-width="4"')
     }
   }else s+=label(X+w/2,Y+h/2,'+',Math.min(24,d*.7))
   s+='</g>'
 })
 o.obs.forEach((a,j)=>{
   let d=Math.min(a.w*k,a.h*k)
   s+='<g '+(exporting?'':'data-ob="'+j+'"')+'><title>Vật cản '+(j+1)+'</title>'+tag(a,'stroke="#ffc1a7" fill="#b75641" stroke-width="1.6"')+
   '<path d="M'+x(a.x)+' '+y(a.y)+'l'+(a.w*k)+' '+(a.h*k)+'m0 -'+(a.h*k)+'l-'+(a.w*k)+' '+(a.h*k)+'" stroke="#fda88a" fill="none"/>'
   if(d>18)s+=label(x(a.x+a.w/2),y(a.y+a.h/2),'V'+(j+1),Math.min(d*.44,17),'paint-order="stroke" stroke="#a44232" stroke-width="5" font-weight="700"')
   s+='</g>'
 })
 s+=label(440,506,o.name+'   ·   '+n+' tấm   ·   '+fmt(n*o.wp/1000,3)+' kWp',17,'fill="#d0e8fc"')
 return {s:s+'</svg>',k,ox,oy}
}
function roofDXF(o,plan,chosen){
 const data=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LAYER','70','6']
 for(let [layer,color] of [['0',7],['ROOF',7],['SETBACK',8],['AISLE',2],['OBSTACLE',1],['MODULE',4]])data.push('0','LAYER','2',layer,'70',0,'62',color,'6','CONTINUOUS')
 data.push(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES')
 function rect(a,layer){
 let x=a.x,y=o.H-a.y,b=y-a.h,r=x+a.w
 data.push(0,'POLYLINE',8,layer,66,1,10,0,20,0,30,0,70,1)
 for(let [X,Y] of [[x,b],[r,b],[r,y],[x,y]])data.push(0,'VERTEX',8,layer,10,X,20,Y,30,0)
 data.push(0,'SEQEND',8,layer)}
 if(o.poly){
  const contour=(points,layer)=>{
   data.push(0,'POLYLINE',8,layer,66,1,10,0,20,0,30,0,70,1)
   for(let [x,y] of points)data.push(0,'VERTEX',8,layer,10,Math.round(x),20,Math.round(o.H-y),30,0)
   data.push(0,'SEQEND',8,layer)
  }
  contour(o.poly,'ROOF')
  if(plan.aisle)for(let piece of aislePieces(o.poly,plan.aisle))contour(piece,'AISLE')
 }else{
  rect({x:0,y:0,w:o.W,h:o.H},'ROOF')
  if(o.pad)rect(plan.box,'SETBACK')
  if(plan.aisle)rect(plan.aisle,'AISLE')
 }
 for(let a of o.obs)rect(a,'OBSTACLE')
 for(let a of chosen)rect(a,'MODULE')
 data.push(0,'ENDSEC',0,'EOF')
 return data.join('\r\n')+'\r\n'
}

// Solar coordinates: NOAA fractional-year approximation, Vietnam time.
function sunSite(cfg,minute){
 const {lat,lon,date,tilt,up}=cfg
 const rad=Math.PI/180,{sin,cos,atan2,hypot}=Math
 const year=Number(date.slice(0,4)),jan=Date.UTC(year,0,1),days=(Date.UTC(year+1,0,1)-jan)/86400000
 const g=2*Math.PI/days*((Date.parse(date+'T00:00:00Z')-jan)/86400000+(minute/60-12)/24)
 const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const dec=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const hour=((minute+eq+4*lon-420)/4-180)*rad,phi=lat*rad
 const east=-cos(dec)*sin(hour),north=cos(phi)*sin(dec)-sin(phi)*cos(dec)*cos(hour)
 const z=sin(phi)*sin(dec)+cos(phi)*cos(dec)*cos(hour)
 const elev=atan2(z,hypot(east,north))/rad,az=(atan2(east,north)/rad+360)%360
 const u=up*rad,b=tilt*rad,right=east*cos(u)-north*sin(u),down=-north*cos(u)-east*sin(u)
 const dot=z*cos(b)+down*sin(b)
 const state=z<=1e-8?'night':dot<=1e-8?'back':'day'
 return {elev,az,state,dx:state==='day'?-right*cos(b)/dot:0,dy:state==='day'?-down/dot:0}
}
function cross8(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
const obItems={tank:['Bồn nước',1.4,1.4,1.8],stair:['Tum cầu thang',2.4,2,2.7],pipe:['Ống thông gió',.45,.45,1.2],wall:['Tường chắn',3,.18,1.1],ac:['Dàn nóng máy lạnh',.9,.4,.8],box:['Khối chữ nhật',1.2,1,1.5]}
function obKey(v){return typeof v==='string'&&Object.hasOwn(obItems,v)?v:'box'}
function obShape(a,ratio=1){return Array.from({length:32},(_,i)=>{let t=i*Math.PI/16;return [a.x+a.w*(1+ratio*Math.cos(t))/2,a.y+a.h*(1+ratio*Math.sin(t))/2]})}
function roundOb(a){return a.kind==='tank'||a.kind==='pipe'}
function corners8(a){return [[a.x,a.y],[a.x+a.w,a.y],[a.x+a.w,a.y+a.h],[a.x,a.y+a.h]]}
function hull8(points){
 const half=arr=>{let line=[];for(let p of arr){
 while(line.length>=2&&cross8(line[line.length-2],line[line.length-1],p)<=0)line.pop()
 line.push(p)}line.pop();return line}
 const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 return half(sorted).concat(half(sorted.reverse()))
}
function half8(poly,A,B,sign){
 let out=[]
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],a=sign*cross8(A,B,p),b=sign*cross8(A,B,q)
  if(a>=0)out.push(p)
  if((a<0&&b>0)||(a>0&&b<0)){
   let t=a/(a-b);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}
 }
 return out
}
function area8(poly){
 let sum=0
 for(let i=1;i<poly.length-1;i++)sum+=cross8(poly[0],poly[i],poly[i+1])
 return Math.abs(sum)/2
}
function shadows8(o,s){
 if(s.state!=='day')return []
 const roof=corners8({x:0,y:0,w:o.W,h:o.H})
 let zones=[]
 for(let a of o.obs){
   if(!a.height)continue
   let dx=s.dx*a.height,dy=s.dy*a.height
   let factor=Math.min(1,2*Math.hypot(o.W,o.H)/(Math.hypot(dx,dy)||1));dx*=factor;dy*=factor
   let base=roundOb(a)?obShape(a):corners8(a),p=hull8(base.concat(base.map(([x,y])=>[x+dx,y+dy])))
   for(let i=0;i<4;i++)p=half8(p,roof[i],roof[(i+1)%4],1)
   if(area8(p)<1e-6)continue
   let X=p.map(a=>a[0]),Y=p.map(a=>a[1])
   zones.push({p,l:Math.min(...X),r:Math.max(...X),t:Math.min(...Y),b:Math.max(...Y)})
 }
 return zones
}
// Subtract convex shadows from each remaining sunlit piece to avoid double counting.
function fraction8(rect,zones){
 let lit=[corners8(rect)],full=rect.w*rect.h
 for(let {p,l,r,t,b} of zones){
  if(rect.x>=r||rect.x+rect.w<=l||rect.y>=b||rect.y+rect.h<=t)continue
  let next=[]
  for(let poly of lit){
    for(let j=0;j<p.length&&poly.length>=3;j++){
      let A=p[j],B=p[(j+1)%p.length]
      const tail=half8(poly,A,B,-1)
      if(area8(tail)>1e-6)next.push(tail)
      poly=half8(poly,A,B,1)
    }
  }
  lit=next;if(!lit.length)return 1
 }
 let ratio=1-lit.reduce((n,a)=>n+area8(a),0)/full
 return ratio<1e-8?0:Math.min(1,ratio)
}
function sunTick8(o,slots,cfg,time){
 let sun=sunSite(cfg,time),zones=shadows8(o,sun)
 let fractions=slots.map(a=>fraction8(a,zones))
 return {sun,zones,fractions,time}
}
function hour8(m){return [Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':')}
function summary8(tick,off){
 let count=0,ids=[],sum=0
 tick.fractions.forEach((f,i)=>{if(!off.has(i)){count++;if(f>0)ids.push(count);sum+=f}})
 return {count,ids,percent:count&&tick.sun.state==='day'?100*sum/count:null,sum}
}
function projected8(render,tick,off,slots,cfg,hide=false){
 if(!tick||hide)return render
 const {s,k,ox,oy}=render,{sun,zones,fractions}=tick
 let path=zones.map(({p})=>'M'+p.map(([x,y])=>(ox+x*k).toFixed(3)+' '+(oy+y*k).toFixed(3)).join('L')+'Z').join(' ')
 let shade='<g pointer-events="none">'
 if(path)shade+='<path '+(s.includes('id="plate11"')?'clip-path="url(#plate11)" ':'')+'d="'+path+'" fill="#080c29" fill-opacity=".74" stroke="#c9acfa" stroke-width="1.2"/>'
 if(sun.state!=='day')shade+='<rect x="0" y="0" width="880" height="481" fill="#081c39" opacity=".44"/>'
 let j=0
 slots.forEach((a,i)=>{
  if(off.has(i))return
  j++
  if(fractions[i]===0)return
  const w=k*a.w,h=k*a.h,x=ox+a.x*k,y=oy+a.y*k
  shade+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="#ffcb67" stroke-width="1.8"/>'
  if(Math.min(w,h)>20)shade+='<text font-size="'+Math.min(17,.33*Math.min(w,h))+'" text-anchor="middle" dominant-baseline="central" x="'+(x+w/2)+'" y="'+(y+h/2)+'" font-weight="700" stroke="#1c3658" stroke-width="4" paint-order="stroke">'+j+'</text>'
 })
 let a=-cfg.up*Math.PI/180
 shade+='<g transform="translate(26 27) scale(.57)"><circle r="27" stroke="#7f9dbc" fill="#0f2945"/><g transform="rotate('+(-cfg.up)+')"><path d="M0 -23L7 9 0 4 -7 9Z" fill="#ffca65"/></g><text x="'+(35*Math.sin(a))+'" y="'+(-35*Math.cos(a)+5)+'" font-size="21" text-anchor="middle">N</text></g>'
 let title=sun.state==='night'?'Mặt trời dưới chân trời':sun.state==='back'?'Nắng từ phía sau mái':'Cao '+fmt(sun.elev,1)+'°'
 shade+='<text x="12" y="501" font-size="14" fill="#ffe0a2" paint-order="stroke" stroke="#0d253e" stroke-width="4">'+cfg.date+'</text><text x="12" y="521" font-size="16" fill="#ffe0a2" paint-order="stroke" stroke="#0d253e" stroke-width="4">'+hour8(tick.time)+'</text><text x="864" y="502" text-anchor="end" font-size="14" fill="#ffe0a2" paint-order="stroke" stroke="#0d253e" stroke-width="4">'+title+'</text></g>'
 let st=summary8(tick,off)
 if(st.percent!==null)shade+='<text x="864" y="521" text-anchor="end" font-size="15" fill="#ffe0a2">'+st.ids.length+'/'+st.count+' tấm · '+(st.percent>0&&st.percent<.01?'&lt; 0,01':fmt(st.percent,2))+'% diện tích</text>'
 let pos=s.indexOf('<g data-ob=')
 if(pos<0)pos=s.indexOf('<g ><title>Vật cản')
 if(pos<0)pos=s.indexOf('</svg>')
 return {...render,s:s.slice(0,pos)+shade+s.slice(pos)}
}

// Orthographic camera in a gravity-aligned frame. x and y are millimetres
// along the roof; z is measured vertically from that surface.
function view9(o,cfg,cam){
 const r=Math.PI/180,b=cfg.tilt*r,a=cam.yaw*r,C=Math.cos(a),S=Math.sin(a),B=Math.cos(b),D=Math.sin(b)
 const pitch=Math.min(89,Math.max(cam.pitch,Math.atan2(-C*D,B)/r+8)),c=Math.cos(pitch*r),s=Math.sin(pitch*r)
 const lip=Math.min(440,Math.min(o.W,o.H)*.07)
 const raw=(x,y,z=0)=>[x*C-y*B*S,(x*S+y*B*C)*s+(y*D-z)*c]
 const span=[...corners8({x:0,y:0,w:o.W,h:o.H}).flatMap(([x,y])=>[raw(x,y,-lip),raw(x,y)]),
  ...o.obs.flatMap(a=>corners8(a).map(([x,y])=>raw(x,y,a.height)))]
 const X=span.map(a=>a[0]),Y=span.map(a=>a[1]),lo=Math.min(...Y),hi=Math.max(...Y)
 const unit=Math.min(982/(Math.max(...X)-Math.min(...X)),516/(hi-lo))*cam.zoom
 let mx=(Math.max(...X)+Math.min(...X))/2,my=(hi+lo)/2
 const project=(x,y,z=0)=>{let [u,v]=raw(x,y,z);return [550+(u-mx)*unit+(cam.panX||0),367+(v-my)*unit+(cam.panY||0)]}
 return {project,pitch,unit,lip,C,S,B,D,c,s}
}
let clipCounter11=0
function draw9(o,plan,slots,off,tick,cfg,cam,hiddenShade=false){
 const {project:P,pitch,unit:k,lip,C,S,B,D,c,s}=view9(o,cfg,cam),{W,H}=o
 const {sun,zones,fractions}=tick,st=summary8(tick,off)
 const rad=Math.PI/180,rot=(angle)=>angle*rad
 const esc=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
 const f=v=>Math.round(v*10)/10,xy=p=>f(p[0])+','+f(p[1]),p=(x,y,z)=>xy(P(x,y,z))
 const ring=(pts,z=0)=>'M'+pts.map(v=>p(v[0],v[1],z)).join('L')+'Z'
 const quad=(a,z=0)=>ring(corners8(a),z)
 const line=(x1,y1,x2,y2,z=0)=>'M'+p(x1,y1,z)+'L'+p(x2,y2,z)
 const path=(d,fill='none',stroke='none',w=1,extra='')=>!d?'':'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" '+extra+'/>'
 const txt=(x,y,msg,size,col='#f0f8ff',weight=500,align='start',extra='')=>'<text x="'+f(x)+'" y="'+f(y)+'" fill="'+col+'" text-anchor="'+align+'" font-size="'+size+'" font-weight="'+weight+'" '+extra+'>'+esc(msg)+'</text>'
 const frame={x:0,y:0,w:W,h:H},rim=o.poly||corners8(frame)
 const t=Math.min(1,Math.max(0,(sun.elev+4)/21)),night=sun.state==='night'
 const u=rot(sun.az-cfg.up),sunX=Math.sin(u),sunY=-Math.cos(u)
 const reach=rot(sun.az-cfg.up+cam.yaw),lightX=50+43*Math.sin(reach),lightY=45-42*Math.cos(reach)
 const fade=Math.min(1,Math.max(0,(sun.elev-4)/17))
 const sky=night?'#182f50':'rgb('+Math.round(94-55*fade)+','+Math.round(73)+','+Math.round(62+43*fade)+')'
 const star=night?'#91bbea':'#ffcc62',shade=!hiddenShade&&sun.state==='day'
 const lim=slots.length>160
 let out='<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="720" viewBox="0 0 1100 720" font-family="Segoe UI,Arial,sans-serif" role="img" aria-label="Mô hình mái 3D với '+st.count+' tấm lúc '+hour8(tick.time)+'">'+
 '<defs><radialGradient id="sky9" cx="'+f(lightX)+'%" cy="'+f(lightY)+'%" r="93%"><stop stop-color="'+sky+'"/><stop offset=".6" stop-color="#112841"/><stop offset="1" stop-color="#091729"/></radialGradient>'+
 '<radialGradient id="glow9"><stop stop-color="#000c1a" stop-opacity=".85"/><stop offset="1" stop-color="#030f20" stop-opacity="0"/></radialGradient>'+
 '<linearGradient id="metal9" x2=".4" y2="1"><stop stop-color="#edf4f7"/><stop offset=".36" stop-color="#bfced7"/><stop offset="1" stop-color="#96a9b6"/></linearGradient>'+
 '<linearGradient id="glass9" x1="'+f(lightX)+'%" y1="'+f(lightY)+'%" x2="'+f(100-lightX)+'%" y2="'+f(100-lightY)+'%"><stop stop-color="#288fd6"/><stop offset=".32" stop-color="#175ab1"/><stop offset=".72" stop-color="#143b82"/><stop offset="1" stop-color="#0e285f"/></linearGradient>'+
 '<linearGradient id="cap9" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffbe82"/><stop offset="1" stop-color="#e87b4b"/></linearGradient>'+
 '<pattern id="tread9" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(36)"><rect width="12" height="12" fill="#a77537"/><rect width="5" height="12" fill="#ffcc73"/></pattern>'+
 '<clipPath id="scene9"><rect width="1100" height="640"/></clipPath></defs>'+
 '<rect width="1100" height="720" fill="url(#sky9)"/><g clip-path="url(#scene9)">'
 // Datum grid on a horizontal plane below the eaves.
 const gridStep=Math.max(500,500*Math.ceil(Math.max(W,H)/14000)),sp=gridStep*k
 const floorZ=H*D/2+lip,origin=P(W/2,H/2,-floorZ)
 const grid=(x,y)=>xy([origin[0]+sp*(C*x-S*y),origin[1]+sp*s*(S*x+C*y)])
 const n=Math.min(60,Math.ceil(1200/(sp*Math.max(.18,s)))+2)
 let gd='',major=''
 for(let j=-n;j<=n;j++){
  let wire='M'+grid(-n,j)+'L'+grid(n,j)+'M'+grid(j,-n)+'L'+grid(j,n)
  if(j%5===0)major+=wire;else gd+=wire
 }
 out+=path(gd,'none','#80badf',.85,'opacity=".115"')+path(major,'none','#82bce8',1.1,'opacity=".2"')
 out+='<ellipse cx="'+f(origin[0])+'" cy="'+f(origin[1]+10)+'" rx="'+f(k*Math.hypot(W,H)*.66)+'" ry="'+f(k*Math.hypot(W,H)*s*.69)+'" fill="url(#glow9)"/>'
 const sides=[[0,1,0,-1],[1,2,1,0],[2,3,0,1],[3,0,-1,0]]
 function wall(a,b,h0,h1){
   return 'M'+p(...a,h0)+'L'+p(...b,h0)+'L'+p(...b,h1)+'L'+p(...a,h1)+'Z'
 }
 function along(a,b,v){return [a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v]}
 const rimSides=rim.map(([x,y],i)=>{let j=(i+1)%rim.length,[u,v]=rim[j],d=Math.hypot(u-x,v-y)||1;return [i,j,(v-y)/d,(x-u)/d]})
 for(let [i,j,nx,ny] of rimSides){
   if(nx*S+ny*C<=1e-8)continue
   let a=rim[i],b=rim[j],lit=nx*sunX+ny*sunY
   out+=path(wall(a,b,-lip,0),lit>=0?'#7990a5':'#415975','#153149',1)
   let seams='',m=Math.min(60,Math.max(3,Math.round((nx?H:W)/360)))
   for(let n=1;n<m;n++){let q=along(a,b,n/m);seams+='M'+p(...q,-lip)+'L'+p(...q,-lip*.24)}
   out+=path(seams,'none','#0f263f',1.1,'opacity=".38"')
   out+=path(wall(a,b,-lip*.35,-lip*.16),'#213852')+path(wall(a,b,-lip*.16,0),'#d5e3ef')
 }
 const clipId='r11'+(++clipCounter11)
 if(o.poly)out+='<defs><clipPath id="'+clipId+'">'+path(ring(rim),'white')+'</clipPath></defs>'
 out+=path(ring(rim),'url(#metal9)','#eff6fe',1.8)
 // Setbacks, roof seams and service route share the plate of the 2D plan.
 if(o.poly)out+='<g clip-path="url(#'+clipId+')">'
 let seams=''
 for(let i=1;i<Math.min(80,W/550);i++)seams+=line(i*550,0,i*550,H)
 out+=path(seams,'none','#506982',1.05,'opacity=".34"')
 if(o.poly)out+=path(ring(rim),'#596f85','#91aabe',o.pad*k*2,'stroke-opacity=".42"')
 else out+=path(quad(plan.box),'#596f85','#f7f8fc',1.6,'stroke-dasharray="8 5"')
 if(plan.aisle)out+=path(quad(plan.aisle),'url(#tread9)','#ffe2a5',1.7)
 let panels='',gridCells='',mid='',marked='',skipped='',tags='',serial=0
 const detail=k*o.short>22&&!lim,frameWidth=Math.max(.7,Math.min(2.6,k*o.short*.032))
 for(let [i,a] of slots.entries()){
  if(off.has(i)){skipped+=quad(a);continue}
  serial++
  const {x,y,w,h}=a,hit=shade&&fractions[i]>0
  panels+=quad(a)
  if(hit)marked+=quad(a)
  if(detail){
   let nx=w>h?12:6,ny=w>h?6:12
   for(let j=1;j<nx;j++){
     let d=line(x+w*j/nx,y,x+w*j/nx,y+h)
     if(nx===12&&j===6)mid+=d;else gridCells+=d
   }
   for(let j=1;j<ny;j++){
     let d=line(x,y+h*j/ny,x+w,y+h*j/ny)
     if(ny===12&&j===6)mid+=d;else gridCells+=d
   }
  }
  if(cam.ids&&k*o.short>22&&slots.length<=240){
   let [x0,y0]=P(x+w/2,y+h/2),size=Math.min(22,k*o.short*.36)
   tags+=txt(x0,y0+size*.34,serial,size,hit?'#ffdb78':'#ffffff',700,'middle','stroke="#0d2450" stroke-width="4" paint-order="stroke"')
  }
 }
 out+=path(skipped,'#52687d','#aec8d9',1.35,'stroke-dasharray="5 4"')+
 path(panels,'url(#glass9)','#183151',frameWidth*1.7)+path(gridCells,'none','#8ec4ef',.9,'opacity=".52"')+
 path(mid,'none','#c0dcf7',1.65,'opacity=".76"')+path(panels,'none','#cae3f7',frameWidth)
 if(shade)out+=path(zones.map(z=>ring(z.p)).join(''),'#030e27','#b69aea',1.15,'fill-opacity=".76" stroke-opacity=".76"')+path(marked,'none','#ffca4c',Math.max(2,frameWidth*1.12))
 out+=tags+(o.poly?'</g>':'')
 // Upright extrusions. Paint farther footprints before nearer ones.
 const ordered=o.obs.map((a,i)=>({...a,i})).sort((a,b)=>{
   if(a.x+a.w<=b.x&&Math.abs(S)>1e-6)return -S
   if(b.x+b.w<=a.x&&Math.abs(S)>1e-6)return S
   if(a.y+a.h<=b.y&&Math.abs(C)>1e-6)return -C
   if(b.y+b.h<=a.y&&Math.abs(C)>1e-6)return C
   return a.height-b.height
 })
 for(let a of ordered){
  const h=a.height||0,q=corners8(a)
  let kind=obKey(a.kind)
  out+='<g data-moveob="'+a.i+'"><title>V'+(a.i+1)+' · '+obItems[kind][0]+'</title>'
  if(roundOb(a)&&h){
    let vs=obShape(a),tank=kind==='tank'
    for(let i=0;i<32;i++){
      let A=vs[i],L=vs[(i+1)%32],nx=L[1]-A[1],ny=A[0]-L[0]
      if(nx*S+ny*C<=0)continue
      let lum=Math.round(44+26*(nx*sunX+ny*sunY)/Math.hypot(nx,ny))
      out+=path(wall(A,L,0,h),'hsl(199,36%,'+lum+'%)','hsl(199,36%,'+lum+'%)',.6)
      for(let y of tank?[.1,.31,.55,.79,.94]:[.08,.92])out+=path(wall(A,L,y*h,(y+.04)*h),'#b0dae8','#accbd5',.4)
    }
    out+=path(ring(vs,h),'#bfe1ed','#e8f8ff',1.2)+path(ring(obShape(a,tank?.38:.79),h),tank?'#679aaf':'#173447','#49788b')
  }else{
    let stair=kind==='stair',ac=kind==='ac',bar=kind==='wall'
    if(h)for(let [i,j,nx,ny] of sides){
      if(nx*S+ny*C<=1e-8)continue
      let A=q[i],L=q[j],lit=nx*sunX+ny*sunY>.08,edge=t=>along(A,L,t)
      out+=path(wall(A,L,0,h),ac?(lit?'#eff5fc':'#a3bacb'):bar?(lit?'#dfc4a4':'#a0806b'):stair?(lit?'#ffe0ab':'#cf9464'):(lit?'#ed8851':'#b45937'),'#634948',.8)
      if(stair)out+=path(wall(edge(.25),edge(.65),0,h*.76),'#355164','#f7daab',1.4)+path(wall(edge(.3),edge(.6),h*.45,h*.7),'#88bdd1')
      if(ac){
        if(ny){
          const oval=r=>'M'+Array.from({length:32},(_,m)=>{let t=m*Math.PI/16;return p(...edge(.43+.34*r*Math.cos(t)),h*(.5+.39*r*Math.sin(t)))}).join('L')+'Z'
          out+=path(oval(1),'#314b62','#8499a8')
          for(let r of [.3,.55,.8])out+=path(oval(r),'none','#b4d1dd',.8)
        }
        for(let n=0;n<6;n++)out+=path(wall(edge(ny?.82:.14),edge(.94),h*(.23+n*.1),h*(.27+n*.1)),'#496175')
      }
      out+=path(wall(A,L,.93*h,h),'#ffe9cd')
    }
    out+=path(quad(a,h),!h?'#e59170':ac?'#e5eef5':bar?'#f5e0bf':stair?'#dbb893':'#ffad72','#ffd2ac',1.4)
  }
  if(Math.min(a.w,a.h)*k>24){
    let z=P(a.x+a.w/2,a.y+a.h/2,h)
    out+=txt(z[0],z[1]+6,'V'+(a.i+1),16,roundOb(a)?'#fff':'#60301d',750,'middle')
  }
  out+='</g>'
 }
 if(sun.state==='back')out+='<rect width="1100" height="640" fill="#102442" opacity=".4"/>'
 if(t<1)out+='<rect width="1100" height="640" fill="#04172f" opacity="'+(.64*(1-t)).toFixed(2)+'"/>'
 out+='</g>'
 // North, solar azimuth and the local survey clock are independent of zoom.
 const bearing=cam.yaw-cfg.up
 out+='<g transform="translate(1034 54) scale(.86)"><circle r="54" fill="#0a1a2e" fill-opacity=".88" stroke="#617e96" stroke-width="1.2"/>'
 for(let i=0;i<24;i++){let a=rot(i*15+bearing)
  out+=path('M'+xy([Math.sin(a)*43,-Math.cos(a)*43])+'L'+xy([Math.sin(a)*49,-Math.cos(a)*49]),'none','#7596ad',1.6)}
 out+='<g transform="rotate('+f(bearing)+')"><path d="M0 -24L-8 7 0 3 8 7Z" fill="#ff796f"/><path d="M0 24L-8 7 0 3 8 7Z" fill="#dce9f9"/></g>'
 const north=rot(bearing)
 out+=txt(34*Math.sin(north),-34*Math.cos(north)+6,'N',17,'#ffffff',700,'middle')
 if(!night)out+='<circle cx="'+f(47*Math.sin(reach))+'" cy="'+f(-47*Math.cos(reach))+'" r="7" fill="#ffcf63" stroke="#825430" stroke-width="2"/>'
 out+='</g>'
 out+='<g transform="translate(23 12)"><rect width="254" height="86" rx="15" fill="#091a2c" opacity=".89"/>'
 if(night)out+='<path d="M40 16A15 15 0 1 0 53 38A17 17 0 0 1 40 16" fill="#b8d9fc"/>'
 else{
  out+='<circle cx="32" cy="31" r="10" fill="#ffce64"/>'
  for(let j=0;j<8;j++)out+='<path transform="translate(32 31) rotate('+45*j+')" d="M0 -15V-19" stroke="#ffce64" stroke-width="2.5" stroke-linecap="round"/>'
 }
 out+=txt(62,43,hour8(tick.time),36,'#f5faff',700)+txt(235,41,fmt(sun.elev,1)+'°',22,star,600,'end')
 out+=txt(16,71,cfg.date.split('-').reverse().join('/')+'   ·   '+(cfg.city||'UTC+7'),17,'#bfd3e7',550)+'</g>'
 out+='<rect y="642" width="1100" height="78" fill="#0b1b30"/><path d="M0 642H1100" stroke="#355068"/>'
 const pct=st.percent===null?'—':st.percent>0&&st.percent<.01?'< 0,01%':fmt(st.percent,2)+'%'
 const desc=night?'Dưới chân trời':sun.state==='back'?'Nắng sau mái':!st.count?'Chưa chọn tấm':st.ids.length+' / '+st.count+' tấm bị che'
 out+=txt(28,690,st.count+' tấm   ·   '+fmt(st.count*o.wp/1000,3)+' kWp',24,'#f1f6fc',650)
 out+=txt(550,690,desc,23,star,600,'middle')+txt(1072,690,'Diện tích che   '+pct,23,'#c8e3fc',600,'end')
 return {svg:out+'</svg>',pitch}
}

function initRoof(lib){
const roofKey='tai-roof09'
const defaults={rW:11.4,rH:8,rPad:.35,rGap:20,rWidth:1134,rHeight:2382,rWp:620,rWidthLane:.8,rPos:5.3,rWay:'y',rModel:'7',mode:'auto',obs:[],off:[]}
let mode='auto',off=new Set(),current=null,drag=null,defaultsList=[
['rShape','rW','Rộng X',.5,50,'m',.001],['rShape','rH','Dài Y',.5,50,'m',.001],['rShape','rPad','Mép chừa',0,20,'m',.001],['rShape','rGap','Khe giữa tấm',0,1000,'mm',1],
['rDim','rWidth','Cạnh ngắn',500,5000,'mm',1],['rDim','rHeight','Cạnh dài',500,5000,'mm',1],['rPower','rWp','Công suất mỗi tấm',1,1500,'Wp',1],
['rLane','rWidthLane','Rộng lối đi',.01,50,'m',.001],['rLane','rPos','Vị trí mép đầu',0,50,'m',.001]]
for(let [g,id,name,min,max,u,step] of defaultsList)field(g,id,name,defaults[id],min,max,u,step)
for(let [i,p] of lib.panels.entries())$('rModel').add(new Option(p.brand+' '+p.model+' · '+p.par.powerPV+' Wp',i))
$('rModel').add(new Option('Nhập kích thước riêng','custom'))
const mm=id=>Math.round(+$(id).value*1000)
const area=a=>fmt(a/1e6,3)+' m²',power=(n,o)=>fmt(n*o.wp/1000,3)+' kWp'
let outline=null,draft=[],polyHistory=[],free=false,moving=null,dirty=false
const polyPad=$('polyPad'),rectPts=[[0,0],[1,0],[1,1],[0,1]]
const patterns={'Chữ nhật':rectPts,'Chữ L':[[0,0],[.56,0],[.56,.48],[1,.48],[1,1],[0,1]],'Chữ U':[[0,0],[.32,0],[.32,.56],[.68,.56],[.68,0],[1,0],[1,1],[0,1]],'Hình thang':[[.16,0],[.84,0],[1,1],[0,1]],'Tam giác':[[.5,0],[1,1],[0,1]],'Tự vẽ':[]}
const copyPoints=p=>p.map(a=>a.slice())
function rememberBorder(){polyHistory.push([copyPoints(draft),free]);if(polyHistory.length>40)polyHistory.shift();dirty=true}
function syncBorder(){draft=copyPoints(outline||rectPts);polyHistory=[];dirty=free=false;drawBorder()}
for(let [name,pts] of Object.entries(patterns)){
 let btn=document.createElement('button');btn.type='button'
 btn.innerHTML='<svg width="32" height="21" viewBox="-2 -2 34 24"><path d="'+(pts.length?'M'+pts.map(([x,y])=>[x*30,y*20]).join('L')+'Z':'M1 18L6 3L22 7L29 0M22 7L28 19L16 19')+'" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'+name
 btn.onclick=()=>{rememberBorder();draft=copyPoints(pts);free=!pts.length;drawBorder()}
 $('polyTypes').append(btn)
}
function borderFrame(){
 let W=mm('rW')||1000,H=mm('rH')||1000,k=Math.min(264/W,198/H)
 return {W,H,w:k*W,h:k*H,x:160-k*W/2,y:127-k*H/2}
}
function drawBorder(){
 let {W,H,w,h,x,y}=borderFrame(),ok=validOutline(draft),n=draft.length
 let pos=draft.map(([a,b])=>[x+w*a,y+h*b])
 let ink=ok?'#60ead2':n>=3?'#ff997b':'#ffd068'
 let s='<defs><pattern id="pg11" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 16V0H16" stroke="#24435c" fill="none"/></pattern></defs><rect width="320" height="254" fill="url(#pg11)"/><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="#7490a9" stroke-dasharray="3 4"/>'
 if(n)s+='<path d="M'+pos.join('L')+(n>2?'Z':'')+'" fill="'+ink+'" fill-opacity=".21" stroke="'+ink+'" stroke-width="2.5"/>'
 let edges=''
 pos.forEach(([a,b],i)=>{
  let j=(i+1)%n
  if(j||n>2)edges+='<span>'+(i+1)+'–'+(j+1)+' · '+fmt(Math.hypot((draft[i][0]-draft[j][0])*W,(draft[i][1]-draft[j][1])*H)/1000,3)+' m</span>'
  s+='<g transform="translate('+a+' '+b+')" data-vertex="'+i+'" style="cursor:grab"><circle r="16" fill="transparent"/><circle r="9" fill="#ffce66" stroke="#152e43"/><text fill="#122f45" y="4" text-anchor="middle" font-size="11" font-weight="bold">'+(i+1)+'</text></g>'
 })
 polyPad.innerHTML=s;$('polyEdges').innerHTML=edges
 for(let b of $('polyTypes').children)b.setAttribute('aria-pressed',String(b.textContent==='Tự vẽ'?free:JSON.stringify(draft)===JSON.stringify(patterns[b.textContent])))
 put('polySize',ok?area(Math.abs(outlineArea(draft))*W*H):n+' đỉnh')
 put('polyHelp',!ok?(n<3?'Chạm lần lượt ít nhất 3 đỉnh. Mái tự khép kín.':'Đường biên bị cắt, trùng đỉnh hoặc quá nhỏ. Hãy kéo lại.'):dirty?(free?'Chạm để thêm đỉnh, kéo để chỉnh. ':'Kéo đỉnh để chỉnh. ')+'Nhấn Áp dụng để cập nhật mái.':'Chọn mẫu, kéo chấm vàng hoặc chọn Tự vẽ để bắt đầu.')
 $('polyApply').disabled=!dirty||!ok;$('polyCancel').disabled=!dirty;$('polyUndo').disabled=!polyHistory.length
}
function borderPoint(e){
 let t=new DOMPoint(e.clientX,e.clientY).matrixTransform(polyPad.getScreenCTM().inverse()),{x,y,w,h,W,H}=borderFrame()
 let snap=(v,m)=>Math.min(1,Math.max(0,Math.round(v*m/10)*10/m))
 return [snap((t.x-x)/w,W),snap((t.y-y)/h,H)]
}
polyPad.onpointerdown=e=>{
 if(moving||e.button!==0)return
 let g=e.target.closest('[data-vertex]')
 if(!g&&(!free||draft.length>=32))return
 e.preventDefault();polyPad.setPointerCapture(e.pointerId)
 moving={id:e.pointerId,i:g?+g.dataset.vertex:draft.length,x:e.clientX,y:e.clientY,changed:!g}
 if(!g){rememberBorder();draft.push(borderPoint(e));drawBorder()}
}
polyPad.onpointermove=e=>{
 if(!moving||moving.id!==e.pointerId)return
 if(!moving.changed){if(Math.hypot(e.clientX-moving.x,e.clientY-moving.y)<3)return;rememberBorder();moving.changed=true}
 draft[moving.i]=borderPoint(e);drawBorder()
}
polyPad.onlostpointercapture=polyPad.onpointerup=polyPad.onpointercancel=()=>moving=null
$('polyUndo').onclick=()=>{if(polyHistory.length){[draft,free]=polyHistory.pop();dirty=!!polyHistory.length;drawBorder()}}
$('polyCancel').onclick=syncBorder
$('polyApply').onclick=()=>{
 if(!validOutline(draft))return
 outline=JSON.stringify(draft)===JSON.stringify(rectPts)?null:copyPoints(draft)
 syncBorder();refresh()
 if(current)put('polyHelp','Đã áp dụng · '+current.slots.length+' vị trí. Xem mô phỏng bên dưới.')
}

const obsList=()=>Array.from($('rObstacles').children,a=>Array.from(a.querySelectorAll('input'),i=>+i.value))
const shFields=['shCity','shLat','shLon','shTilt','shUp','shDate','shMinute']
field('shLocation','shLat','Vĩ độ',10.8231,-90,90,'°','any')
field('shLocation','shLon','Kinh độ',106.6297,-180,180,'°','any')
field('shAngle','shTilt','Độ nghiêng',0,0,80,'°','any')
field('shAngle','shUp','Hướng lên',0,0,360,'°','any')
const shDefault={shCity:'0',shLat:10.8231,shLon:106.6297,shTilt:0,shUp:0,shDate:'2026-06-21',shMinute:480}
let hiddenShade=false
const shConfig=()=>({date:$('shDate').value,lat:+$('shLat').value,lon:+$('shLon').value,tilt:+$('shTilt').value,up:+$('shUp').value})
const shFmt=n=>n===null?'—':n>0&&n<.01?'< 0,01%':fmt(n,2)+'%'

const studio=$('studio9'),stage=$('stage9'),pointers=new Map()
const initialCam=()=>({yaw:30,pitch:38,zoom:1,panX:0,panY:0,ids:false})
let cam=initialCam(),three=true,spin=false,playing=false,wide=false,frameID=0,lastFrame=null,simTime=480
const clamp9=(v,min,max)=>Math.min(max,Math.max(min,v))
const wrap9=v=>(v%360+360)%360
const paused9=()=>!playing&&!spin
const press9=(id,v)=>$(id).setAttribute('aria-pressed',String(v))
const drawScene9=()=>{
 if(!current||!current.tick)return
 let {o,plan,slots,tick}=current
 if(!three){
  let drawing=projected8(roofDraw(o,plan,slots,off),tick,off,slots,shConfig(),hiddenShade)
  current.drawing=drawing;$('rCanvas').innerHTML=drawing.s
  return
 }
 const city=['TP.HCM','Hà Nội','Đà Nẵng','Nha Trang','Cần Thơ','Phan Rang'][+$('shCity').value]||'UTC+7'
 let img=draw9(o,plan,slots,off,tick,{...shConfig(),city},cam,hiddenShade)
 stage.innerHTML=img.svg;current.pic9=img.svg
 $('dYaw').value=Math.round(cam.yaw)%360
 $('dPitch').value=Math.round(img.pitch)
 put('dYawVal',$('dYaw').value+'°');put('dPitchVal',$('dPitch').value+'°')
 $('dMinus').disabled=cam.zoom<=.7;$('dPlus').disabled=cam.zoom>=3
 press9('dIds',cam.ids)
}
function buttons9(){
 press9('d3View',three);press9('d2View',!three)
 $('rCanvas').hidden=$('rHint').hidden=three
 stage.hidden=$('dControls').hidden=$('rHint9').hidden=!three
 put('dPlay',playing?'Ⅱ Tạm dừng':'▶ Phát bóng')
 put('dSpin',spin?'Ⅱ Dừng xoay':'↻ Xoay 360°')
 press9('dPlay',playing);press9('dSpin',spin)
 $('shMinute').setAttribute('aria-valuetext',hour8(+$('shMinute').value))
}
function queue9(){
 if(!frameID&&!paused9())frameID=requestAnimationFrame(step9)
}
function step9(now){
 frameID=0
 if(paused9()||!current||$('roof').hidden||document.hidden){stop9();return}
 if(lastFrame===null)lastFrame=now
 const delta=now-lastFrame
 if(delta<(current.slots.length>160?82:32)){queue9();return}
 lastFrame=now
 const dt=Math.min(.22,delta*.001)
 if(spin)cam.yaw=wrap9(cam.yaw+dt*20)
 let changed=false
 if(playing){
  simTime+=dt*(+$('dSpeed').value||45)
  if(simTime>=1141)simTime=300+(simTime-1141)%841
  const m=Math.floor(simTime)
  if(m!==+$('shMinute').value){$('shMinute').value=m;shNow();changed=true}
 }
 if(!changed&&spin)drawScene9()
 queue9()
}
function motion9(run,orbit){
 playing=!!run;spin=!!orbit&&three
 if(paused9()){
  if(frameID)cancelAnimationFrame(frameID)
  frameID=0;lastFrame=null
 }else queue9()
 buttons9()
}
function stop9(){motion9(false,false)}
function chooseView9(to3){
 three=to3;pointers.clear();drag=null
 motion9(playing,false);drawScene9()
}
function wide9(on){
 wide=on;studio.classList.toggle('wide9',on)
 document.body.classList.toggle('wide9',on)
 press9('dWide',on)
 $('dWide').title=on?'Thu gọn khung nhìn':'Mở rộng khung nhìn'
 $('dWide').setAttribute('aria-label',$('dWide').title)
 $('dWide').innerHTML=on?'<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>':'<svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg>'
 if(on){studio.scrollTop=0;studio.setAttribute('role','dialog');studio.setAttribute('aria-modal','true')}
 else{studio.removeAttribute('role');studio.removeAttribute('aria-modal')}
 $('dWide').focus({preventScroll:true})
}
$('dWide').onclick=()=>wide9(!wide)
document.addEventListener('keydown',e=>{
 if(!wide)return
 if(e.key==='Escape'){wide9(false);return}
 if(e.key!=='Tab')return
 const all=[...studio.querySelectorAll('button,input,select,[tabindex="0"]')].filter(el=>!el.disabled&&el.getClientRects().length)
 if(all.length>0){
  let first=all[0],last=all[all.length-1]
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop9()})
$('dPlay').onclick=()=>{
 if(!current)return
 if(playing){motion9(false,spin);return}
 simTime=+$('shMinute').value
 if(simTime<300||simTime>=1140)simTime=300
 hiddenShade=false;$('shMinute').value=simTime;shNow()
 motion9(true,spin)
}
$('dSpin').onclick=()=>motion9(playing,!spin)
$('d3View').onclick=()=>chooseView9(true)
$('d2View').onclick=()=>chooseView9(false)
$('dIds').onclick=()=>{cam.ids=!cam.ids;drawScene9()}
$('dHome').onclick=()=>{motion9(playing,false);cam=initialCam();drawScene9()}
$('dYaw').oninput=e=>{motion9(playing,false);cam.yaw=+e.target.value;drawScene9()}
$('dPitch').oninput=e=>{motion9(playing,false);cam.pitch=+e.target.value;drawScene9()}
$('dExport').onclick=()=>{if(current?.pic9)download('svg','image/svg+xml;charset=utf-8',current.pic9,'Tai-Solar-3D-'+$('shDate').value+'-'+hour8(+$('shMinute').value).replace(':',''))}
function limitPan9(){
 let m=Math.max(0,cam.zoom-1)
 cam.panX=clamp9(cam.panX,-490*m,490*m)
 cam.panY=clamp9(cam.panY,-260*m,260*m)
}
function zoom9(factor,x=550,y=367){
 let before=cam.zoom;cam.zoom=clamp9(before*factor,.7,3)
 cam.panX+=(x-550-cam.panX)*(1-cam.zoom/before)
 cam.panY+=(y-367-cam.panY)*(1-cam.zoom/before)
 limitPan9()
}
$('dMinus').onclick=()=>{zoom9(1/1.2);drawScene9()}
$('dPlus').onclick=()=>{zoom9(1.2);drawScene9()}
function rotate9(dx,dy){
 cam.yaw=wrap9(cam.yaw+dx);cam.pitch=clamp9(cam.pitch+dy,10,89)
}
stage.addEventListener('keydown',e=>{
 if(!three)return
 if(e.key==='Home'){$('dHome').click();e.preventDefault();return}
 let d=e.shiftKey?15:5
 const keys={ArrowRight:[d,0],ArrowLeft:[-d,0],ArrowDown:[0,-d],ArrowUp:[0,d]}
 if(keys[e.key])rotate9(...keys[e.key])
 else if(e.key==='+'||e.key==='=')zoom9(1.2)
 else if(e.key==='-')zoom9(1/1.2)
 else return
 e.preventDefault();motion9(playing,false);drawScene9()
})
stage.addEventListener('wheel',e=>{
 if(!e.ctrlKey&&!e.metaKey)return
 e.preventDefault()
 let rect=stage.getBoundingClientRect()
 zoom9(Math.exp(-clamp9(e.deltaY,-200,200)*.004),(e.clientX-rect.left)*1100/rect.width,(e.clientY-rect.top)*720/rect.height)
 drawScene9()
},{passive:false})
function local9(e){
 let r=stage.getBoundingClientRect()
 return {x:(e.clientX-r.left)*1100/r.width,y:(e.clientY-r.top)*720/r.height}
}
function pinch9(){
 let [a,b]=pointers.values()
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))}
}
let moveOb=null
stage.addEventListener('pointerdown',e=>{
 if(moveOb)return
 let hit=e.target.closest('[data-moveob]')
 if(hit&&three&&current&&e.button===0&&!pointers.size){
  const i=+hit.dataset.moveob,v=view9(current.o,shConfig(),cam)
  stop9();moveOb={i,id:e.pointerId,start:local9(e),v,a:current.o.obs[i]}
  stage.setPointerCapture(e.pointerId);e.preventDefault();return
 }
 if(e.button!==0||!current||!three||pointers.size>=2)return
 motion9(playing,false)
 pointers.set(e.pointerId,local9(e));stage.setPointerCapture(e.pointerId)
})
let inputFrame=0
stage.addEventListener('pointermove',e=>{
 if(moveOb&&moveOb.id===e.pointerId&&current){
  let {i,start,v,a}=moveOb,b=local9(e),{C,S,B,D,c,s,unit}=v,u=(b.x-start.x)/unit,w=(b.y-start.y)/unit
  let det=B*s+C*D*c
  if(Math.abs(det)<1e-6)return
  let fit=(n,max)=>Math.min(max,Math.max(0,Math.round(n/10)*10))/1000
  let X=fit(a.x+(u*(B*C*s+D*c)+w*B*S)/det,current.o.W-a.w),Y=fit(a.y+(C*w-u*S*s)/det,current.o.H-a.h)
  if(X!==+$('rz'+i+'_0').value||Y!==+$('rz'+i+'_1').value){
   $('rz'+i+'_0').value=X;$('rz'+i+'_1').value=Y
   if(!inputFrame)inputFrame=requestAnimationFrame(()=>{inputFrame=0;refresh()})
  }
  return
 }
 if(!pointers.has(e.pointerId)||!three||!current)return
 const a=pointers.get(e.pointerId),b=local9(e),prev=pointers.size===2?pinch9():null
 pointers.set(e.pointerId,b)
 if(prev){
  let now=pinch9()
  zoom9(now.d/prev.d,prev.x,prev.y)
  cam.panX+=now.x-prev.x;cam.panY+=now.y-prev.y;limitPan9()
 }else if(e.shiftKey){
  cam.panX+=b.x-a.x;cam.panY+=b.y-a.y;limitPan9()
 }else rotate9((b.x-a.x)*.30,(a.y-b.y)*.15)
 if(!inputFrame)inputFrame=requestAnimationFrame(()=>{inputFrame=0;drawScene9()})
})
for(let event of ['pointerup','lostpointercapture','pointercancel'])stage.addEventListener(event,e=>{pointers.delete(e.pointerId);if(moveOb?.id===e.pointerId)moveOb=null})

function shNow(){
 if(!current)return
 const {o,slots,plan}=current,cfg=shConfig(),time=+$('shMinute').value
 const tick=sunTick8(o,slots,cfg,time),st=summary8(tick,off),sun=tick.sun
 current.tick=tick
 put('shClock',hour8(time));put('shEl',fmt(sun.elev,1)+'°')
 put('shHit',st.percent===null?'—':st.ids.length+' / '+st.count)
 put('shPct',shFmt(st.percent))
 put('shTrace',sun.state==='night'?'Mặt trời dưới chân trời. Không đánh giá bóng.':sun.state==='back'?'Nắng ở phía sau mái, không có bức xạ trực tiếp lên mặt trước.':!st.count?'Chọn ít nhất một tấm để tính.':'Phương vị '+fmt(sun.az,1)+'° · '+area(st.sum*o.short*o.long)+' bị che. '+(st.ids.length?'Tấm số '+st.ids.slice(0,20).join(', ')+(st.ids.length>20?' và '+(st.ids.length-20)+' tấm khác.':'.'):'Không có tấm bị che.'))
 let rows=[],panel=0
 tick.fractions.forEach((f,i)=>{if(!off.has(i)){panel++;if(f>0)rows.push({panel,f})}})
 $('shPanelInfo').hidden=!rows.length
 put('shPanelHead','Chi tiết '+rows.length+' tấm bị che lúc '+hour8(time))
 $('shPerPanel').innerHTML=rows.sort((a,b)=>b.f-a.f).map(({panel,f})=>'<tr><td>'+panel+'</td><td>'+area(f*o.short*o.long)+'</td><td>'+shFmt(100*f).replace('<','&lt;')+'</td></tr>').join('')
 $('shCompare').innerHTML=['portrait','landscape','auto'].map((key,i)=>{
 let t=plan.packs[key],ss=summary8({...tick,fractions:t===slots?tick.fractions:t.map(a=>fraction8(a,tick.zones))},new Set())
 return '<tr><td>'+['Dọc','Ngang','Tự phối'][i]+'</td><td>'+t.length+'</td><td>'+(ss.percent===null?'—':ss.ids.length)+'</td><td>'+shFmt(ss.percent).replace('<','&lt;')+'</td></tr>'}).join('')
 $('shMinute').setAttribute('aria-valuetext',hour8(time))
 drawScene9()
 for(let el of $('shBand').children)el.setAttribute('aria-pressed',String(+el.dataset.time===time))
 $('shToggle').setAttribute('aria-pressed',String(!hiddenShade));put('shToggle',hiddenShade?'Hiện bóng đổ':'Ẩn bóng đổ')
 $('shLegend').hidden=hiddenShade
}
function shDay(){
 if(!current)return
 const {o,slots}=current,cfg=shConfig()
 const list=[],score=slots.map(()=>0)
 for(let minute=300;minute<=1140;minute+=30){
  let tick=sunTick8(o,slots,cfg,minute),sub=summary8(tick,off)
  if(tick.sun.state==='day'&&minute>=420&&minute<=1020)
    tick.fractions.forEach((f,i)=>score[i]+=f)
  list.push({...sub,time:minute,az:tick.sun.az,elev:tick.sun.elev,state:tick.sun.state})
 }
 current.ranking=score.map((value,i)=>({value,i})).sort((a,b)=>a.value-b.value||a.i-b.i)
 current.series=list
 let good=list.filter(a=>a.percent!==null),peak=good.sort((a,b)=>b.percent-a.percent)[0]
 let high=Math.max(1,Math.ceil(peak?.percent||0))
 put('shScale','Thang 0 – '+high+'%')
 put('shPeak',!peak?'Chưa có mẫu nhận nắng trên tấm đã chọn.':peak.percent===0?'Không có bóng chạm tấm tại các giờ lấy mẫu.':'Che nhiều nhất trong các mẫu lúc '+hour8(peak.time)+' · '+shFmt(peak.percent))
 let band=$('shBand');band.replaceChildren()
 for(let a of list){
   let b=document.createElement('button')
   b.dataset.time=a.time;b.setAttribute('aria-pressed',String(a.time===+$('shMinute').value))
   b.title=hour8(a.time)+' · '+(a.percent===null?'Không có dữ liệu che':shFmt(a.percent));b.setAttribute('aria-label',b.title)
   b.onclick=()=>setMinute(a.time)
   if(a.percent===null)b.className='dim'
   else b.innerHTML='<i style="height:'+Math.max(3,100*a.percent/high)+'%;background:'+(a.percent>0?'#6454ad':'#12857f')+'"></i>'
   band.append(b)
 }
 let count=+$('countPV').value
 const n=slots.length-off.size,samples=list.filter(t=>t.state==='day'&&t.time>=420&&t.time<=1020).length
 $('shDelta').hidden=!n||!samples||!off.size
 if(!$('shDelta').hidden){
  const percent=arr=>shFmt(100*arr.reduce((a,b)=>a+b,0)/(n*samples))
  put('shDelta','Cùng '+n+' tấm, diện tích che trung bình từ 7h đến 17h là '+percent(score.filter((v,i)=>!off.has(i)))+' với vị trí đang chọn và '+percent(score.slice(0,n))+' với '+n+' vị trí đầu tiên.')
 }
 $('shBest').disabled=!$('countPV').validity.valid||count>slots.length||count<1||!list.some(a=>a.state==='day'&&a.time>=420&&a.time<=1020)
 put('shHow',$('shBest').disabled?'Kiểm tra số tấm trong MPPT, số vị trí trên mái và khung giờ có nắng.':'Chọn '+count+' vị trí theo số tấm MPPT. Xếp hạng theo tổng tỷ lệ bị che mỗi 30 phút từ 7h đến 17h ngày này, các mốc nắng có trọng số bằng nhau. Khi đổi ngày hoặc vị trí, bấm lại để xếp hạng mới.')
}
$('shSetup').onclick=()=>$('shView').scrollIntoView({block:'start'})
$('shView').onclick=()=>($('rError').hidden?$('shSetup'):$('rError')).scrollIntoView({block:'start'})
function setMinute(v){if(playing)motion9(false,spin);$('shMinute').value=v;put('notice','');shNow()}
$('shMinute').oninput=e=>setMinute(e.target.value)
for(let btn of $('roof').querySelectorAll('[data-minute]'))btn.onclick=()=>setMinute(btn.dataset.minute)
for(let btn of $('roof').querySelectorAll('[data-day]'))btn.onclick=()=>{$('shDate').value=($('shDate').value.slice(0,4)||'2026')+'-'+btn.dataset.day;refresh(false)}
$('shToggle').onclick=()=>{if(playing)motion9(false,spin);hiddenShade=!hiddenShade;shNow()}
$('shBest').onclick=()=>{
 if(!current||$('shBest').disabled)return
 let n=+$('countPV').value
 off=new Set(current.ranking.slice(n).map(v=>v.i));paint()
 put('notice','Đã chọn '+n+' vị trí theo bóng trong ngày.')
}
$('shExport').onclick=()=>{
 if(!current)return
 let {o,plan,slots,tick}=current
 let pic=projected8(roofDraw(o,plan,slots,off,true),tick,off,slots,shConfig())
 download('svg','image/svg+xml;charset=utf-8',pic.s)}
$('shCsv').onclick=()=>{
 if(!current)return
 const cfg=shConfig(),num=n=>n===null?'':String(+n.toFixed(6)).replace('.',',')
 let head='Ngày;Giờ UTC+7;Vĩ độ;Kinh độ;Độ nghiêng;Hướng lên;Góc cao;Phương vị;Số tấm;Số tấm bị che;Diện tích che (m²);Tỷ lệ che (%);Trạng thái'
 let rows=current.series.map(v=>[cfg.date,hour8(v.time),num(cfg.lat),num(cfg.lon),num(cfg.tilt),num(cfg.up),num(v.elev),num(v.az),v.count,v.percent===null?'':v.ids.length,v.percent===null?'':num(v.sum*current.o.long*current.o.short/1e6),num(v.percent),v.state==='day'?'Mặt trước':v.state==='night'?'Dưới chân trời':'Phía sau'].join(';'))
 download('csv','text/csv;charset=utf-8','\uFEFF'+head+'\r\n'+rows.join('\r\n'))}

function obOptions(sel,key){for(let [k,[name]] of Object.entries(obItems))sel.add(new Option(name,k));sel.value=obKey(key)}
obOptions($('obNew'),'tank')
const obKinds=()=>Array.from($('rObstacles').querySelectorAll('select'),s=>s.value)
$('obClear').onclick=()=>{if(confirm('Xóa mọi vật cản và xếp lại các tấm pin?')){zones([]);refresh()}}
function zones(list,kinds=obKinds()){
 $('obClear').hidden=!list.length
 $('obEmpty').hidden=!!list.length
 $('rObstacles').replaceChildren()
 list.forEach((values,i)=>{
  let a=document.createElement('div');a.className='areas'
  a.innerHTML='<div class="row"><b>V'+(i+1)+' · Vật cản</b><button class="remove" type="button">Xóa</button></div><select aria-label="Loại vật cản V'+(i+1)+'"></select><div id="z'+i+'" class="pair"></div>'
  $('rObstacles').append(a);obOptions(a.querySelector('select'),kinds[i])
  a.querySelector('button').onclick=()=>{let cur=obsList();let types=obKinds();types.splice(i,1);cur.splice(i,1);zones(cur,types);refresh()}
  ;['X','Y','Rộng','Dài','Cao'].forEach((name,j)=>field('z'+i,'rz'+i+'_'+j,name,values[j]??0,(j<2||j===4)?0:.01,50,'m',.001))
 })
 $('rAdd').disabled=list.length>=10
}
function restore(v){
 stop9();cam=initialCam();three=v.three!==false
 const a=v.cam||{}
 if(Number.isFinite(a.yaw))cam.yaw=wrap9(a.yaw)
 if(Number.isFinite(a.pitch))cam.pitch=clamp9(a.pitch,10,89)
 if(Number.isFinite(a.zoom))cam.zoom=clamp9(a.zoom,.7,3)
 if(Number.isFinite(a.panX)&&Number.isFinite(a.panY)){cam.panX=a.panX;cam.panY=a.panY;limitPan9()}
 cam.ids=a.ids===true;buttons9()
 for(let id of shFields)$(id).value=v[id]??shDefault[id];hiddenShade=false
 for(let id of Object.keys(defaults))if($(id)&&id.startsWith('r'))$(id).value=v[id]??defaults[id]
 if($('rModel').selectedIndex<0)$('rModel').value='7'
 outline=validOutline(v.outline)?copyPoints(v.outline):null;syncBorder()
 mode=['portrait','landscape','auto'].includes(v.mode)?v.mode:'auto';off=new Set(v.off||[]);zones(v.obs||[],Array.isArray(v.kinds)?v.kinds:[]);refresh(false)}
function readRoof(){
 if(!$('shDate').validity.valid)throw Error('Chọn ngày hợp lệ trong khoảng 2000–2099.')
 const wpIndex=$('rModel').value,model=lib.panels[wpIndex],custom=!model,way=$('rWay').value
 $('rCustom').hidden=!custom;$('rLane').hidden=$('rLaneTip').hidden=way==='off'
 put('rLaneTip',way==='y'?'Vị trí tính từ cạnh trái tới mép trái lối đi.':'Vị trí tính từ cạnh trên tới mép trên lối đi.')
 let short=custom?+$('rWidth').value:1134,long=custom?+$('rHeight').value:model.idx?1762:2382,wp=custom?+$('rWp').value:model.par.powerPV
 let name=custom?'Tấm tùy chỉnh':model.brand+' '+model.model
 put('rSpec',custom?'Nhập hai cạnh khung tấm pin theo mm.':short+' × '+long+' mm · '+wp+' Wp')
 let invalid=Array.from($('rForm').querySelectorAll('input')).find(e=>!e.closest('#rLane[hidden],#rCustom[hidden]')&&!e.validity.valid)
 if(invalid)throw Error('Kiểm tra ô '+invalid.closest('label').firstChild.textContent+'. Nhập từ '+invalid.min+' đến '+invalid.max+(invalid.step==='1'?' bằng số nguyên.':invalid.step==='any'?'.':' với tối đa 3 chữ số thập phân.'))
 let W=mm('rW'),H=mm('rH'),pad=mm('rPad'),lane=mm('rWidthLane'),pos=mm('rPos'),gap=+$('rGap').value
 if(short>long)throw Error('Cạnh ngắn phải nhỏ hơn hoặc bằng cạnh dài.')
 if(2*pad>=Math.min(W,H))throw Error('Mép chừa hai bên đã chiếm hết chiều rộng hoặc chiều dài mái.')
 if(way!=='off'&&lane+pos>(way==='y'?W:H))throw Error('Lối đi vượt khỏi mái. Giảm chiều rộng hoặc điều chỉnh vị trí mép đầu.')
 let types=obKinds(),obs=obsList().map((values,i)=>{let [x,y,w,h,height]=values.map(n=>Math.round(n*1000));return {x,y,w,h,height,kind:types[i]}})
 obs.forEach((a,i)=>{if(a.x+a.w>W||a.y+a.h>H)throw Error('Vùng V'+(i+1)+' vượt khỏi mái. Sửa vị trí hoặc kích thước vùng.')})
 if(Math.floor(W/short)*Math.floor(H/long)>2200)throw Error('Bản vẽ quá lớn. Hãy chia mái thành nhiều vùng nhỏ hơn.')
 let poly=outline?.map(([x,y])=>[Math.round(x*W),Math.round(y*H)])
 if(poly&&outlineArea(poly)<0)poly.reverse()
 if(poly&&!validOutline(poly.map(([x,y])=>[x/W,y/H])))throw Error('Hai đỉnh quá gần nhau hoặc đường biên bị cắt. Vui lòng vẽ lại.')
 return {W,H,pad,gap,short,long,wp,way,lane,pos,obs,model,name,poly}
}
function refresh(reset=true){
 stop9()
 if(reset)off.clear()
 put('notice','')
 let o
 try{o=readRoof()}catch(e){current=null;$('rError').hidden=false;put('rError',e.message);$('rOut').hidden=true
 if(!$('roof').hidden)$('save').disabled=$('pdf').disabled=true;return}
 $('rError').hidden=true;$('rOut').hidden=false;if(!$('roof').hidden)$('save').disabled=$('pdf').disabled=false
 let plan=roofSolve(o),slots=plan.packs[mode]
 off=new Set([...off].filter(i=>Number.isInteger(i)&&i>=0&&i<slots.length))
 current={o,plan,slots};paint()}
function paint(){
 if(!current)return
 let {o,plan,slots}=current,chosen=slots.filter((a,i)=>!off.has(i)),n=chosen.length,N=plan.packs.auto.length
 let used=n*o.long*o.short,full=o.poly?Math.abs(outlineArea(o.poly)):o.W*o.H
 current.chosen=chosen
 for(let [key,id] of [['portrait','rPor'],['landscape','rLan'],['auto','rMix']])put(id,plan.packs[key].length+' tấm')
 for(let button of $('roof').querySelectorAll('[data-or]'))button.setAttribute('aria-pressed',button.dataset.or===mode)
 put('rN',n+' tấm');put('rFit','Đã bỏ '+off.size+' / '+slots.length);put('rKW',power(n,o));put('rMax','Tốt nhất '+power(N,o));put('rSurface',area(used));put('rRatio',fmt(100*used/full,1)+'% toàn mái')
 put('rName',o.name)
 let countD=chosen.filter(a=>a.h>=a.w).length
 put('rModeInfo',o.short===o.long?n+' tấm vuông':countD+' dọc · '+(n-countD)+' ngang')
 put('rApplyNote',!o.model?'Tấm tùy chỉnh chỉ dùng để bố trí. Chọn mã thư viện để chuyển thông số điện.':n>999?'MPPT hỗ trợ tối đa 999 tấm.':!n?'Chưa chọn tấm nào.':'Chuyển '+n+' tấm × '+o.wp+' Wp, giữ inverter hiện tại.')
 $('rApply').disabled=!n||n>999||!o.model
 let target=+$('countPV').value
 $('rTarget').hidden=!$('countPV').validity.valid||target>=slots.length
 put('rTarget','Chọn '+target+' tấm như MPPT')
 $('rRestore').hidden=!off.size
 let warnings=[]
 if(o.poly&&o.obs.some(a=>!roofIntervals(o.poly,a.y,a.y+a.h,0).some(([l,r])=>a.x>=l&&a.x+a.w<=r)))warnings.push('Có vật cản ngoài đường biên. Kéo lại hoặc xóa nếu không cần mô phỏng bóng từ bên ngoài.')
 if(!N)warnings.push('Không đủ chỗ đặt trọn một tấm. Hãy xem lại khoảng chừa, lối đi và vật cản.')
 else if(!slots.length)warnings.push('Hướng này không đặt được tấm nào. Thử Tự phối.')
 if(plan.aisle&&o.obs.some(a=>roofArea(plan.aisle,[a])>0))warnings.push('Vật cản lấn lối đi. Di chuyển vùng cam trước khi dùng phương án này.')
 $('rCaution').hidden=!warnings.length;put('rCaution',warnings.join(' '))
 $('rAreaDetails').innerHTML=[['Tổng mặt mái',area(full)],[(o.poly?'≈ ':'')+'Dải chừa quanh mép',area(full-(plan.inner??plan.box.w*plan.box.h))],[(o.poly?'≈ ':'')+'Lối đi và vật cản trong mép',area(plan.blocked)],[(o.poly?'≈ ':'')+'Có thể bố trí',area(plan.usable)],['Diện tích tấm đã chọn',area(used)],[(o.poly?'≈ ':'')+'Còn trống, gồm khe hở',area(Math.max(0,plan.usable-used))]].map(([l,r])=>'<div class="rLine"><span>'+l+'</span><b>'+r+'</b></div>').join('')
 shDay();shNow()
}
$('rForm').onsubmit=e=>e.preventDefault()
$('rForm').oninput=e=>{
 let id=e.target.id
 if(id==='rW'||id==='rH')drawBorder()
 if(id==='obNew')return
 if(id==='shCity'){let loc=radPlaces[+$('shCity').value];if(loc){$('shLat').value=loc[0];$('shLon').value=loc[1]}}
 if(id==='shLat'||id==='shLon')$('shCity').value='6'
 if(e.target.closest('#rObstacles select')||shFields.includes(id)||/^rz\d+_4$/.test(id)){refresh(false);return}
 if(id==='rWay'||id==='rW'||id==='rH'||id==='rWidthLane'){
 let dim=mm($('rWay').value==='y'?'rW':'rH')
 if(id==='rWay'||mm('rPos')+mm('rWidthLane')>dim)$('rPos').value=Math.max(0,Math.floor((dim-mm('rWidthLane'))/2))/1000}
 refresh()}
$('rAdd').onclick=()=>{
 let list=obsList();if(list.length>=10)return
 let key=$('obNew').value,[,wide,long,tall]=obItems[key],w=Math.min(mm('rW'),wide*1000),h=Math.min(mm('rH'),long*1000)
 list.push([Math.max(0,Math.floor((mm('rW')-w)*(.12+.14*(list.length%5))))/1000,Math.max(0,Math.floor((mm('rH')-h)*(.3+.14*(list.length%4))))/1000,w/1000,h/1000,tall]);zones(list,[...obKinds(),key]);refresh()}
$('rReset').onclick=()=>restore(defaults)
$('rTarget').onclick=()=>{
 if(!current)return
 let target=+$('countPV').value
 off=new Set(current.slots.map((a,i)=>i).filter(i=>i>=target));paint();put('notice','Đã chọn '+target+' vị trí đầu tiên. Có thể chỉnh từng tấm.')}
$('rRestore').onclick=()=>{off.clear();paint();put('notice','')}
for(let b of $('roof').querySelectorAll('[data-or]'))b.onclick=()=>{if(mode!==b.dataset.or){mode=b.dataset.or;refresh()}}
const canvas=$('rCanvas')
function toggleCell(e){
 let hit=e.target.closest('[data-cell]');if(!hit||!current||drag)return
 let i=+hit.dataset.cell
 if(off.has(i))off.delete(i);else off.add(i)
 paint();put('notice','')
 if(e.type==='keydown')canvas.querySelector('[data-cell="'+i+'"]')?.focus({preventScroll:true})}
canvas.addEventListener('click',toggleCell)
canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleCell(e)}})
canvas.addEventListener('pointerdown',e=>{
 let hit=e.target.closest('[data-ob]');if(!hit||!current||drag||e.button!==0)return
 let i=+hit.dataset.ob
 drag={i,id:e.pointerId,x:e.clientX,y:e.clientY,scale:current.drawing.k*canvas.getBoundingClientRect().width/880,zone:current.o.obs[i]}
 canvas.setPointerCapture(e.pointerId);e.preventDefault()})
canvas.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId||!current)return
 let {x,y,i,zone,scale}=drag,o=current.o
 let coord=(start,delta,limit)=>Math.min(limit,Math.max(0,Math.round((start+delta/scale)/10)*10))/1000
 $('rz'+i+'_0').value=coord(zone.x,e.clientX-x,o.W-zone.w)
 $('rz'+i+'_1').value=coord(zone.y,e.clientY-y,o.H-zone.h)
 refresh()})
for(let ev of ['lostpointercapture','pointercancel','pointerup'])canvas.addEventListener(ev,e=>{if(drag?.id===e.pointerId)drag=null})
function roofValues10(){
 let v={mode,outline,obs:obsList(),kinds:obKinds(),off:[...off],three,cam};for(let id of shFields)v[id]=$(id).value
 for(let id of Object.keys(defaults))if(id.startsWith('r')&&$(id))v[id]=$(id).value
 return v}
function saveRoof(){
 if(!current)return
 let v=roofValues10()
 try{localStorage.setItem(roofKey,JSON.stringify(v));put('notice','Đã lưu mặt mái trên trình duyệt này')}catch{put('notice','Trình duyệt đã chặn lưu dữ liệu.')}}
function download(ext,type,content,prefix='Tai-Solar-Mat-mai'){
 const a=document.createElement('a');const outBlob11=new Blob([content],{type});a.download=prefix+'.'+ext;offer11(a,outBlob11)}
$('rSvg').onclick=()=>{if(current){let {o,plan,slots}=current;download('svg','image/svg+xml;charset=utf-8',roofDraw(o,plan,slots,off,true).s)}}
$('rDxf').onclick=()=>{if(current){let {o,plan,chosen}=current;download('dxf','application/dxf',roofDXF(o,plan,chosen))}}
$('rApply').onclick=()=>{
 if(!current||$('rApply').disabled)return
 let {o,chosen}=current
 lib.fill('p',o.model);lib.preview();$('countPV').value=chosen.length;lib.applyEq(true,false)
 let ready=false
 if(showPV()&&!$('pick').disabled){$('pick').click();ready=true}
 put('notice','Đã chuyển '+chosen.length+' tấm. '+(ready?'Đã chia chuỗi sơ bộ. Kiểm tra cảnh báo.':'Kiểm tra lại phân bổ MPPT.'))
}
for(let id of ['eqTab','wireTab','designTab','energyTab','batTab']){
 let old=$(id).onclick;$(id).onclick=()=>{stop9();if(wide)wide9(false);$('roof').hidden=true;$('roofTab').setAttribute('aria-pressed','false');old()}}
$('roofTab').onclick=()=>{
 for(let id of ['wire','designer','bat','oldPV','equipment'])$(id).hidden=true
 for(let id of ['wireTab','designTab','energyTab','batTab','eqTab'])$(id).setAttribute('aria-pressed','false')
 $('roof').hidden=false;$('save').hidden=false;$('save').onclick=saveRoof;$('roofTab').setAttribute('aria-pressed','true')
 put('leadPV','Bản 1.0.1 · 3D Solar Designer · Mô phỏng mái và bóng che');refresh(false)}
$('rPickModel').onclick=()=>{if($('rModel').value!==String(lib.panels.indexOf(lib.selected('p')))){$('rModel').value=lib.panels.indexOf(lib.selected('p'));off.clear()}$('roofTab').click()}
if(typeof bridge10!=='undefined')Object.assign(bridge10,{readRoof:roofValues10,restoreRoof:restore,config:shConfig,stop:stop9,current:()=>current,roofFields:defaultsList,freshRoof:{...defaults,...shDefault}})
let savedRoof=null;try{savedRoof=JSON.parse(localStorage.getItem(roofKey)||localStorage.getItem('tai-roof08')||localStorage.getItem('tai-roof07'))}catch{}
try{restore(savedRoof||defaults)}catch{restore(defaults)}
$('roofTab').click()
}

/* Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
 */
const fonts10=[["AAEAAAALAIAAAwAwT1MvMvN4OpsAAAE4AAAAYGNtYXC6zeq5AAAJLAAABCpnYXNwAAAAEAAAb0QAAAAIZ2x5Zls4/+AAABEkAABcKGhlYWQxEHPQAAAAvAAAADZoaGVhD/wPAAAAAPQAAAAkaG10eHY+2ggAAAGYAAAHlGxvY2EBDhhvAAANWAAAA8xtYXhwAfUAyAAAARgAAAAgbmFtZSV+Pg8AAG1MAAAB2HBvc3T+pwCMAABvJAAAACAAAQAAAAQAQm5Onk9fDzz1AAMIAAAAAADidoeQAAAAAOdGoBz+cP4TCckI1wAAAAMAAgAAAAAAAAABAAAHwP4SAAAKr/5w/FoJyQgAAAAAAAAAAAAAAAAAAAAB5QABAAAB5QBkAAcAYgAEAAEAAAAAAAAAAAAAAAAABAABAAQFIAGQAAUAAAUzBM0AAACaBTMEzQAAAs0AjAKfAAACAAUDAAAAAgAEoAAAjwAAgGMAAAAAAAAAAFJTTVMAwAAgJxMHwP4SAAAI3QKUAAABkwAAAAAEXgXSAAAAIAAMBUABSAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQFhQA0BYUANAWFADQH8wA0BTwAtAXYAHoF2AB6BdgAegXYAHoF2AB6BdgAegXGALQFxgC0BM8AtATPALQEzwC0BM8AtATPALQEzwC0BM8AtATPALQEzwC0BM8AtATPALQEzwC0BM8AtATPALQEzwC0BM8AtATPALQEzwC0BLkAtAX4AHoF+AB6BfgAegX4AHoF+AB6BfIAtAXyALQGNgBiAiYAtAIm/8oCJgALAiYAtAIm/9ICJv/wAib//gIm//ECJgAVAiYAlgImAGwCJgCZBJEAZASRAGQFYAC0BWAAtASGALQEhgC0BIYAtASGALQEwgAyBzoAtAYHALQGBwC0BgcAtAYHALQGBwC0BgcAtAYeAHoGHgB6Bh4AegYeAHoGGAB6Bh4AegYeAHoGHgB6Bh4AegYeAHoGHgB6Bh4AegYeAHoGHgB6Bh4AegYeAHoGHgB6Bh4AegYYAHoGGAB6BhgAegYYAHoGGAB6CAoAegUcALQGHgB6BSYAtAUmALQFJgC0BSYAtAUiAHQFIgB0BSIAdAUiAHQFIgB0BSoAYgUqAGIFKgBiBfQAtAXuALQF9AC0BfQAtAX0ALQF9AC0BfQAtAX0ALQF9AC0BfQAtAX0ALQF9AC0BfQAtAX0ALQF7gC0Be4AtAXuALQF7gC0Be4AtAWFADQH4gA0B+IANAV1ADkFbgA0BW4ANAVuADQFbgA0BW4ANAVuADQFbgA0BW4ANAUIAHoFCAB6BQgAegUIAHoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaBH4AWgR+AFoEfgBaB1cAWgTmAJ4E5gCeBJIAaASSAGgEkgBoBJIAaASSAGgEkgBoBOYAaATmAGgFrgBoBOYAaASqAGgEqgBoBKoAaASqAGgEqgBoBKoAaASqAGgEqgBoBKoAaASqAGgEqgBoBKoAaASqAGgEqgBoBKoAaASqAGgEqgBoBKoAaALqAOgC9gAUAoQAngToAGgE6ABoBOgAaAToAGgE6ABoBLsAngS7AAkEu/+3AfAAfAHwAJ4B8P+wAfD/1gHw//EB8ACeAfD/uAHw/+QB8P/XAfD/9QHwAFIB8AB8AfD/5gPgAHwB8P/mAfD/twRkAJ4EZACeAfAAngHw//QC4ACeAfAAngHwAEgCuACeBwIAngS6AJ4EugCeBLoAngS6AJ4EugCeBLoAngTMAGgEzABoBMwAaATMAFMExgBoBMwAaATMAGgEzABoBMwAaATMAGgEzABoBMwAaATMAGgEzABoBMwAaATMAGgEzABoBMwAaATGAGgExgBoBMYAaATGAGgExgBoB/8AaATmAJ4E5gBoAwMAngMDAJ4DAwBIAwMAagQ5AGwEOQBsBDkAbAQ5AGwEOQBsBO4AtAKeABQCngAUAp4AFAMCABQEuwCeBLsAngS7AJ4E9QCeBLAAngS7AJ4EuwCeBLsAngS7AJ4EuwCeBLsAngS7AJ4EuwCeBLsAngS7AJ4E9QCeBPUAngT1AJ4E9QCeBPUAngR/ADYGjABGBowARgReAEEEfwA2BH8ANgR/ADYEfwA2BH8ANgR/ADYEfwA2BH8ANgRrAH4EawB+BGsAfgRrAH4FFgCoBXMANAWDAIYGKQB6BKkAaATEAJ4FxABoBSIAdASSAGgEZgAeBOMAbgVVADQFDAB6A0EAYAThAJoE8QB9BSsAeAS/AIAE9gB6BIcAYgTzAHoE9gB6BScAaAJNAKACTQCgBBcAUgQXAGYC6wDaAusAYALrAOIC6wB7A2kAkANpAHsHugB6BREAIgXMAHgC4gAuAqkBBgIpAMAC4gAuA64AkAQAAAAIAAAABIABAAIWAKACFgCgAmYA0gO6ANIDhgCgA4YAoAJOAIACTgCgBuoAoAJOAKACagCAAk4AoAMTAGQDEwBQBKkAZASpAFAFSwCuBUsA7QVLAM4FSwDOBUsA4gVLAMMFSwDSBUsA0gVLANIFSwDOBUsApwVLAKYFSwDgA6YAAAPFAFIEAgByBVQAZAdQAKgDpQCCA6EAQwPcAE4E0gBuBIwAegOtAF0CbwBjA4kAcAORAGcDrQBdAm8AYwOJAHADkQBnAYn+cAIbAEsC8QBjAw0AZAMhAFsGxwBLBmsASwcOAGQH2wDmCq8A5gKVAKgD+ACqApUAlgS6ARQD0gDUAiUAmwAAAG4AAACoAAAAlgAAANQAAADiAkAAAAJAAAAHogEABxMA3gXhABQF4QAUBrcAtASAALQFKgBiBDQAngAAARQAAAB6AAAAZgAAAGYAAABjAAAAKgAAAGQAAACbAAAAXgAAACoDAABjAwAAWQMAAGMDQABmA0AAZgNAAGYDQABmAiYAxgScAAYEyQBSAAAAYwIpAF4DMwBAAicAXgJGAF4DngCMA5EAMgNpADICBgAAAukAAAImAKYAAAACAAAAAwAAABQAAwABAAAAFAAEBBYAAAA4ACAABAAYAC8AOQB+AKwBSAF/AaEBsAOUA6MDqQOyA8Ye+SAUIBkgHSAiICYgMCCDIKwhkiISIkgiZScT//8AAAAgADAAOgCgAK4BSgGgAa8DlAOjA6kDsgPGHqAgEyAYIBwgIiAmIDAggCCrIZIiEiJIImQnE///AAABKAAAAAAAAAAAAAAAAP25/av9pv2f/YwAAOFi4WDhYOFV4VrhgOEjAADgLN9830rfJtqsAAEAOAAAAFQA3AD0AigCkgKUAAAAAAAAAAAAAAKMAAAAAAAAAAAAAAAAAAADMAAAAAAAAAAAAAAAAAG8AWMBewFuAVMBrwFiAXoBZwFoAZcBjQF+AXQBfwFwAYEBggGIAYwBiQFlAW0AAQAYABkAHwAhADMANAA5ADwASABKAEwAUQBSAFgAcABxAHIAdgB7AH4AkQCSAJQAlQCdAWkBcwFqAZYBlQGzAKEAuAC6AMAAxADXANkA3gDhAO8A8QDzAPkA+gEAARgBGQEaAR4BJAEoATwBPQE/AUABSAFrAXEBbAGTAb0BZAFUAVYBbwFVAXIBngG0AZkBmwGGAZQBmAG1AZoBkQGhAaIBsQEsAZ0BgwG2AaABnAGHAa0BrAGuAWYABAAFAAYAAwACAAcAFwAaACIAIwAkACUAPgA/AEAAPQHBAFMAXQBeAF8AWgBZAY8AWwCAAIEAggCDAJYBTAEjALEAogCpALYArwC1ALcAuwDGAMcAyADFAOUA5gDnAOMBUAD7AQUBBgEHAQIBAQGQAQMBLQEuAS8BKQFCALkBQQAIALMACQCjAAoAtAAbALwAHAC9AB0AvgAeAL8AIADCAcAAwQAmAMkAJwDKACgAywApAMwAKgDNADUA2gA2ANsANwDcADgA3QA6AOAAOwDfAEEA5ABCAOgAQwDpAEQA6gBFAOIBwgDuAEkA8ABLAPIBxQBNAPYATgD3AE8A+AHDAPUAUAD0AFQA/QBVAP4AVgD/AFcA/ABgAQgAYQEJAGIBCgBvARcAcwEbAHQBHAB1AR0AdwEfAHgBIAB5ASEAegEiAHwBJgB9AScBxAElAIQBKgCFATAAhgExAIcBMgCIATMAiQE0AJMBPgCXAUMAmACeAUkAnwFKAKABSwDYAFwBBAB/ASsACwCwAAwAsgANAKoADgCsAA8ArQAQAK4AEQCrABIApAATAKYAFACnABUAqAAWAKUAKwDOACwAzwAtANAALgDRAC8A0gAwANMAMQDUADIA1QBGAOsARwDsAGMBCwBkAQwAZQENAGYBDgBnAQ8AaAEQAGkBEQBqARIAawETAGwBFABtARUAbgEWAIoBNQCLATYAjAE3AI0BOACOATkAjwE6AJABOwCZAUQAmgFFAJsBRgCcAUcAwwFXAAAAAAAAACUAMQA9AEkAVQBhAG0AeQCFAJEAnQCpALUAwQDNANkA6QD1AQEBDQEZASkBTgGLAcUB0QHdAekB9QIBAi8COwJSAl4CagJ2AoICjgKaAqYCsgK+AsoC1gLiAu4C+gMGAxIDIgM3A3UDgQONA5kDpQO8A8gD5wP1BAEEDQQZBCUEMQQ9BEkEVARgBGwEeASVBKEEzgTaBOkE9QUBBQ0FGAVfBYwFmAWkBbAFvAYBBjkGRQZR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",{"32":[444,281],"33":[355,288],"34":[379,466],"35":[366,633],"36":[339,642],"37":[431,982],"38":[354,644],"39":[378,300],"40":[359,365],"41":[360,365],"42":[407,501],"43":[397,662],"44":[382,288],"45":[372,460],"46":[383,288],"47":[368,360],"48":[344,631],"49":[345,407],"50":[346,610],"51":[347,618],"52":[348,646],"53":[349,593],"54":[350,620],"55":[351,566],"56":[352,619],"57":[353,620],"58":[385,288],"59":[386,302],"60":[392,662],"61":[396,662],"62":[393,662],"63":[357,511],"64":[365,966],"65":[1,690],"66":[24,654],"67":[25,730],"68":[31,722],"69":[33,601],"70":[51,590],"71":[52,746],"72":[57,743],"73":[60,269],"74":[72,571],"75":[74,672],"76":[76,565],"77":[81,903],"78":[82,753],"79":[88,765],"80":[112,639],"81":[113,765],"82":[114,644],"83":[118,642],"84":[123,646],"85":[126,744],"86":[145,690],"87":[146,985],"88":[148,682],"89":[149,679],"90":[157,629],"91":[361,365],"92":[371,360],"93":[362,365],"94":[406,471],"95":[405,456],"96":[435,323],"97":[161,562],"98":[184,612],"99":[186,571],"100":[192,612],"101":[196,583],"102":[215,370],"103":[217,613],"104":[222,591],"105":[225,242],"106":[239,242],"107":[241,549],"108":[243,242],"109":[249,876],"110":[250,591],"111":[256,600],"112":[280,612],"113":[281,612],"114":[282,376],"115":[286,528],"116":[292,327],"117":[296,591],"118":[316,562],"119":[317,818],"120":[319,546],"121":[320,562],"122":[328,552],"123":[363,426],"124":[369,333],"125":[364,426],"126":[403,662],"160":[445,281],"161":[356,288],"162":[340,571],"163":[342,611],"164":[367,725],"165":[341,550],"166":[370,270],"167":[414,568],"168":[436,591],"169":[409,914],"170":[411,454],"171":[390,583],"172":[404,662],"174":[408,666],"175":[437,478],"176":[410,456],"177":[401,662],"178":[417,442],"179":[418,446],"180":[433,323],"181":[300,586],"182":[413,603],"183":[387,288],"184":[438,268],"185":[416,304],"186":[412,482],"187":[391,583],"188":[429,802],"189":[428,847],"190":[430,882],"191":[358,511],"192":[4,690],"193":[5,690],"194":[6,690],"195":[3,690],"196":[2,690],"197":[7,690],"198":[23,994],"199":[26,730],"200":[34,601],"201":[35,601],"202":[36,601],"203":[37,601],"204":[62,269],"205":[63,269],"206":[64,269],"207":[61,269],"208":[449,735],"209":[83,753],"210":[93,765],"211":[94,765],"212":[95,765],"213":[90,765],"214":[89,765],"215":[399,662],"216":[91,765],"217":[128,744],"218":[129,744],"219":[130,744],"220":[131,744],"221":[150,679],"222":[332,636],"223":[291,616],"224":[177,562],"225":[162,562],"226":[169,562],"227":[182,562],"228":[175,562],"229":[181,562],"230":[183,917],"231":[187,571],"232":[198,583],"233":[199,583],"234":[200,583],"235":[197,583],"236":[229,242],"237":[230,242],"238":[231,242],"239":[227,242],"240":[336,583],"241":[251,591],"242":[261,600],"243":[262,600],"244":[263,600],"245":[258,600],"246":[257,600],"247":[400,662],"248":[259,600],"249":[301,591],"250":[302,591],"251":[303,591],"252":[297,591],"253":[322,562],"254":[185,612],"255":[321,562],"256":[8,690],"257":[179,562],"258":[9,690],"259":[163,562],"260":[10,690],"261":[180,562],"262":[27,730],"263":[188,571],"264":[28,730],"265":[189,571],"266":[29,730],"267":[190,571],"268":[30,730],"269":[191,571],"270":[32,722],"271":[194,710],"272":[448,735],"273":[193,612],"274":[38,601],"275":[201,583],"276":[39,601],"277":[202,583],"278":[40,601],"279":[203,583],"280":[41,601],"281":[204,583],"282":[42,601],"283":[205,583],"284":[53,746],"285":[218,613],"286":[54,746],"287":[219,613],"288":[55,746],"289":[220,613],"290":[56,746],"291":[221,613],"292":[58,743],"293":[224,591],"294":[59,776],"295":[223,591],"296":[65,269],"297":[228,242],"298":[66,269],"299":[232,242],"300":[67,269],"301":[233,242],"302":[68,269],"303":[234,242],"304":[69,269],"305":[226,242],"306":[450,839],"307":[238,484],"308":[73,571],"309":[240,242],"310":[75,672],"311":[242,549],"312":[453,525],"313":[77,565],"314":[246,242],"315":[78,565],"316":[247,242],"317":[79,565],"318":[248,340],"319":[451,562],"320":[245,359],"321":[80,595],"322":[244,242],"323":[84,753],"324":[253,591],"325":[85,753],"326":[254,591],"327":[86,753],"328":[255,591],"330":[87,753],"331":[252,591],"332":[96,765],"333":[264,600],"334":[97,765],"335":[265,600],"336":[98,765],"337":[266,600],"338":[111,1005],"339":[279,1000],"340":[115,644],"341":[283,376],"342":[116,644],"343":[284,376],"344":[117,644],"345":[285,376],"346":[119,642],"347":[287,528],"348":[120,642],"349":[288,528],"350":[121,642],"351":[289,528],"352":[122,642],"353":[290,528],"354":[124,646],"355":[294,327],"356":[125,646],"357":[295,376],"358":[452,646],"359":[293,327],"360":[132,744],"361":[298,591],"362":[133,744],"363":[304,591],"364":[134,744],"365":[305,591],"366":[135,744],"367":[306,591],"368":[136,744],"369":[307,591],"370":[137,744],"371":[308,591],"372":[147,985],"373":[318,818],"374":[151,679],"375":[323,562],"376":[152,679],"377":[158,629],"378":[329,552],"379":[159,629],"380":[330,552],"381":[160,629],"382":[331,552],"383":[216,314],"416":[92,762],"417":[260,597],"431":[127,741],"432":[299,620],"916":[333,681],"931":[334,689],"937":[335,770],"946":[337,596],"966":[338,721],"7840":[11,690],"7841":[176,562],"7842":[12,690],"7843":[178,562],"7844":[13,690],"7845":[170,562],"7846":[14,690],"7847":[172,562],"7848":[15,690],"7849":[173,562],"7850":[16,690],"7851":[174,562],"7852":[17,690],"7853":[171,562],"7854":[18,690],"7855":[164,562],"7856":[19,690],"7857":[166,562],"7858":[20,690],"7859":[167,562],"7860":[21,690],"7861":[168,562],"7862":[22,690],"7863":[165,562],"7864":[43,601],"7865":[206,583],"7866":[44,601],"7867":[207,583],"7868":[45,601],"7869":[208,583],"7870":[46,601],"7871":[209,583],"7872":[47,601],"7873":[210,583],"7874":[48,601],"7875":[211,583],"7876":[49,601],"7877":[212,583],"7878":[50,601],"7879":[213,583],"7880":[70,269],"7881":[235,242],"7882":[71,269],"7883":[236,242],"7884":[99,765],"7885":[267,600],"7886":[100,765],"7887":[268,600],"7888":[101,765],"7889":[269,600],"7890":[102,765],"7891":[270,600],"7892":[103,765],"7893":[271,600],"7894":[104,765],"7895":[272,600],"7896":[105,765],"7897":[273,600],"7898":[106,762],"7899":[274,597],"7900":[107,762],"7901":[275,597],"7902":[108,762],"7903":[276,597],"7904":[109,762],"7905":[277,597],"7906":[110,762],"7907":[278,597],"7908":[138,744],"7909":[309,591],"7910":[139,744],"7911":[310,591],"7912":[140,741],"7913":[311,620],"7914":[141,741],"7915":[312,620],"7916":[142,741],"7917":[313,620],"7918":[143,741],"7919":[314,620],"7920":[144,741],"7921":[315,620],"7922":[153,679],"7923":[324,562],"7924":[154,679],"7925":[325,562],"7926":[155,679],"7927":[326,562],"7928":[156,679],"7929":[327,562],"8211":[373,500],"8212":[374,1000],"8216":[376,261],"8217":[377,261],"8220":[380,440],"8221":[381,440],"8226":[375,562],"8230":[384,864],"8240":[432,1335],"8320":[419,459],"8321":[420,304],"8322":[421,442],"8323":[422,446],"8363":[195,612],"8364":[343,667],"8594":[446,954],"8722":[398,662],"8776":[402,662],"8804":[394,662],"8805":[395,662],"10003":[447,884]}],["AAEAAAALAIAAAwAwT1MvMvSkOtkAAAE4AAAAYGNtYXC6zeq5AAAJLAAABCpnYXNwAAAAEAAAb+QAAAAIZ2x5ZqR1xpsAABEkAABc0mhlYWQxqnPeAAAAvAAAADZoaGVhEJcPJAAAAPQAAAAkaG10eM5fsOUAAAGYAAAHlGxvY2EfkTcdAAANWAAAA8xtYXhwAfUAyAAAARgAAAAgbmFtZSPqPMsAAG34AAABzHBvc3T+wAC+AABvxAAAACAAAQAAAAQAQuzBJH1fDzz1AAEIAAAAAADidoeQAAAAAOdGoBz+cP4gCmQI2AABAAMAAgAAAAAAAAABAAAHwP4SAAALHv5w/A8KZAgAAAAAAAAAAAAAAAAAAAAB5QABAAAB5QBkAAcAYgAEAAEAAAAAAAAAAAAAAAAABAABAAQFTAK8AAUAAAUzBM0AAACaBTMEzQAAAs0AvgKfAAACAAUDAAAAAgAEoAAAjwAAgGMAAAAAAAAAAFJTTVMAoAAgJxMHwP4SAAAI3QKUAAABkwAAAAAEXgXSAAAAIAAMBUABSAX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEF+QAxBfkAMQX5ADEILgAxBUsAhwXrAF4F6wBeBesAXgXrAF4F6wBeBesAXgXHAIcFxwCHBNwAhwTcAIcE3ACHBNwAhwTcAIcE3ACHBNwAhwTcAIcE3ACHBNwAhwTcAIcE3ACHBNwAhwTcAIcE3ACHBNwAhwTcAIcE3ACHBLIAhwYBAF4GAQBeBgEAXgYBAF4GAQBeBfoAhwX6AIcGdQBLAj8AhwI//60CP//rAj8AhwI//40CP//FAj///wI//8cCPwAQAj8AfAI/AGACPwB7BK0ARAStAEQFwQCHBcEAhwSGAIcEhgCHBIYAhwSGAIcE2AAXB3QAhwYZAIcGGQCHBhkAhwYZAIcGGQCHBhkAhwYqAF4GKgBeBioAXgYqAF4GPQBeBioAXgYqAF4GKgBeBioAXgYqAF4GKgBeBioAXgYqAF4GKgBeBioAXgYqAF4GKgBeBioAXgY9AF4GPQBeBj0AXgY9AF4GPQBeCCQAXgUvAIcGNwBeBUEAhwVBAIcFQQCHBUEAhwU9AFUFPQBVBT0AVQU9AFUFPQBVBVcASwVXAEsFVwBLBdsAhwXYAIcF2wCHBdsAhwXbAIcF2wCHBdsAhwXbAIcF2wCHBdsAhwXbAIcF2wCHBdsAhwXbAIcF2ACHBdgAhwXYAIcF2ACHBdgAhwX5ADEITQAxCE0AMQXoADMF2QAxBdkAMQXZADEF2QAxBdkAMQXZADEF2QAxBdkAMQVQAHAFUABwBVAAcAVQAHAEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEBKUARASlAEQEpQBEB0gARAULAIAFCwCABLUAUQS1AFEEtQBRBLUAUQS1AFEEtQBRBQsAUQULAFEGCQBRBQsAUQTEAFEExABRBMQAUQTEAFEExABRBMQAUQTEAFEExABRBMQAUQTEAFEExABRBMQAUQTEAFEExABRBMQAUQTEAFEExABRBMQAUQMdAM4DLwAUAsIAgAUOAFEFDgBRBQ4AUQUOAFEFDgBRBPsAgAT7//cE+/9+AisAcQIrAIACK/+iAiv/ugIr/+ACKwCAAiv/ggIr//QCK/+9AisAAwIrAFUCKwBxAiv/zgRXAHECK//OAiv/ggSkAIAEpACAAisAgAIr/+4DmACAAisAgAIrADEDKQCAB00AgAT7AIAE+wCABPsAgAT7AIAE+wCABPsAgAToAFEE6ABRBOgAUQToAFEE5QBRBOgAUQToAFEE6ABRBOgAUQToAFEE6ABRBOgAUQToAFEE6ABRBOgAUQToAFEE6ABRBOgAUQTlAFEE5QBRBOUAUQTlAFEE5QBRB+cAUQULAIAFCwBRA0IAgANCAIADQgAzA0IANQR7AE4EewBOBHsATgR7AE4EewBOBUIAhwLuABQC7gAUAu4AFAOIABQE+wCABPsAgAT7AIAFRwCABQYAgAT7AIAE+wCABPsAgAT7AIAE+wCABPsAgAT7AIAE+wCABPsAgAT7AIAFRwCABUcAgAVHAIAFRwCABUcAgATMAB8GzQAfBs0AHwSkACoE0QAfBNEAHwTRAB8E0QAfBNEAHwTRAB8E0QAfBNEAHwSVAHgElQB4BJUAeASVAHgFWgCCBfEAMQWMAGwGQQBeBMsAUQTgAIAGYwBRBT0AVQS1AFEEkAAeBRwAXgV6ADoFZQBeA3MAXQUKAG4FKgBjBWkAZQT6AF0FMgBeBKcASwU1AF4FMgBeBWAAUQK0AKkCtACpBHoATwR6AGEDBACpAwQAQwMEALYDBABmA8AAjAPAAGYIIQBeBTEAFgYYAIcDGwAcAvkA7gK2ANUDGwAcA74AjAQAAAAIAAAAA8sApQJ8AKUCfAClArYAygRqAMoEUgClBEEApQKsAHcCrACpCAQAqQKsAKkCvgB3AqwAqQNzAFkDcwBLBUgAWQVIAEsFbgCmBW4AzQVuALkFbgC5BW4AxQVuALcFbgC9BW4AqwVuAL0FbgC5BW4AnQVuAJkFbgDXA88AAAPlAEUEeQCgBUwAYQdQAKgDrQBzA7YAOAPrAEIEygBPBIwAXgP3AF4CqgBvA64AYQPGAGAD9wBeAqoAbwOuAGEDxgBgAa/+cAItAFAC+QBHAxkASwMxAEwHDQBQBsQAUAdcAEsIIAC6Cx4AugLsAKkEbQCqAuwAoQT7AQoDgwCgAuoA7AAAADcAAACpAAAAoQAAAKAAAACnAeUAAAHlAAAHogEABw8AxwYUABQGFAAUBusAhwSfAIsFVwBLBLEAgAAAAQoAAACCAAAAQwAAAEMAAABdAAAAYwAAAGQAAADsAAAAQQAAAGMDaABdA2gAWANoAF0DqABDA7UAQwOoAEMDqABDAhEAnwTtABgE5wBSAAAAXQIdACwDaQBAAhwAQQJWADED2gCGA8sAMgOSADICTgAAA1AAAAJdAKMAAAACAAAAAwAAABQAAwABAAAAFAAEBBYAAAA4ACAABAAYAC8AOQB+AKwBSAF/AaEBsAOUA6MDqQOyA8Ye+SAUIBkgHSAiICYgMCCDIKwhkiISIkgiZScT//8AAAAgADAAOgCgAK4BSgGgAa8DlAOjA6kDsgPGHqAgEyAYIBwgIiAmIDAggCCrIZIiEiJIImQnE///AAABKAAAAAAAAAAAAAAAAP25/av9pv2f/YwAAOFi4WDhYOFV4VrhgOEjAADgLN9830rfJtqsAAEAOAAAAFQA3AD0AigCkgKUAAAAAAAAAAAAAAKMAAAAAAAAAAAAAAAAAAADMAAAAAAAAAAAAAAAAAG8AWMBewFuAVMBrwFiAXoBZwFoAZcBjQF+AXQBfwFwAYEBggGIAYwBiQFlAW0AAQAYABkAHwAhADMANAA5ADwASABKAEwAUQBSAFgAcABxAHIAdgB7AH4AkQCSAJQAlQCdAWkBcwFqAZYBlQGzAKEAuAC6AMAAxADXANkA3gDhAO8A8QDzAPkA+gEAARgBGQEaAR4BJAEoATwBPQE/AUABSAFrAXEBbAGTAb0BZAFUAVYBbwFVAXIBngG0AZkBmwGGAZQBmAG1AZoBkQGhAaIBsQEsAZ0BgwG2AaABnAGHAa0BrAGuAWYABAAFAAYAAwACAAcAFwAaACIAIwAkACUAPgA/AEAAPQHBAFMAXQBeAF8AWgBZAY8AWwCAAIEAggCDAJYBTAEjALEAogCpALYArwC1ALcAuwDGAMcAyADFAOUA5gDnAOMBUAD7AQUBBgEHAQIBAQGQAQMBLQEuAS8BKQFCALkBQQAIALMACQCjAAoAtAAbALwAHAC9AB0AvgAeAL8AIADCAcAAwQAmAMkAJwDKACgAywApAMwAKgDNADUA2gA2ANsANwDcADgA3QA6AOAAOwDfAEEA5ABCAOgAQwDpAEQA6gBFAOIBwgDuAEkA8ABLAPIBxQBNAPYATgD3AE8A+AHDAPUAUAD0AFQA/QBVAP4AVgD/AFcA/ABgAQgAYQEJAGIBCgBvARcAcwEbAHQBHAB1AR0AdwEfAHgBIAB5ASEAegEiAHwBJgB9AScBxAElAIQBKgCFATAAhgExAIcBMgCIATMAiQE0AJMBPgCXAUMAmACeAUkAnwFKAKABSwDYAFwBBAB/ASsACwCwAAwAsgANAKoADgCsAA8ArQAQAK4AEQCrABIApAATAKYAFACnABUAqAAWAKUAKwDOACwAzwAtANAALgDRAC8A0gAwANMAMQDUADIA1QBGAOsARwDsAGMBCwBkAQwAZQENAGYBDgBnAQ8AaAEQAGkBEQBqARIAawETAGwBFABtARUAbgEWAIoBNQCLATYAjAE3AI0BOACOATkAjwE6AJABOwCZAUQAmgFFAJsBRgCcAUcAwwFXAAAAAAAAACYAMgA+AEoAVgBiAG4AegCGAJIAngCqALYAwgDOANoA6gD2AQIBDgEaASoBTwGLAcUB0QHdAekB9QIBAjACPAJTAl8CawJ3AoMCjwKbAqcCswK/AssC1wLjAu8C+wMHAxMDIwM4A3YDggOOA5oDpgO/A8sD7AP6BAYEEgQeBCoENgRCBE4EWQRlBHEEfQScBKgE1wTjBPIE/gUKBRYFIQVnBZYFogWuBboFxgYMBkIGTgZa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",{"32":[444,237],"33":[355,338],"34":[379,552],"35":[366,649],"36":[339,655],"37":[431,1016],"38":[354,672],"39":[378,339],"40":[359,377],"41":[360,377],"42":[407,559],"43":[397,679],"44":[382,334],"45":[372,468],"46":[383,334],"47":[368,388],"48":[344,674],"49":[345,431],"50":[346,630],"51":[347,646],"52":[348,676],"53":[349,622],"54":[350,649],"55":[351,582],"56":[352,651],"57":[353,649],"58":[385,334],"59":[386,343],"60":[392,679],"61":[396,679],"62":[393,679],"63":[357,560],"64":[365,1016],"65":[1,747],"66":[24,662],"67":[25,740],"68":[31,722],"69":[33,607],"70":[51,587],"71":[52,750],"72":[57,747],"73":[60,281],"74":[72,584],"75":[74,719],"76":[76,565],"77":[81,932],"78":[82,762],"79":[88,771],"80":[112,648],"81":[113,777],"82":[114,657],"83":[118,655],"84":[123,667],"85":[126,732],"86":[145,747],"87":[146,1038],"88":[148,738],"89":[149,731],"90":[157,664],"91":[361,377],"92":[371,388],"93":[362,377],"94":[406,487],"95":[405,476],"96":[435,365],"97":[161,581],"98":[184,630],"99":[186,588],"100":[192,630],"101":[196,596],"102":[215,398],"103":[217,632],"104":[222,623],"105":[225,271],"106":[239,271],"107":[241,580],"108":[243,271],"109":[249,913],"110":[250,623],"111":[256,613],"112":[280,630],"113":[281,630],"114":[282,407],"115":[286,560],"116":[292,366],"117":[296,623],"118":[316,600],"119":[317,850],"120":[319,580],"121":[320,602],"122":[328,573],"123":[363,469],"124":[369,372],"125":[364,469],"126":[403,679],"160":[445,237],"161":[356,338],"162":[340,588],"163":[342,639],"164":[367,762],"165":[341,570],"166":[370,339],"167":[414,568],"168":[436,623],"169":[409,914],"170":[411,464],"171":[390,660],"172":[404,679],"174":[408,662],"175":[437,439],"176":[410,459],"177":[401,679],"178":[417,460],"179":[418,472],"180":[433,365],"181":[300,628],"182":[413,599],"183":[387,334],"184":[438,364],"185":[416,333],"186":[412,490],"187":[391,660],"188":[429,846],"189":[428,881],"190":[430,920],"191":[358,560],"192":[4,747],"193":[5,747],"194":[6,747],"195":[3,747],"196":[2,747],"197":[7,747],"198":[23,1022],"199":[26,740],"200":[34,607],"201":[35,607],"202":[36,607],"203":[37,607],"204":[62,281],"205":[63,281],"206":[64,281],"207":[61,281],"208":[449,760],"209":[83,762],"210":[93,771],"211":[94,771],"212":[95,771],"213":[90,771],"214":[89,771],"215":[399,679],"216":[91,771],"217":[128,732],"218":[129,732],"219":[130,732],"220":[131,732],"221":[150,731],"222":[332,669],"223":[291,657],"224":[177,581],"225":[162,581],"226":[169,581],"227":[182,581],"228":[175,581],"229":[181,581],"230":[183,910],"231":[187,588],"232":[198,596],"233":[199,596],"234":[200,596],"235":[197,596],"236":[229,271],"237":[230,271],"238":[231,271],"239":[227,271],"240":[336,599],"241":[251,623],"242":[261,613],"243":[262,613],"244":[263,613],"245":[258,613],"246":[257,613],"247":[400,679],"248":[259,613],"249":[301,623],"250":[302,623],"251":[303,623],"252":[297,623],"253":[322,602],"254":[185,630],"255":[321,602],"256":[8,747],"257":[179,581],"258":[9,747],"259":[163,581],"260":[10,747],"261":[180,581],"262":[27,740],"263":[188,588],"264":[28,740],"265":[189,588],"266":[29,740],"267":[190,588],"268":[30,740],"269":[191,588],"270":[32,722],"271":[194,754],"272":[448,760],"273":[193,630],"274":[38,607],"275":[201,596],"276":[39,607],"277":[202,596],"278":[40,607],"279":[203,596],"280":[41,607],"281":[204,596],"282":[42,607],"283":[205,596],"284":[53,750],"285":[218,632],"286":[54,750],"287":[219,632],"288":[55,750],"289":[220,632],"290":[56,750],"291":[221,632],"292":[58,747],"293":[224,623],"294":[59,807],"295":[223,623],"296":[65,281],"297":[228,271],"298":[66,281],"299":[232,271],"300":[67,281],"301":[233,271],"302":[68,281],"303":[234,271],"304":[69,281],"305":[226,271],"306":[450,865],"307":[238,542],"308":[73,584],"309":[240,271],"310":[75,719],"311":[242,580],"312":[453,586],"313":[77,565],"314":[246,271],"315":[78,565],"316":[247,271],"317":[79,565],"318":[248,395],"319":[451,578],"320":[245,449],"321":[80,605],"322":[244,271],"323":[84,762],"324":[253,623],"325":[85,762],"326":[254,623],"327":[86,762],"328":[255,623],"330":[87,762],"331":[252,623],"332":[96,771],"333":[264,613],"334":[97,771],"335":[265,613],"336":[98,771],"337":[266,613],"338":[111,1018],"339":[279,988],"340":[115,657],"341":[283,407],"342":[116,657],"343":[284,407],"344":[117,657],"345":[285,407],"346":[119,655],"347":[287,560],"348":[120,655],"349":[288,560],"350":[121,655],"351":[289,560],"352":[122,655],"353":[290,560],"354":[124,667],"355":[294,366],"356":[125,667],"357":[295,441],"358":[452,667],"359":[293,366],"360":[132,732],"361":[298,623],"362":[133,732],"363":[304,623],"364":[134,732],"365":[305,623],"366":[135,732],"367":[306,623],"368":[136,732],"369":[307,623],"370":[137,732],"371":[308,623],"372":[147,1038],"373":[318,850],"374":[151,731],"375":[323,602],"376":[152,731],"377":[158,664],"378":[329,573],"379":[159,664],"380":[330,573],"381":[160,664],"382":[331,573],"383":[216,345],"416":[92,780],"417":[260,612],"431":[127,730],"432":[299,660],"916":[333,743],"931":[334,693],"937":[335,782],"946":[337,609],"966":[338,798],"7840":[11,747],"7841":[176,581],"7842":[12,747],"7843":[178,581],"7844":[13,747],"7845":[170,581],"7846":[14,747],"7847":[172,581],"7848":[15,747],"7849":[173,581],"7850":[16,747],"7851":[174,581],"7852":[17,747],"7853":[171,581],"7854":[18,747],"7855":[164,581],"7856":[19,747],"7857":[166,581],"7858":[20,747],"7859":[167,581],"7860":[21,747],"7861":[168,581],"7862":[22,747],"7863":[165,581],"7864":[43,607],"7865":[206,596],"7866":[44,607],"7867":[207,596],"7868":[45,607],"7869":[208,596],"7870":[46,607],"7871":[209,596],"7872":[47,607],"7873":[210,596],"7874":[48,607],"7875":[211,596],"7876":[49,607],"7877":[212,596],"7878":[50,607],"7879":[213,596],"7880":[70,281],"7881":[235,271],"7882":[71,281],"7883":[236,271],"7884":[99,771],"7885":[267,613],"7886":[100,771],"7887":[268,613],"7888":[101,771],"7889":[269,613],"7890":[102,771],"7891":[270,613],"7892":[103,771],"7893":[271,613],"7894":[104,771],"7895":[272,613],"7896":[105,771],"7897":[273,613],"7898":[106,780],"7899":[274,612],"7900":[107,780],"7901":[275,612],"7902":[108,780],"7903":[276,612],"7904":[109,780],"7905":[277,612],"7906":[110,780],"7907":[278,612],"7908":[138,732],"7909":[309,623],"7910":[139,732],"7911":[310,623],"7912":[140,730],"7913":[311,660],"7914":[141,730],"7915":[312,660],"7916":[142,730],"7917":[313,660],"7918":[143,730],"7919":[314,660],"7920":[144,730],"7921":[315,660],"7922":[153,731],"7923":[324,602],"7924":[154,731],"7925":[325,602],"7926":[155,731],"7927":[326,602],"7928":[156,731],"7929":[327,602],"8211":[373,500],"8212":[374,1000],"8216":[376,311],"8217":[377,311],"8220":[380,540],"8221":[381,532],"8226":[375,474],"8230":[384,1002],"8240":[432,1390],"8320":[419,496],"8321":[420,333],"8322":[421,460],"8323":[422,472],"8363":[195,630],"8364":[343,685],"8594":[446,954],"8722":[398,679],"8776":[402,679],"8804":[394,679],"8805":[395,679],"10003":[447,882]}]];


const phases10=['Khảo sát','Thiết kế','Đã báo giá','Thi công','Hoàn thành']
const cities10=['TP.HCM','Hà Nội','Đà Nẵng','Nha Trang','Cần Thơ','Phan Rang']
const money10=x=>fmt(x,0)+' đ',copy10=o=>JSON.parse(JSON.stringify(o))
const code10=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)
const today10=()=>new Date(Date.now()+7*36e5).toISOString().slice(0,10)
const date10=s=>s.split('-').reverse().join('/')
function fresh10(s,demo=false){
 const id=code10()
 return {id,s:copy10(s),m:{
 title:demo?'Mái nhà 4,96 kWp':'Dự án mới',client:demo?'Khách hàng mẫu':'',place:demo?'TP.HCM':'',
 status:demo?1:0,ref:'PV-'+id.slice(-5).toUpperCase(),date:today10(),days:15,
 firm:'Tài Solar',contact:'',terms:'Khối lượng sẽ được xác nhận lại sau khảo sát tại công trình.',demo,
 dc:30,ac:15,waste:5,discount:0,vat:0,battery:false},
 price:demo?{module:2350000,inverter:11700000,mount:490000,cable:19500,ac:82000,plug:56000,box:2400000,work:720000,ship:880000,battery:0}:{},
 manual:{},extra:[]}
}
function matched10(list,v){
 return list.find(item=>Object.entries(item.par).every(([k,val])=>+v[k]===val))
}
function build10(p,lib,roof=null){
 const {s,m}=p,v=s.pv,n=v.countPV,wp=v.powerPV,kw=n*wp/1000
 const panel=matched10(lib.panels,v),inv=matched10(lib.invs,v)
 const pn=panel?panel.brand+' '+panel.model:'Tấm pin nhập tay',iv=inv?inv.brand+' '+inv.model:'Inverter nhập tay'
 let strings=v.q.reduce((t,q)=>t+q[1],0),b=s.bat
 let lines=[],issues=[],errors=[]
 const unitQ=(id)=>p.manual[id]!==''&&p.manual[id]!=null
 const allow=1+m.waste/100
 function add(id,title,unit,qty,kind,adjust=false){
  let editing=adjust&&unitQ(id)
  lines.push({id,title,unit,qty:editing?+p.manual[id]:qty,auto:qty,kind,adjust,editing,price:+(p.price[id]||0)})
 }
 add('module',pn+' · '+fmt(wp)+' Wp','tấm',n,'Vật tư')
 add('inverter',iv+' · '+fmt(v.acPV)+' kW','bộ',1,'Vật tư')
 if(m.battery)add('battery','Lưu trữ '+(['LiFePO₄','NMC','Chì'][b.chem]||'')+' · '+fmt(b.volts*b.ah/1000,3)+' kWh/bộ','bộ',b.units,'Vật tư')
 add('mount','Bộ gá và phụ kiện theo tấm','bộ',n,'Vật tư',true)
 add('cable','Cáp DC · hai cực, cộng dồn các chuỗi','m',Math.ceil(2*m.dc*strings*allow-1e-8),'Vật tư',true)
 add('ac','Cáp AC nhiều lõi · một tuyến','m',Math.ceil(m.ac*allow-1e-8),'Vật tư',true)
 add('plug','Đầu nối DC · một cặp/chuỗi','cặp',strings,'Vật tư',true)
 add('box','Tủ điện và phụ kiện bảo vệ','gói',1,'Vật tư',true)
 add('work','Nhân công lắp đặt','kWp',kw,'Thi công',true)
 add('ship','Vận chuyển, tập kết','gói',1,'Thi công',true)
 for(let [i,a] of p.extra.entries())lines.push({...a,id:'x'+i,other:true})
 let materials=0,work=0,unpriced=0
 for(let l of lines){
  if(!l.title.trim()||!l.unit.trim())errors.push('Điền đủ tên và đơn vị ở dòng bổ sung.')
  if(!Number.isFinite(l.qty)||l.qty<0||!Number.isSafeInteger(l.price)||l.price<0)errors.push('Kiểm tra số lượng và đơn giá.')
  l.cost=Math.round(l.qty*l.price)
  if(l.qty>0&&!l.price)unpriced++
  if(l.kind==='Vật tư')materials+=l.cost;else work+=l.cost
 }
 const sub=materials+work,discount=Math.round(sub*m.discount/100),tax=Math.round((sub-discount)*m.vat/100),total=sub-discount+tax
 if(!Number.isSafeInteger(total)||total>999999999999)errors.push('Tổng dự toán vượt phạm vi hỗ trợ 999.999.999.999 đ.')
 let check=design(v),e=s.energy
 const mode=s.rad.mode,rad=s.rad.last
 const byMonth=mode==='net'&&validR(rad)?rad.months:mode==='hand'?radDays(2025).map(d=>d*e.sun):radCity
 const source=mode==='net'&&validR(rad)?'Bức xạ năm '+rad.year+' · '+fmt(rad.lat,4)+'°, '+fmt(rad.lon,4)+'° · '+(rad.file?'nhập tệp':'Open-Meteo'):mode==='hand'?'PSH nhập tay · '+fmt(e.sun)+' giờ/ngày':'Bức xạ mẫu TP.HCM · Công báo 2012'
 const energy=byMonth.map(x=>x*kw*e.pr/100),annual=sumR(energy)
 if(!n||!wp||!v.acPV||v.cold>v.hot||v.vmp>=v.voc||v.imp>=v.isc||v.lo>=v.hi||v.hi>v.maxV||v.total!==v.q.length)errors.push('Kiểm tra thông số trong Chuỗi pin & MPPT.')
 if(!p.m.date||!isFinite(Date.parse(p.m.date)))errors.push('Chọn ngày báo giá.')
 if(!m.title.trim()||!m.ref.trim())errors.push('Điền tên dự án và mã báo giá.')
 if(check.used!==n)issues.push('MPPT đã phân bổ '+check.used+'/'+n+' tấm. Khối lượng cáp DC dựa trên '+strings+' chuỗi đang khai báo.')
 if(check.hard||check.warn)issues.push('Có thông số chuỗi ngoài giới hạn đã nhập. Xem bảng MPPT.')
 if(wp&&Math.abs(wp-v.vmp*v.imp)/wp>.02)issues.push('Công suất khai báo lệch Vmp × Imp trên 2%.')
 if(inv&&kw*1000>inv.limit)issues.push('Công suất DC vượt mức tham chiếu trong thư viện inverter.')
 if(roof){
  if(roof.chosen.length!==n||roof.o.wp!==wp||(panel&&panel.model!==roof.o.model?.model))
   issues.push('Mái chọn '+roof.chosen.length+' × '+roof.o.wp+' Wp. Dự toán dùng MPPT '+n+' × '+wp+' Wp. Đồng bộ ở mục Mái 3D.')
  if(roof.plan.aisle&&roof.o.obs.some(o=>roofArea(roof.plan.aisle,[o])))issues.push('Vật cản lấn vào lối đi trên mái.')
  if(mode==='city'&&+s.roof.shCity!==0)issues.push('Bức xạ mẫu TP.HCM có thể khác địa điểm của mái. Đổi nguồn trong mục Sản lượng.')
 }else issues.push('Chưa có mặt mái hợp lệ để đối chiếu.')
 if(!m.dc||!m.ac)issues.push('Kiểm tra lại chiều dài tuyến cáp bằng 0.')
 if(m.battery)issues.push('Pin lưu trữ theo Battery Lab. Cần xác minh cấu hình ghép nối và thiết bị đi kèm.')
 const draft=m.demo||!!unpriced||!!issues.length||!m.client.trim()||!m.place.trim()||!m.firm.trim()
 return {p,m,s,v,kw,wp,pn,iv,n,lines,strings,check,annual,energy,source,materials,work,sub,discount,tax,total,issues,errors:[...new Set(errors)],draft,unpriced,roof}
}
function csv10(d){
 const clean=s=>{s=String(s);if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
 let rows=[['Dự án',d.m.title,'Mã',d.m.ref],['Giá',d.m.demo?'MINH HỌA':d.draft?'BẢN NHÁP':'Đã nhập'],['Nhóm','Vật tư / công việc','ĐVT','Số lượng','Đơn giá (đ)','Thành tiền (đ)','Nguồn số lượng']]
 for(let a of d.lines)rows.push([a.kind,a.title,a.unit,String(a.qty).replace('.',','),a.price,a.cost,a.other||a.editing?'Nhập tay':'Tính từ dự án'])
 for(let [name,v] of [['Vật tư',d.materials],['Thi công',d.work],['Tạm tính',d.sub],['Chiết khấu ('+fmt(d.m.discount)+'%)',d.discount],['Thuế ('+fmt(d.m.vat)+'%)',d.tax],['Tổng báo giá',d.total]])rows.push([name,'','','','',v])
 return '\uFEFF'+rows.map(row=>row.map(clean).join(';')).join('\r\n')
}


// Standalone A4 writer. Embedded TrueType subsets and Unicode maps keep Vietnamese searchable offline.
function pdfKit10(){
 let objs=[null,null,null],pages=[],op='',pageNo=0
 const add=s=>{objs.push(s);return objs.length-1}
 const stream=(data,head='')=>'<< '+head+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream'
 const hex=n=>n.toString(16).padStart(4,'0')
 let fonts=fonts10.map(([encoded,map],i)=>{
  const name='SolarOffice'+(i?'Bold':'Regular'),raw=atob(encoded),bin=add(stream(raw,'/Length1 '+raw.length))
  const desc=add('<< /Type /FontDescriptor /FontName /'+name+' /Flags 32 /FontBBox [-800 -500 2500 1400] /Ascent 969 /Descent -241 /CapHeight 728 /ItalicAngle 0 /StemV 90 /FontFile2 '+bin+' 0 R >>')
  let codes=new Map()
  for(let [c,[g,w]] of Object.entries(map))if(!codes.has(g))codes.set(g,[+c,w])
  let lut='',widths='',pairs=[]
  for(let [g,[c,w]] of codes){pairs.push('<'+hex(g)+'> <'+hex(c)+'>');widths+=g+' ['+w+'] '}
  while(pairs.length){let block=pairs.splice(0,90);lut+=block.length+' beginbfchar\n'+block.join('\n')+'\nendbfchar\n'}
  const uni=add(stream('/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /SolarUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n'+lut+'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'))
  const cid=add('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /'+name+' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor '+desc+' 0 R /CIDToGIDMap /Identity /W ['+widths+'] >>')
  return add('<< /Type /Font /Subtype /Type0 /BaseFont /'+name+' /Encoding /Identity-H /DescendantFonts ['+cid+' 0 R] /ToUnicode '+uni+' 0 R >>')
 })
 const fix=v=>+v.toFixed(3),color=c=>[0,2,4].map(k=>fix(parseInt(c.slice(k,k+2),16)/255)).join(' ')
 function run(str,size,bold){
  const m=fonts10[+!!bold][1];let w=0,raw=''
  for(let ch of String(str).normalize('NFC').replace(/[\s\u00a0]/g,' ')){
   let [g,a]=m[ch.codePointAt(0)]||m[63];raw+=hex(g);w+=a
  }
  return {w:size*w/1000,raw}
 }
 function tx(x,y,str,size=10,bold=false,col='163450',align='left',space=600){
  let r=run(str,size,bold),z=Math.min(1,space/Math.max(.1,r.w))
  x-=r.w*z*(align==='right'?1:align==='center'?.5:0)
  op+=color(col)+' rg BT /F'+(+!!bold)+' '+size+' Tf '+fix(z)+' 0 0 1 '+fix(x)+' '+fix(842-y)+' Tm <'+r.raw+'> Tj ET\n'
 }
 function wrap(str,span,sz=10,b=false){
  let lines=[],s=''
  for(let word of String(str).normalize('NFC').trim().split(/\s+/)){
   if(run((s?s+' ':'')+word,sz,b).w>span&&s){lines.push(s);s=''}
   if(s)s+=' '
   for(let c of word){if(run(s+c,sz,b).w>span&&s){lines.push(s);s=''}s+=c}
  }
  lines.push(s);return lines
 }
 function rect(x,y,w,h,c){op+=color(c)+' rg '+[x,842-y-h,w,h].map(fix).join(' ')+' re f\n'}
 function poly(pts,c,clip=false){
  if(!pts.length)return
  if(clip)op+='q\n'
  op+=color(c)+' rg '+pts.map(([x,y],i)=>fix(x)+' '+fix(842-y)+(i?' l':' m')).join(' ')+(clip?' h W n\n':' h f\n')
 }
 function endpage(){if(op){pages.push(add(stream(op)));op=''}}
 function finish(){
  endpage()
  let kids=pages.map(v=>add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F0 '+fonts[0]+' 0 R /F1 '+fonts[1]+' 0 R >> >> /Contents '+v+' 0 R >>')+' 0 R')
  objs[1]='<< /Type /Catalog /Pages 2 0 R /Lang (vi-VN) >>'
  objs[2]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>'
  let doc='%PDF-1.7\n%\xE2\xE3\xCF\xD3\n',loc=''
  for(let i=1;i<objs.length;i++){loc+=String(doc.length).padStart(10,'0')+' 00000 n \n';doc+=i+' 0 obj\n'+objs[i]+'\nendobj\n'}
  let start=doc.length
  doc+='xref\n0 '+objs.length+'\n0000000000 65535 f \n'+loc+'trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n'
  return Uint8Array.from(doc,v=>v.charCodeAt(0))
 }
 return {tx,wrap,rect,poly,endpage,finish,endClip:()=>{op+='Q\n'}}
}
function report10(d,tech){
 const {tx,wrap,rect:R,poly,endpage,finish,endClip}=pdfKit10()
 const {m,s,v,n,kw,check,roof}=d,N='102F49',M='526981',G='007567',B='1D60AB',Y='FFBF49',L='E8EFF5',W='FFFFFF',A='943D1F'
 const text=(x,y,str,w,size=10,b=false,col=N,align='left')=>tx(x,y,str,size,b,col,align,w)
 const right=(x,y,str,w,size=10,b=false,col=N)=>text(x,y,str,w,size,b,col,'right')
 const caption=(x,y,str,w=500)=>text(x,y,str,w,8.4,true,M)
 const section=(y,str)=>{R(35,y-11,3,13,G);text(45,y,str,510,12,true)}
 const rule=(y,x=35,w=525)=>R(x,y,w,.65,'D0DCE7')
 const paragraph=(x,y,msg,w,size=9,col=M,step=13)=>{for(let line of wrap(msg,w,size)){text(x,y,line,w,size,false,col);y+=step}return y}
 let page=0
 const begin=(label)=>{
  endpage();page++
  R(0,0,595,91,N);R(0,88,595,3,Y)
  for(let j=0;j<3;j++)poly([[35+j*8,33],[40+j*8,18],[46+j*8,18],[41+j*8,33]],j===2?'62CFBD':Y)
  text(66,30,m.firm||'Tài Solar',250,11,true,W)
  right(560,30,m.ref+'   /   '+date10(m.date),235,9,true,'D3E4F5')
  text(34,69,label,398,23,true,W)
  right(559,68,m.demo?'DỮ LIỆU MẪU':tech?'THIẾT KẾ SƠ BỘ':d.draft?'BẢN NHÁP':'BÁO GIÁ',119,9.3,true,Y)
  rule(799)
  text(35,816,'Tài Solar Engineering Pro   /   '+m.ref,230,8,false,M)
  right(560,816,(tech?'Hồ sơ kỹ thuật':'Báo giá')+'     •     '+String(page).padStart(2,'0'),245,8,true,M)
 }
 function identity(){
  text(35,118,m.title,525,15,true)
  text(35,138,(m.client||'Chưa nhập khách hàng')+'   ·   '+(m.place||'Chưa nhập địa điểm'),524,10,false,M)
 }
 function metrics(y,items){
  for(let i=0;i<items.length;i++){
   const w=532/items.length,x=35+w*i
   R(x,y,w-7,51,i===0?'E2F4F0':'EFF4F9')
   caption(x+10,y+16,items[i][0],w-24);text(x+10,y+39,items[i][1],w-26,14,true,i===0?G:N)
  }
 }
 if(!tech){
  begin('Báo giá hệ thống điện mặt trời')
  identity()
  const expiry=new Date(Date.parse(m.date+'T00:00:00Z')+(m.days-1)*86400000)
  let y=163
  text(35,y,fmt(kw,3)+' kWp   /   '+n+' tấm   /   1 inverter '+fmt(v.acPV)+' kW',282,10,true,G)
  right(560,y,'Hiệu lực đến '+date10(expiry.toISOString().slice(0,10)),216,9.5,true,M)
  y+=15
  function head(){
   R(35,y,525,24,N)
   for(let [x,t,w,align] of [[43,'Hạng mục',219],[271,'ĐVT',35],[350,'SL',42,'right'],[444,'Đơn giá',85,'right'],[552,'Thành tiền',104,'right']])text(x,y+16,t,w,9,true,W,align)
   y+=24
  }
  head()
  let i=0
  for(let a of d.lines.filter(l=>l.qty>0)){
   let parts=wrap(a.title,218,9.1),h=14+12*parts.length
   if(y+h>773){begin('Bảng giá tiếp theo');y=114;head()}
   if(i++%2===0)R(35,y,525,h,'F0F5F9')
   parts.forEach((p,j)=>text(43,y+17+j*12,p,218,9.1))
   text(271,y+17,a.unit,32,9);right(350,y+17,fmt(a.qty,3),43,9)
   right(444,y+17,a.price?fmt(a.price):'Chưa có',84,9,false,a.price?N:A)
   right(552,y+17,a.price?fmt(a.cost):'—',99,9.4,true);y+=h
  }
  let note=m.demo?'Đơn giá giả định để thực hành. Cần thay toàn bộ bằng giá đã kiểm tra trước khi gửi khách hàng.':d.draft?'Bản dự thảo. Cần xác nhận thông tin, giá và tính phù hợp của thiết kế trước khi sử dụng.':'Đơn giá tính bằng đồng Việt Nam. Khối lượng theo phạm vi công việc liệt kê ở trên.'
  if(d.unpriced)note+=' Có '+d.unpriced+' dòng chưa có giá, chưa cộng vào tổng.'
  if(y>592){begin('Giá trị và điều kiện');y=115}
  y+=16;caption(35,y,'PHẠM VI VÀ ĐƠN GIÁ')
  let left=paragraph(35,y+18,note,225,9,m.demo||d.draft?A:M)
  const terms=[['Cộng trước chiết khấu',d.sub],['Chiết khấu '+fmt(m.discount)+'%',d.discount],['Thuế '+fmt(m.vat)+'%',d.tax]]
  for(let [key,amount] of terms){
   text(292,y,key,145,9,false,M);right(553,y,money10(amount),119,9.6,true);y+=20
  }
  R(283,y-9,277,34,G);text(292,y+13,d.unpriced?'TẠM TÍNH':'TỔNG CỘNG',102,10,true,W);right(551,y+14,money10(d.total),146,13,true,W)
  y=Math.max(y+48,left+15)
  if(y+wrap(m.terms,520,9).length*13+94>788){begin('Điều kiện báo giá');y=120}
  rule(y-8);caption(35,y+11,'ĐIỀU KIỆN BÁO GIÁ')
  y=paragraph(35,y+29,m.terms||'Theo thỏa thuận giữa hai bên.',520);y=Math.max(y,664)
  text(35,y+21,m.firm||'Đơn vị lập báo giá',240,11,true);text(35,y+38,m.contact||'Thông tin liên hệ chưa cập nhật',298,9,false,M)
  right(550,y+21,'Xác nhận của khách hàng',202,10,true,M)
  return finish()
 }
 begin('Báo cáo kỹ thuật sơ bộ')
 identity()
 metrics(155,[['CÔNG SUẤT DC',fmt(kw,3)+' kWp'],['INVERTER AC',fmt(v.acPV)+' kW'],['TỶ SỐ DC/AC',fmt(kw/v.acPV,3)],['SẢN LƯỢNG NĂM',fmt(d.annual,0)+' kWh']])
 section(235,'Bố trí mặt mái và bóng che')
 if(roof){
  const {o,chosen,plan,tick}=roof,r=s.roof
  const h=summary8(tick,new Set(r.off)),k=Math.min(312/o.W,218/o.H),x0=202-k*o.W/2,y0=370-k*o.H/2
  const box=(a,col,pad=0)=>R(x0+a.x*k+pad,y0+a.y*k+pad,Math.max(.15,a.w*k-2*pad),Math.max(.15,a.h*k-2*pad),col)
  R(35,249,334,242,N)
  if(o.poly){
   let pts=o.poly.map(([x,y])=>[x0+x*k,y0+y*k])
   poly(pts,'405976');poly(pts,'405976',true)
  }else{box({x:0,y:0,w:o.W,h:o.H},'ACBDCC');box(plan.box,'405976')}
  if(plan.aisle)box(plan.aisle,'F1B556')
  chosen.forEach(a=>box(a,'4E9BE8',Math.min(.55,k*o.short*.06)))
  for(let z of tick.zones)poly(z.p.map(([x,y])=>[x0+x*k,y0+y*k]),'433C70')
  if(o.poly)endClip()
  o.obs.forEach(a=>box(a,'E96B48'))
  const road=[['MẶT MÁI',o.poly?fmt(Math.abs(outlineArea(o.poly))/1e6,2)+' m² · '+o.poly.length+' đỉnh':fmt(o.W/1000)+' × '+fmt(o.H/1000)+' m'],['SỐ TẤM TRÊN MÁI',chosen.length+' × '+o.wp+' Wp'],['NGHIÊNG / HƯỚNG LÊN',fmt(+r.shTilt)+'° / '+fmt(+r.shUp)+'°'],['THỜI ĐIỂM MÔ PHỎNG',date10(r.shDate)+' · '+hour8(+r.shMinute)],['SỐ TẤM BỊ CHE',h.percent===null?'—':h.ids.length+' / '+h.count],['DIỆN TÍCH TẤM BỊ CHE',h.percent===null?'—':fmt(h.percent,2)+'%']]
  road.forEach(([a,b],i)=>{caption(386,261+40*i,a,170);text(386,277+40*i,b,170,10.5,true,i===5?G:N)})
  let x=35
  for(let [col,name] of [['4E9BE8','Tấm pin'],['F1B556','Lối đi'],['E96B48','Vật cản'],['433C70','Bóng đổ']]){R(x,504,8,8,col);text(x+12,511,name,68,8.4,false,M);x+=83}
  right(560,511,fmt(+r.shLat,4)+'° / '+fmt(+r.shLon,4)+'° · UTC+7',180,8.3,false,M)
 }else paragraph(35,264,'Thiếu mặt mái hợp lệ. Kiểm tra lại thông số hình học trước khi sử dụng.',490,10,A)
 section(547,'Sản lượng dự kiến theo tháng  ·  kWh')
 const peak=Math.max(1,...d.energy)
 d.energy.forEach((v,i)=>{
  let x=38+i*43.8,h=85*v/peak
  R(x+2,671-h,32,h,i===d.energy.indexOf(peak)?G:'589AD3')
  text(x+18,665-h,fmt(v,0),41,8.2,true,N,'center');text(x+18,686,'T'+(i+1),35,8,false,M,'center')
 })
 rule(671)
 let tail=paragraph(35,711,d.source+'  ·  PR '+fmt(s.energy.pr)+'%  ·  Tự dùng '+fmt(s.energy.own)+'%.',519,9)
 paragraph(35,tail+6,'Sản lượng theo công suất DC của MPPT và nguồn bức xạ đang chọn. Chưa hiệu chỉnh riêng tổn thất điện do bóng, giới hạn công suất AC hoặc lưu trữ. Tỷ lệ che là tỷ lệ diện tích tại giờ mô phỏng.',517,9)
 begin('Cấu hình và kiểm tra chuỗi')
 section(122,'Thiết bị theo cấu hình MPPT')
 let y=145
 const attrs=[['Tấm quang điện',n+' × '+d.pn+' · '+v.powerPV+' Wp'],['Thông số mỗi tấm','Voc '+fmt(v.voc)+' V   /   Vmp '+fmt(v.vmp)+' V   /   Isc '+fmt(v.isc)+' A   /   Imp '+fmt(v.imp)+' A'],['Inverter',d.iv+' · '+fmt(v.acPV)+' kW'],['Giới hạn DC','Tối đa '+fmt(v.maxV)+' V   /   MPPT '+fmt(v.lo)+'–'+fmt(v.hi)+' V   /   '+fmt(v.imax)+' A mỗi MPPT'],['Nhiệt độ và hệ số',fmt(v.cold)+' đến '+fmt(v.hot)+' °C   /   βVoc '+fmt(v.bv,4)+'%/°C   /   βVmp '+fmt(v.bm,4)+'%/°C'],['Phân bổ',check.used+' / '+n+' tấm   ·   '+d.strings+' chuỗi   ·   k Isc = '+fmt(v.k,4)]]
 if(m.battery)attrs.push(['Lưu trữ',s.bat.units+' bộ   /   '+fmt(s.bat.units*s.bat.volts*s.bat.ah/1000,3)+' kWh danh định'])
 for(let [a,b] of attrs){text(35,y,a,128,9.3,false,M);text(173,y,b,387,9.5,true);rule(y+7);y+=24}
 y+=15;section(y,'Kiểm tra theo giới hạn đầu vào');y+=14
 const cols=[['MPPT',60,46],['S × P',119,65],['Voc lạnh',189,70],['Vmp nóng',263,74],['Vmp lạnh',338,72],['Imp',400,43],['Isc × k',455,63],['Kết quả',525,64]]
 R(35,y,525,25,N)
 cols.forEach(([t,x,w])=>text(x,y+16,t,w,8.4,true,W,'center'));y+=25
 for(let [i,z] of check.results.entries()){
  let bad=z?.tests.some(t=>!t[6])
  if(i%2===0)R(35,y,525,24,'EFF4F9')
  let vals=z?[i+1,z.s+' × '+z.p,...z.tests.slice(0,5).map(a=>fmt(a[1],2)),bad?'Kiểm tra':'Trong mức']:[i+1,'—','—','—','—','—','—','Trống']
  vals.forEach((v,j)=>text(cols[j][1],y+16,v,cols[j][2]-1,8.6,j===7,j===7?(z?bad?A:G:M):N,'center'));y+=24
 }
 y=paragraph(35,y+18,'Điện áp tính bằng V, dòng điện tính bằng A. S là số tấm nối tiếp mỗi chuỗi, P là số chuỗi song song.',523,8.6)
 y+=16
 if(y>640){begin('Khối lượng và ghi chú');y=119}
 section(y,'Khối lượng lắp đặt sơ bộ');y+=13
 const item=id=>d.lines.find(a=>a.id===id)
 const metricLines=[['GÁ ĐỠ','mount'],['ĐẦU NỐI DC','plug'],['CÁP DC','cable'],['CÁP AC','ac']]
 metrics(y,metricLines.map(([l,k])=>[l+(item(k).editing?' *':''),fmt(item(k).qty,3)+' '+item(k).unit]))
 y+=69
 y=paragraph(35,y,'Cơ sở dự toán cáp DC là '+fmt(m.dc)+' m một chiều mỗi chuỗi, tính cả hai cực. Cáp AC nhiều lõi theo một tuyến '+fmt(m.ac)+' m. Dự phòng '+fmt(m.waste)+'%, làm tròn lên mét.'+(metricLines.some(([,k])=>item(k).editing)?' Dấu * chỉ số lượng đã nhập tay.':''),518,8.8)
 if(y>716){begin('Điểm cần lưu ý');y=108}
 y+=17;section(y,'Điểm cần lưu ý');y+=21
 for(let issue of (d.issues.length?d.issues:['Các phép đối chiếu đã chạy không ghi nhận sai lệch trong phạm vi dữ liệu nhập.'])){
  if(y+wrap(issue,507,9).length*13>769){begin('Điểm cần lưu ý');y=120}
  R(35,y-6,5,5,d.issues.length?'E58444':G);y=paragraph(48,y,issue,507,9,d.issues.length?A:N)+4
 }
 if(y>718){begin('Phạm vi báo cáo');y=118}
 paragraph(35,y+8,'Đây là kết quả mô phỏng sơ bộ. Cần kiểm tra thông số hãng, khảo sát hiện trường, kết cấu chịu lực, bảo vệ điện và phương án đấu nối trước khi lập hồ sơ thi công.',521,9)
 return finish()
}


function initProjects10(){
 const api=bridge10,dbKey='tai-solar-projects-10',pro=$('project10')
 const def=list=>Object.fromEntries(list.map(([,k,,v])=>[k,v]))
 const network=['sLat','sLon','sYear','sTilt','sAz']
 const safe=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const splitKeys=['module','inverter','mount','cable','ac','plug','box','work','ship','battery']
 const metadata=[
 ['pInfo','title','Tên dự án',84],['pInfo','status','Giai đoạn','select'],['pInfo','client','Khách hàng',80],['pInfo','place','Địa điểm công trình',115],
 ['pInfo','ref','Mã hồ sơ',30],['pInfo','date','Ngày lập','date'],
 ['pRoutes','dc','DC một chiều mỗi chuỗi (m)',0,100000,.01],['pRoutes','ac','AC một chiều (m)',0,100000,.01],['pRoutes','waste','Dự phòng cáp (%)',0,100,.01],
 ['pFees','discount','Chiết khấu (%)',0,100,.01],['pFees','vat','Thuế áp dụng (%)',0,100,.01],
 ['pTerms','firm','Đơn vị lập báo giá',70],['pTerms','contact','Điện thoại / email',85],['pTerms','days','Số ngày hiệu lực, gồm ngày lập',1,365,1],['pTerms','terms','Phạm vi, thanh toán và bảo hành',400]]
 function notice10(msg,err=false){$('pState').hidden=!msg;$('pState').classList.toggle('caution10',err);put('pState',msg)}
 function snapshot(){
  return {pv:readPV(),energy:inputs(),bat:{...api.bRead(),cursor:+$('bCursor').value},wire:getWire(),roof:copy10(api.readRoof()),
    rad:{last:copy10(lastR),mode:activeR,place:$('sPlace').selectedIndex,net:network.map(k=>$(k).value)},eq:[+$('pModel').value,+$('iModel').value]}
 }
 function load(s,smart=false){
  api.cancelRad();activeR=s.rad.mode;lastR=s.rad.last||null
  $('sPlace').selectedIndex=s.rad.place
  network.forEach((k,i)=>$(k).value=s.rad.net[i])
  fields.forEach(([,k])=>$(k).value=s.energy[k]);spec.forEach(([,k])=>$(k).value=s.pv[k])
  tracks(s.pv.q);month=0;cash=false;syncPV()
  for(let k of wireIds)$(k).value=s.wire[k]
  put('origin','');put('saveNote','');importMenu();wireRender()
  for(let [,k] of api.bList)$('bat_'+k).value=s.bat[k]
  $('bChem').selectedIndex=s.bat.chem;$('bSoc').value=s.bat.soc;$('bCursor').value=s.bat.cursor||0
  put('bSaved','');api.bUpdate()
  api.fill('p',api.panels[s.eq[0]]);api.fill('i',api.invs[s.eq[1]])
  api.preview();api.tag();api.restoreRoof(copy10(s.roof))
  if(smart&&!$('shBest').disabled)$('shBest').click()
  put('notice','')
 }
 const old=snapshot()
 const seed={pv:{...def(spec),...api.panels[7].par,...api.invs[14].par,q:[[4,1],[4,1]]},energy:def(fields),
 bat:{...def(api.bList),soc:90,chem:0,cursor:0},wire:{...def(defsW),wMode:'dc',wSize:'4',wMetal:'cu'},
 roof:copy10(api.freshRoof),eq:[7,14],rad:{mode:'city',last:null,place:0,net:['10.8231','106.6297',$('sYear').options[0].value,'10','0']}}
 load(seed,true)
 const factory=snapshot()
 const validNum=(v,l,h)=>v!==''&&['number','string'].includes(typeof v)&&Number.isFinite(+v)&&+v>=l&&+v<=h
 function validate(p){
  function must(ok){if(!ok)throw Error('Tệp có dữ liệu dự án thiếu hoặc sai định dạng.')}
  must(p?.s&&p.m&&p.price&&p.manual&&Array.isArray(p.extra)&&p.extra.length<=80)
  const {s,m}=p,v=s.pv,r=s.roof
  for(let [,key,,min,max] of metadata){
   if(max!=null)must(typeof m[key]==='number'&&validNum(m[key],min,max))
   else if(min==='select')must(Number.isInteger(m.status)&&!!phases10[m.status])
   else if(min==='date')must(/^\d{4}-\d{2}-\d{2}$/.test(m.date)&&Number.isFinite(Date.parse(m.date))&&m.date>='2000-01-01'&&m.date<='2099-12-31')
   else must(typeof m[key]==='string'&&m[key].length<=min)
  }
  must(typeof m.battery==='boolean'&&typeof m.demo==='boolean')
  for(let table of [p.manual,p.price]){must(!Array.isArray(table)&&typeof table==='object');for(let [k,n] of Object.entries(table))must(splitKeys.includes(k)&&typeof n==='number'&&validNum(n,0,999999999999))}
  for(let a of p.extra)must(typeof a.title==='string'&&a.title.length<=90&&typeof a.unit==='string'&&a.unit.length<=12&&['Thi công','Vật tư'].includes(a.kind)&&validNum(a.qty,0,99999999)&&validNum(a.price,0,999999999999))
  for(let [list,obj] of [[spec,v],[fields,s.energy],[api.bList,s.bat],[defsW,s.wire]]){
   for(let [,k,,,l,h] of list)must(validNum(obj[k],l,h)&&(list===defsW||typeof obj[k]==='number'))
  }
  must(Array.isArray(v.q)&&v.q.length===v.total&&v.q.every(q=>Array.isArray(q)&&q.length===2&&Number.isInteger(q[0])&&Number.isInteger(q[1])&&validNum(q[0],1,999)&&validNum(q[1],0,12)))
  must(['dc','one','three'].includes(s.wire.wMode)&&['cu','al'].includes(s.wire.wMetal)&&sizes.includes(+s.wire.wSize))
  must(validNum(s.bat.chem,0,2)&&validNum(s.bat.soc,0,100))
  must(Array.isArray(s.eq)&&api.panels[s.eq[0]]?.par&&api.invs[s.eq[1]]?.par)
  must(['net','city','hand'].includes(s.rad.mode)&&((s.rad.last==null&&s.rad.mode!=='net')||validR(s.rad.last))&&Array.isArray(s.rad.net)&&s.rad.net.length===5)
  must(r&&Array.isArray(r.obs)&&r.obs.length<=10&&r.obs.every(q=>Array.isArray(q)&&q.length===5&&q.every((n,i)=>validNum(n,(i===2||i===3) ? .01 : 0,50))))
  must(r.outline==null||validOutline(r.outline))
  must(Array.isArray(r.off)&&r.off.length<=10000&&r.off.every(n=>Number.isInteger(n)&&n>=0))
  must(['auto','portrait','landscape'].includes(r.mode)&&['x','y','off'].includes(r.rWay)&&(r.rModel==='custom'||api.panels[r.rModel]?.par))
  for(let [,k,,l,h] of api.roofFields)must(validNum(r[k],l,h))
  must(validNum(r.shMinute,0,1439)&&validNum(r.shLat,-90,90)&&validNum(r.shLon,-180,180)&&validNum(r.shUp,0,360)&&validNum(r.shTilt,0,80)&&/^\d{4}-\d{2}-\d{2}$/.test(r.shDate))
  must(typeof p.id==='string'&&/^[a-z0-9-]{1,48}$/i.test(p.id))
  must(['boolean','undefined'].includes(typeof r.three)&&Number.isInteger(+r.shCity)&&validNum(r.shCity,0,6))
  must(!(s.rad.last&&s.rad.last.file!=null&&typeof s.rad.last.file!=='boolean'))
  must(s.eq.every(Number.isInteger)&&s.rad.net.every(v=>typeof v==='string'||typeof v==='number'))
  must(m.days===Math.trunc(m.days)&&p.extra.every(a=>typeof a.qty==='number'&&Number.isSafeInteger(a.price))&&Object.values(p.price).every(Number.isSafeInteger))
  must(Number.isInteger(v.countPV)&&Number.isInteger(v.powerPV)&&Number.isInteger(v.ports)&&Number.isInteger(s.bat.units))
  return p
 }
 function unpack(raw){
  if(raw?.version!==1||!Array.isArray(raw.items)||!raw.items.length||raw.items.length>150)throw Error('Chọn bản sao lưu Tài Solar V1.')
  raw.items.forEach(validate)
  if(new Set(raw.items.map(p=>p.id)).size!==raw.items.length)throw Error('Trùng mã dự án.')
  return raw
 }
 let book,blocked=false,dbError=false,prior=false,lastDB11=null
 try{
  let raw=localStorage.getItem(dbKey);lastDB11=raw
  if(raw)book=unpack(JSON.parse(raw))
  else prior=[pvKey,key,'tai-roof09','tai-roof08','tai-roof07','tai-battery04','tai-wire-03','tai-rad05'].some(k=>localStorage.getItem(k))
 }catch{blocked=true;notice10('Không đọc được kho cũ. Phiên này không ghi đè dữ liệu đã có. Hãy sao lưu JSON.',true)}
 if(!book){
  let demo=fresh10(factory,true)
  demo.m.ref='PV-MAU01';demo.s.energy.inv=45.1522
  book={version:1,items:[demo],active:demo.id}
  if(prior){
   let legacy=fresh10(old);legacy.m.title='Cấu hình từ bản trước'
   try{validate(legacy);book.items.unshift(legacy);book.active=legacy.id}catch{}
  }
 }
 let p=book.items.find(t=>t.id===book.active)||book.items[0],pane=0,timer,doc
 function save(explicit=false){
  clearTimeout(timer);p.s=snapshot();book.active=p.id
  put('pTag',p.m.title||'Dự án chưa đặt tên')
  try{validate(p)}catch{
   put('pStore','Có ô nhập chưa hợp lệ. Phiên này đang giữ thay đổi trong bộ nhớ.')
   if(explicit)notice10('Có dữ liệu ngoài phạm vi. Kiểm tra thông số dự án, đơn giá và các ô kỹ thuật trước khi lưu.',true)
   return false
  }
  if(!blocked)try{
   let next11=JSON.stringify(book)
   if(localStorage.getItem(dbKey)!==lastDB11){
     if(next11!==lastDB11||explicit)notice10('Dự án đã thay đổi ở thẻ khác. Hãy sao lưu JSON rồi mở lại trang để tránh ghi đè.',true)
     return true
   }
   if(next11!==lastDB11){localStorage.setItem(dbKey,next11);lastDB11=next11}
   dbError=false
   put('pStore','Đã lưu trên trình duyệt này. Tải bản sao lưu trước khi đổi thiết bị hoặc trình duyệt.')
   if(explicit)notice10('Đã lưu dự án '+p.m.title+'.')
   return true
  }catch{dbError=true}
  put('pStore','Chỉ lưu trong bộ nhớ. Hãy tải bản sao lưu JSON trước khi đóng.')
  notice10('Trình duyệt chưa lưu được dự án. Dùng Sao lưu tất cả để giữ dữ liệu.',true)
  return true
 }
 function later(){
  clearTimeout(timer);timer=setTimeout(()=>save(),420)
 }
 function group10(){
  for(let g of ['pInfo','pRoutes','pFees','pTerms'])$(g).innerHTML=''
  for(let [g,k,title,min,max,step] of metadata){
   let el=document.createElement('label'),id='m10_'+k
   el.htmlFor=id;el.textContent=title;let a=document.createElement(min==='select'?'select':k==='terms'?'textarea':'input')
   a.id=id;a.dataset.meta=k
   if(min==='select')phases10.forEach((name,i)=>a.add(new Option(name,i)))
   else if(min==='date'){a.type='date';a.min='2000-01-01';a.max='2099-12-31';a.required=true}
   else if(max!=null){a.type='number';a.required=true;a.min=min;a.max=max;a.step=step}
   else a.maxLength=min
   if(k==='terms')el.className='span10'
   a.value=p.m[k];el.append(a);$(g).append(el)
  }
  $('pBattery').checked=p.m.battery;$('pDemo').checked=p.m.demo
 }
 function list(){
  let h=$('pSearch').value.trim().toLocaleLowerCase('vi')
  put('shelfLabel11','Danh sách ('+book.items.length+')');put('pCount','Dự án ('+book.items.length+')');$('pList').replaceChildren()
  for(let t of book.items){
   let m=t.m
   if(![m.title,m.ref,m.client,m.place].join(' ').toLocaleLowerCase('vi').includes(h))continue
   let b=document.createElement('button')
   b.setAttribute('aria-pressed',String(t.id===p.id))
   b.innerHTML='<b>'+safe(m.title||'Chưa đặt tên')+'</b><small>'+safe(m.ref)+' · '+fmt(t.s.pv.countPV*t.s.pv.powerPV/1000,3)+' kWp</small><small>'+phases10[m.status]+(m.demo?' · Mẫu':'')+'</small>'
   b.onclick=()=>{if(t!==p&&save(true))open(t)}
   $('pList').append(b)
  }
  if(!$('pList').children.length)put('pList','Không tìm thấy dự án.')
  $('pDelete').disabled=book.items.length<=1
 }
 function open(t){
  p=t;load(p.s);$('pSearch').value='';pane=0;notice10('')
  $('projectTab').click()
 }
 function sub(i){
  pane=i
  for(let j=0;j<3;j++){$('pPane'+j).hidden=i!==j;$('pTab'+j).setAttribute('aria-pressed',String(j===i))}
  if(i===1)rows10()
 }
 function rows10(){
  $('pRows').innerHTML=doc.lines.map((a,i)=>{
   const target=' data-line="'+i+'" ',x=a.other,price='<label class="num10"><span>Đơn giá</span><input '+target+' data-k="price" type="number" min="0" max="999999999999" step="1" value="'+safe(a.price||'')+'" placeholder="Nhập giá" aria-label="Đơn giá dòng '+(i+1)+'"></label>'
   const qty='<label class="qty10 num10"><span>Số lượng</span>'+((a.adjust||x)?'<input '+target+' data-k="qty" type="number" min="0" max="99999999" step="0.001" value="'+(x||a.editing?safe(a.qty):'')+'" placeholder="'+safe(x?'0':fmt(a.auto,3))+'" aria-label="Số lượng dòng '+(i+1)+'" '+(x?'required':'')+'>':'<b>'+fmt(a.qty,3)+'</b>')+'</label>'
   let info=x?'<div class="extra10"><input '+target+' data-k="title" aria-label="Tên bổ sung" maxlength="90" placeholder="Tên hạng mục" value="'+safe(a.title)+'"><div class="bar10"><input '+target+' data-k="unit" aria-label="Đơn vị" maxlength="12" value="'+safe(a.unit)+'"><select '+target+' data-k="kind" aria-label="Nhóm"><option>Vật tư</option><option '+(a.kind==='Thi công'?'selected':'')+'>Thi công</option></select><button data-remove="'+a.id.slice(1)+'" class="pDanger">Xóa</button></div></div>':'<div><b>'+safe(a.title)+'</b><span class="small10" id="pUnit'+i+'"></span></div>'
   return '<div class="item10">'+info+qty+price+'<b class="num10" id="pLine'+i+'"></b></div>'
  }).join('')
  totals()
 }
 function totals(){
  const a=doc
  a.lines.forEach((l,i)=>{
   if($('pLine'+i))put('pLine'+i,l.price?money10(l.cost):'—')
   if(!l.other&&$('pUnit'+i)){
    put('pUnit'+i,l.unit+' · '+(l.editing?'Nhập tay, gợi ý '+fmt(l.auto,3):l.kind))
    let q=$('pRows').querySelector('input[data-line="'+i+'"][data-k="qty"]')
    if(q){q.placeholder=fmt(l.auto,3);q.title='Tự tính '+fmt(l.auto,3)+' '+l.unit+'. Xóa số nhập tay để tính lại.'}
   }
  })
  $('pSum').innerHTML=[['Vật tư',a.materials],['Thi công và dịch vụ',a.work],['Cộng',a.sub],['Trừ chiết khấu',a.discount],['Thuế',a.tax],[a.unpriced?'Tạm tính':'Tổng báo giá',a.total]].map(([name,v],i)=>'<div class="'+(i===5?'balance10':'')+'"><span>'+name+'</span><b>'+money10(v)+'</b></div>').join('')
 }
 function refresh10(full=false,art=false){
  doc=build10(p,api,api.current())
  const d=doc,m=p.m
  let invalid=pro.querySelector('input:invalid')
  if(invalid)d.errors.push('Kiểm tra ngày, chiều dài, tỷ lệ, số lượng và đơn giá.')
  if(spec.some(([,id])=>!$(id).validity.valid)||$('tracks').querySelector('input:invalid')||fields.some(([,id])=>!$(id).validity.valid))d.errors.push('Điền đúng các ô MPPT và sản lượng.')
  if(m.battery&&$('bForm').querySelector('input:invalid'))d.errors.push('Kiểm tra thông số Battery Lab.')
  put('pTitle',m.title||'Dự án chưa đặt tên');put('pTag',m.title)
  put('pLabel',[m.ref,phases10[m.status],m.demo?'Minh họa':''].filter(Boolean).join('   /   '))
  put('pSub',[m.client,m.place].filter(Boolean).join(' · ')||'Điền thông tin công trình ở bên dưới.')
  put('pKW',fmt(d.kw,3)+' kWp');put('pYield',fmt(d.annual,0)+' kWh')
  put('pMoneyCap',m.demo?'Dự toán mẫu':d.unpriced?'Tạm tính':'Tổng dự toán')
  put('pBudget',d.errors.length?'—':money10(d.total))
  put('pSummary',d.n+' tấm × '+d.wp+' Wp · '+d.pn+' · 1 inverter '+d.iv+' ('+fmt(d.v.acPV)+' kW) · '+d.strings+' chuỗi DC. '+d.source+'.')
  put('pBasis','Theo MPPT · '+d.n+' tấm, '+d.strings+' chuỗi, 1 inverter. Giá cho 1 đơn vị trước thuế, tính bằng đồng.')
  let warnings=[...d.errors,...d.issues]
  if(m.demo)warnings.push('Giá minh họa để thực hành. Thay giá và bỏ dấu dữ liệu mẫu trong Hồ sơ PDF trước khi gửi khách.')
  if(d.unpriced)warnings.push('Còn '+d.unpriced+' dòng chưa có đơn giá. Tổng chỉ gồm các dòng đã nhập giá.')
  put('pCheck',warnings.join('\n')||'Đã đối chiếu số tấm và cấu hình MPPT. Hãy xác nhận khối lượng theo khảo sát.')
  $('pCheck').classList.toggle('caution10',!!warnings.length)
  put('pDocState',d.errors.length?'Cần xử lý lỗi trước khi tải PDF.':m.demo?'Hai PDF được đóng dấu dữ liệu mẫu.':d.draft?'Báo giá dạng bản nháp. Hãy kiểm tra cảnh báo, đơn giá, tên khách hàng, địa điểm và đơn vị lập báo giá.':'Báo giá dùng đơn giá bạn nhập. Kiểm tra lần cuối trước khi gửi khách hàng.')
  put('pCapitalNote','Vốn trong mục Sản lượng hiện là '+money10(safeNumber(p.s.energy.inv)*1e6)+'. Chỉ cập nhật khi bạn bấm nút trên.')
  for(let k of ['pQuote','pTech','pCsv'])$(k).disabled=!!d.errors.length
  $('pCapital').disabled=!!d.errors.length||!!d.unpriced||d.total<10000||d.total>1e11
  if(art){
   let r=d.roof
   $('pArt').innerHTML=r?draw9(r.o,r.plan,r.slots,new Set(p.s.roof.off),r.tick,{...api.config(),city:cities10[+p.s.roof.shCity]}, {yaw:30,pitch:38,zoom:1,ids:false},false).svg:'Mở mặt mái'
  }
  if(full)rows10();else totals()
 }
 function safeNumber(v){return Number.isFinite(+v)?+v:0}
 function dashboard(){
  api.stop()
  for(let k of ['designer','oldPV','wire','bat','equipment','roof'])$(k).hidden=true
  for(let k of tabs)$(k).setAttribute('aria-pressed','false')
  pro.hidden=false;$('projectTab').setAttribute('aria-pressed','true')
  $('pdf').disabled=false;put('pdf','Hồ sơ PDF')
  put('leadPV','V1.2 · Quản lý dự án và lập dự toán');put('notice','')
  save();group10();list();$('pRows').replaceChildren();refresh10(true,true);sub(pane)
 }
 const tabs=['roofTab','designTab','energyTab','wireTab','batTab','eqTab']
 for(let id of tabs){
  let prev=$(id).onclick
  $(id).onclick=()=>{
   pro.hidden=true;$('projectTab').setAttribute('aria-pressed','false');put('pdf','In / PDF');notice10('')
   prev();later()
  }
 }
 $('projectTab').onclick=dashboard
 const go=(i)=>{sub(i);$('pTab'+i).scrollIntoView({block:'nearest'})}
 for(let i=0;i<3;i++)$('pTab'+i).onclick=()=>go(i)
 $('pRoof').onclick=$('pArt').onclick=()=>$('roofTab').click()
 $('pPv').onclick=()=>$('designTab').click()
 $('pEquip').onclick=()=>$('eqTab').click()
 $('pEnergy').onclick=()=>$('energyTab').click()
 $('pToCost').onclick=$('pVisitCost').onclick=()=>go(1)
 $('pToDocs').onclick=()=>go(2)
 $('pdf').onclick=()=>{if(pro.hidden)window.print();else{go(2);$('pPane2').scrollIntoView({block:'start'})}}
 $('pSave').onclick=()=>{if(save(true)&&!pro.hidden)list()}
 $('pSearch').oninput=list
 $('pRows').addEventListener('change',e=>{if(e.target.dataset.k==='qty'&&e.target.value==='')refresh10(true)})
 $('pNew').onclick=()=>{if(book.items.length>=150)return notice10('Đã đủ 150 dự án.',true);if(!save(true))return
  let t=fresh10(factory);t.m.title='Dự án '+(book.items.length+1);book.items.unshift(t);open(t);$('m10_title').focus();$('m10_title').select()}
 $('pClone').onclick=()=>{if(book.items.length>=150||!save(true))return
  let t=copy10(p);t.id=code10();t.m.title=(p.m.title.slice(0,70)+' · Bản sao');t.m.ref='PV-'+t.id.slice(-5).toUpperCase();t.m.date=today10();t.m.status=0;book.items.unshift(t);open(t)}
 $('pDelete').onclick=()=>{if(book.items.length>1&&confirm('Xóa dự án “'+p.m.title+'” khỏi danh sách trên máy này?')){book.items=book.items.filter(t=>t.id!==p.id);open(book.items[0])}}
 $('pExtra').onclick=()=>{if(p.extra.length>=80)return notice10('Đã đủ 80 dòng bổ sung.',true)
  p.extra.push({title:'',unit:'gói',qty:1,price:0,kind:'Vật tư'});refresh10(true);$('pRows').querySelector('.item10:last-child input').focus();later()}
 $('pRows').onclick=e=>{if(e.target.dataset.remove!=null){p.extra.splice(+e.target.dataset.remove,1);refresh10(true);later()}}
 $('pClear').onclick=()=>{if(confirm('Đưa toàn bộ đơn giá của dự án này về 0?')){p.price={};for(let a of p.extra)a.price=0;refresh10(true);later()}}
 $('pUnfix').onclick=()=>{if(confirm('Bỏ số lượng nhập đè và tính lại từ thiết kế?')){p.manual={};refresh10(true);later()}}
 $('pFromWire').onclick=()=>{
  let id=$('wMode').value==='dc'?'dc':'ac'
  if(!$('wL').validity.valid)return notice10('Chiều dài tuyến dây chưa hợp lệ.',true)
  let k=$('m10_'+id);p.m[id]=Math.round(+$('wL').value*100)/100;k.value=p.m[id]
  delete p.manual[id==='dc'?'cable':'ac'];refresh10(true);later();notice10('Đã lấy chiều dài một chiều '+id.toUpperCase()+' và tính lại khối lượng cáp tương ứng.')
 }
 $('pCapital').onclick=()=>{
  if($('pCapital').disabled)return
  $('inv').value=doc.total/1e6;render();p.s.energy=inputs();refresh10();save();notice10('Đã cập nhật vốn đầu tư trong Sản lượng & chi phí.')
 }
 pro.addEventListener('input',e=>{
  const el=e.target,a=el.dataset
  if(el.id==='pSearch'||el.id==='pFile')return
  let full=false
  if(a.meta){let k=a.meta;p.m[k]=typeof p.m[k]==='number'?+el.value:el.value;if(['title','status','ref','client','place'].includes(k))list()}
  else if(el.id==='pBattery'){p.m.battery=el.checked;full=true}
  else if(el.id==='pDemo'){p.m.demo=el.checked;list()}
  else if(a.line!=null){
   let line=doc.lines[+a.line],v=el.type==='number'?+el.value:el.value
   if(line.other)p.extra[+line.id.slice(1)][a.k]=v
   else if(a.k==='price')p.price[line.id]=v
   else if(el.value==='')delete p.manual[line.id]
   else p.manual[line.id]=v
  }else return
  notice10('');refresh10(full);later()
 })
 function download10(name,body,mime){
  const a=document.createElement('a');const outBlob11=new Blob([body],{type:mime});a.download=name
  offer11(a,outBlob11)
 }
 function output(kind){
  p.s=snapshot();refresh10()
  if(doc.errors.length)return notice10(doc.errors[0],true)
  const code=p.m.ref.replace(/[^a-zA-Z0-9_-]/g,'-')
  try{
   if(kind==='csv')download10('BOM-'+code+'.csv',csv10(doc),'text/csv;charset=utf-8')
   else download10((kind==='tech'?'Ky-thuat-':'Bao-gia-')+code+'.pdf',report10(doc,kind==='tech'),'application/pdf')
   save()
  }catch{notice10('Không tạo được tệp. Kiểm tra dữ liệu và thử lại.',true)}
 }
 $('pCsv').onclick=()=>output('csv');$('pQuote').onclick=()=>output('quote');$('pTech').onclick=()=>output('tech')
 $('pBackup').onclick=()=>{if(save(true))download10('Tai-Solar-V1-'+today10()+'.json',JSON.stringify(book,null,2),'application/json')}
 $('pImport').onclick=()=>$('pFile').click()
 $('pFile').onchange=async()=>{
  let file=$('pFile').files[0];$('pFile').value=''
  if(!file||!save(true))return
  try{
   if(file.size>8000000)throw Error()
   const incoming=unpack(JSON.parse(await file.text()))
   if(incoming.items.length+book.items.length>150)return notice10('Tệp vượt giới hạn 150 dự án sau khi nhập.',true)
   let dest=incoming.items.find(t=>t.id===incoming.active)||incoming.items[0]
   for(let q of incoming.items)q.id=code10()
   book.items.unshift(...incoming.items);open(dest);notice10('Đã thêm '+incoming.items.length+' dự án. Các dự án trước vẫn được giữ lại.')
  }catch{notice10('Không thể nhập. Chọn JSON sao lưu từ V1.0 còn nguyên dữ liệu, tối đa 8 MB.',true)}
 }
 document.addEventListener('input',e=>{if(!pro.contains(e.target))later()})
 document.addEventListener('click',e=>{if(!pro.contains(e.target)&&e.target.closest('button,[data-cell]'))later()})
 document.addEventListener('pointerup',e=>{if($('roof').contains(e.target))later()})
 window.addEventListener('pagehide',()=>save())
 api.dirty=later
 load(p.s);dashboard()
}

initEq()
initProjects10()


function phone11(){
 const mobile=window.matchMedia('(max-width:870px)')
 const tabs=[...document.querySelectorAll('main .switch>button')]
 const menu=$('more11'),toMore=$('tools11'),shelf=$('shelf11'),side=shelf.closest('aside')
 const sections=[...document.querySelectorAll('#mobile11 [data-go]')]
 const choose=(id)=>{
  document.body.dataset.screen=id
  for(const el of sections)el.setAttribute('aria-pressed',String(el.dataset.go===id))
  toMore.setAttribute('aria-pressed',String(!['projectTab','roofTab','designTab'].includes(id)))
  let title={designTab:'Chuỗi pin & MPPT',roofTab:'Mái 3D & bóng che',energyTab:'Sản lượng & chi phí',batTab:'Pin lưu trữ',wireTab:'Dây & sụt áp',eqTab:'Thư viện thiết bị',projectTab:'Điện mặt trời mái nhà'}
  document.querySelector('.lead h1').textContent=mobile.matches?title[id]:'Điện mặt trời mái nhà'
  if(mobile.matches){
   put('pdf',id==='projectTab'?'PDF':'In / PDF')
   put('pSave','Lưu')
  }else{put('pdf',id==='projectTab'?'Hồ sơ PDF':'In / PDF');put('pSave','Lưu dự án')}
 }
 const expand=on=>{menu.hidden=!on;toMore.setAttribute('aria-expanded',String(on))}
 const fold=on=>{side.classList.toggle('open11',on);shelf.setAttribute('aria-expanded',String(on))}
 const top=()=>{if(mobile.matches)window.scrollTo(0,0)}
 const gotoPane=()=>{if(mobile.matches)$('pTab0').closest('.tabs10').scrollIntoView({block:'start'})}
 shelf.onclick=()=>fold(!side.classList.contains('open11'))
 toMore.onclick=()=>expand(menu.hidden)
 document.addEventListener('click',e=>{if(!menu.hidden&&!$('mobile11').contains(e.target))expand(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){expand(false);toMore.focus()}})
 for(const el of sections)el.onclick=()=>{
  expand(false);fold(false)
  const id=el.dataset.go
  $(id).click()
  if(id==='projectTab')$('pTab0').click()
  top()
 }
 for(const b of tabs){
  const was=b.onclick
  b.onclick=()=>{was();expand(false);choose(b.id);top()}
 }
 $('pList').addEventListener('click',e=>{if(e.target.closest('button'))fold(false)})
 $('pNew').addEventListener('click',()=>{fold(false);if(mobile.matches)$('m10_title').scrollIntoView({block:'center'})})
 $('pClone').addEventListener('click',()=>fold(false))
 for(let id of ['pTab0','pTab1','pTab2','pToCost','pVisitCost','pToDocs'])$(id).addEventListener('click',gotoPane)
 $('pSave').addEventListener('click',()=>{if(mobile.matches&&!$('pState').hidden)$('pState').scrollIntoView({block:'start'})})
 const watch=()=>{let active=tabs.find(b=>b.getAttribute('aria-pressed')==='true');choose(active?active.id:'projectTab')}
 if(mobile.addEventListener)mobile.addEventListener('change',watch);else mobile.addListener(watch)
 function keypads(root){
  for(let el of root.querySelectorAll('input[type=number]')){
   if(el.min!==''&&+el.min>=0)el.inputMode=el.step==='1'?'numeric':'decimal'
   el.enterKeyHint='done'
  }
 }
 keypads(document)
 const fields11=new MutationObserver(records=>{
   for(const rec of records)for(const node of rec.addedNodes)if(node.nodeType===1){
    if(node.matches('input[type=number]')){if(node.min!==''&&+node.min>=0)node.inputMode=node.step==='1'?'numeric':'decimal';node.enterKeyHint='done'}
    else if(!node.matches('svg,path,g'))keypads(node)
   }
 })
 for(let id of ['pInfo','pTerms','pFees','pRoutes','pRows','rObstacles','tracks'])if($(id))fields11.observe($(id),{childList:true,subtree:true})
 watch()
 document.body.classList.remove('loading11')
 $('boot11')?.remove()
}
phone11()
function offer11(a,blob){
 let u=URL.createObjectURL(blob)
 a.href=u
 if(!matchMedia('(max-width:870px), (pointer:coarse)').matches||typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal){
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),90000);return
 }
 const dlg=document.createElement('dialog');dlg.id='files11'
 dlg.setAttribute('aria-labelledby','file11title')
 dlg.innerHTML='<div><strong id="file11title">Tệp đã sẵn sàng</strong><button type="button" aria-label="Đóng">×</button></div><p></p><div id="file11list"></div><p id="file11note"></p>'
 dlg.querySelector('button').onclick=()=>dlg.close()
 dlg.querySelector('p').textContent=a.download+' · '+Math.max(1,Math.ceil(blob.size/1024))+' KB'
 const list=dlg.querySelector('#file11list'),note=dlg.querySelector('#file11note')
 if(blob.type.includes('pdf')){
  let b=document.createElement('a');b.textContent='Mở PDF';b.href=u;b.target='_blank';b.rel='noopener';list.append(b)
  note.textContent='Trên iPhone, mở PDF rồi chọn Chia sẻ và Lưu vào Tệp.'
 }else note.textContent='Bạn có thể tải tệp về để dùng trên thiết bị khác.'
 a.textContent='Tải xuống';list.append(a)
 try{
  const f=new File([blob],a.download,{type:blob.type.split(';')[0]})
  if(navigator.share&&navigator.canShare?.({files:[f]})){
   let b=document.createElement('button');b.textContent='Chia sẻ hoặc lưu vào Tệp'
   b.onclick=async()=>{try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')note.textContent='Hãy dùng nút Tải xuống ở trên.'}}
   list.append(b)
  }
 }catch{}
 dlg.onclose=()=>{dlg.remove();setTimeout(()=>URL.revokeObjectURL(u),90000)}
 document.body.append(dlg);dlg.showModal()
}
// Optional deep-link preset from TAI.WORLD mini estimator (?kwp=5&psh=4.3&pr=80)
;(() => {
  try {
    const q = new URLSearchParams(location.search);
    const kwp = Number(q.get('kwp'));
    const psh = Number(q.get('psh'));
    const pr = Number(q.get('pr'));
    if (!Number.isFinite(kwp) || kwp <= 0) return;
    const panels = Math.max(1, Math.min(999, Math.round((kwp * 1000) / 500)));
    const wp = Math.max(100, Math.min(1500, Math.round((kwp * 1000) / panels)));
    if ($('n')) $('n').value = panels;
    if ($('w')) $('w').value = wp;
    if ($('ac')) $('ac').value = Math.max(1, Math.round(kwp * 10) / 10);
    if (Number.isFinite(psh) && psh >= 1 && psh <= 10 && $('sun')) {
      $('sun').value = psh;
      $('handSolar')?.click();
    }
    if (Number.isFinite(pr) && pr >= 40 && pr <= 100 && $('pr')) $('pr').value = pr;
    $('energyTab')?.click();
    $('form')?.dispatchEvent(new Event('input', { bubbles: true }));
    const msg = 'Đã nạp cấu hình ' + fmt(kwp, 1) + ' kWp' + (Number.isFinite(psh) ? ' · ' + fmt(psh, 1) + ' h/ngày' : '') + (Number.isFinite(pr) ? ' · PR ' + fmt(pr, 0) + '%' : '') + ' từ TAI.WORLD';
    if ($('notice')) {
      put('notice', msg);
      setTimeout(() => { if ($('notice')) put('notice', msg); }, 80);
    }
  } catch {}
})();
