'use strict'
const $ = s=>document.querySelector(s)
const app=$('#app'), tabs=$('#tabs'), sheet=$('#sheet')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const svg=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
const btn=(to,html,cls='',label='')=>`<button type="button" class="${cls}" data-do="${esc(to)}" ${label?'aria-label="'+esc(label)+'"':''}>${html}</button>`
const icon=(to,name,label,cls='')=>btn(to,svg(name),'icon '+cls,label)
const img=(c,cls='')=>`<img src="${c.img}" alt="${c.name}" class="${cls}">`
const arrow=svg('ChevronRight',16)
const heading=(title,more='')=>`<div class="heading"><h2>${title}</h2>${more}</div>`
const header=title=>`<header class="bar">${icon('back','ChevronLeft','返回')}<h1>${esc(title)}</h1><span></span></header>`
const empty=text=>`<div class="empty">${svg('Luggage',42)}<p>${text}</p>${btn('dest','探索目的地','primary')}</div>`
const nav=[['home','House','首页'],['inbox','MessageCircle','消息'],['travel','Orbit','社区'],['trips','CalendarDays','行程'],['me','UserRound','我的']]
let saved={}
try{saved=JSON.parse(localStorage.getItem('ctrip.v1'))||{}}catch{}
const state=Object.assign({city:0,favs:[],likes:[],recent:[],history:[],plans:[],signs:[],samples:true,bookings:[],marks:[],scores:{},changes:{}},saved)
function save(){
 try{localStorage.setItem('ctrip.v1',JSON.stringify(state))}
 catch{toast('浏览器未允许储存，仅在本次打开时有效')}
}
let timeout,rotator,rec
function toast(text){
 clearTimeout(timeout)
 $('#toast').textContent=text
 timeout=setTimeout(()=>$('#toast').textContent='',2100)
}
const ui={slide:0,region:'热门推荐',topic:'推荐',limit:6,order:false}
const offsets={}, queries={}
const route=()=>{try{return decodeURIComponent(location.hash.slice(1))||'home'}catch{return 'home'}}
let current=route()
const parts=()=>current.split('/')
const city=()=>cities[state.city]
function go(to){
 if(to===current){if(sheet.open)sheet.close();window.scrollTo(0,0);return}
 if(!to.startsWith('search/')) stopVoice()
 offsets[current]=scrollY
 history.pushState({depth:(history.state?.depth||0)+1},'','#'+encodeURI(to))
 render()
}
function back(){
 if(history.state?.depth)history.back()
 else{history.replaceState({},'','#home');render()}
}
history.scrollRestoration='manual'
window.addEventListener('popstate',()=>{offsets[current]=scrollY;render()})

function launcher(scope,placeholder){
 return `<div class="launcher">${btn('search/'+scope,svg('Search',18)+`<span>${placeholder}</span>`,'query') }${icon('speak/'+scope,'Mic','语音搜索','mic')}</div>`
}
// 本机订单、手动计划和足迹使用不同来源。日历按当地日期推进，跨时区不转换已记录的日期。
const isoDay=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const shift=(day,n)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return isoDay(d)}
const nights=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const shortDay=d=>+d.slice(5,7)+'月'+ +d.slice(8)+'日'
const weekday=d=>'周'+'日一二三四五六'[new Date(d+'T12:00:00').getDay()]
const orderTabs=['全部','待付款','未出行','退款/售后','待点评']
const product={酒店:['Hotel','#fa6267'],火车票:['TrainFront','#9176fd'],机票:['Plane','#208afb'],门票:['Ticket','#16baaa']}
const freshFilters=()=>({valid:false,period:'',start:'',end:'',type:''})
const view={q:'',filters:freshFilters(),past:false,year:'全部',world:false,hotel:null}
const options=(list,val)=>list.map(v=>`<option ${v==val?'selected':''}>${esc(v)}</option>`).join('')
const dateInput=(name,val,min='',max='')=>`<input type="date" name="${name}" value="${val}" min="${min}" max="${max}" required>`
function examples(day){
 return [
 ['T101','火车票',5,2,0,0,73,'','上海虹桥','杭州东','08:26','09:24','G 701 · 二等座'],
 ['H102','酒店',5,2,2,-1,656],
 ['P103','门票',5,3,0,-2,68,'pay'],
 ['H104','酒店',1,22,3,-6,1197,'refund'],
 ['F105','机票',4,-22,0,-28,590,'','上海虹桥','成都双流','10:40','13:50','CA 602 · 经济舱'],
 ['H106','酒店',4,-22,3,-30,894],
 ['P107','门票',2,-72,0,-79,90],
 ['H108','酒店',6,-395,2,-421,1256],
 ['H109','酒店',3,-780,1,-790,468]
 ].map(([id,type,place,start,len,booked,amount,flag='',from,to,depart,arrive,code])=>({
 id,type,place,date:shift(day,start),end:shift(day,start+len),booked:shift(day,booked),amount,flag,from,to,depart,arrive,code,example:true}))
}
if(!state.demoDay){state.demoDay=isoDay();save()}
function records(){
 return [...state.bookings,...(state.samples?examples(state.demoDay):[])].map(o=>({...o,
 flag:state.changes[o.id]??o.flag,score:state.scores[o.id]||0})).sort((a,b)=>b.booked.localeCompare(a.booked))
}
const getOrder=id=>records().find(o=>o.id===id)
function status(o,day=isoDay()){
 if(o.flag==='refund'||o.flag==='cancel'||(o.flag==='pay'&&o.date<day))return '已取消'
 if(o.flag==='pay')return '待付款'
 if(o.end<day)return '已完成'
 if(o.date<=day)return '出行中'
 return '未出行'
}
const activeOrder=o=>['未出行','出行中'].includes(status(o))
const reviewable=o=>status(o)==='已完成'&&!o.score
const displayStatus=o=>status(o)==='未出行'?(o.from?'已出票':'预订成功'):status(o)
function info(o){
 const c=cities[o.place],len=nights(o.date,o.end)
 if(o.from)return [o.from+' → '+o.to,o.date+'　'+o.depart+' – '+o.arrive,o.code]
 if(o.type==='酒店')return [c.hotel,c.name+' · '+c.spots[0]+'附近',o.date+' 至 '+o.end+' · '+len+'晚'+(o.rooms||1)+'间 · 双人房']
 return [c.name+' · '+c.spots[0]+'游览票',o.date+' 有效 · 1份','成人票 · 上午场']
}
function eligible(o,tab,f=view.filters,q=view.q){
 const s=status(o)
 if(![true,s==='待付款',activeOrder(o),o.flag==='refund',reviewable(o)][tab])return false
 if(f.valid&&['待付款','已取消'].includes(s)||f.type&&o.type!==f.type)return false
 if(f.start&&o.booked<f.start||f.end&&o.booked>f.end)return false
 if(f.period==='一年内'&&o.booked<shift(isoDay(),-365))return false
 if(f.period&&f.period!=='一年内'&&!o.booked.startsWith(f.period))return false
 return [o.type,o.id,cities[o.place].name,cities[o.place].en,...info(o)].join(' ').toLowerCase().includes(q.trim().toLowerCase())
}
function badge(type){
 const [ic,tone]=product[type]
 return `<i class="typeicon" style="background:${tone}">${svg(ic,14)}</i>`
}
function orderActions(o){
 const s=status(o),id=o.id
 if(s==='待付款')return btn('change/'+id+'/cancel','取消订单')+btn('change/'+id+'/confirm','标记已付','accent')
 if(activeOrder(o))return btn('change/'+id+'/refund','记录退订')+btn('trips','查看行程','accent')
 return (s==='已完成'?btn('rate/'+id,o.score?'我的点评':'点评'):'')+btn('again/'+id,o.from?'查看路线':'再次预订')
}
function orderCard(o){
 const [title,line,sub]=info(o)
 return `<article class="oc ${status(o)==='已取消'?'void':''}">
 ${btn('order/'+o.id,`<div class="flex">${badge(o.type)}<b>${o.type}</b><span class="push">${displayStatus(o)}</span></div>
 <div class="ocbody"><b>${title}</b><p>${line}</p><p>${sub}</p><strong>¥${o.amount}</strong>${o.flag==='refund'?'<small>已退款 ¥'+o.amount+'</small>':''}</div>`,'ocopen')}
 <div class="ocactions">${btn('order/'+o.id,'订单详情'+arrow)}${orderActions(o)}</div></article>`
}
function orderResults(tab){
 const rows=records().filter(o=>eligible(o,tab))
 return (tab===2?btn('trips',svg('CalendarDays',17)+' 去 <b>行程</b> 看您的旅行安排'+arrow,'refer'):'')+
 (rows.length?rows.map(orderCard).join(''):`<div class="empty">${svg('ClipboardList',48)}<p>暂无相关订单</p>${btn('resetOrders','查看全部订单','more')}</div>`)
}
function orders(tab){
 const f=view.filters,filtered=Object.values(f).some(Boolean)
 return `<section class="orders"><div class="ordhead">
 <div class="flex">${icon('back','ChevronLeft','返回')}<label>${svg('Search',15)}<input id="findOrder" type="search" maxlength="60" value="${esc(view.q)}" placeholder="搜索订单" aria-label="搜索订单"></label>
 ${btn('filter',svg('Funnel',16)+(f.type?f.type+'订单':filtered?'已筛选':'筛选'),filtered?'accent':'') }${icon('orderMenu','Ellipsis','订单选项')}</div>
 <div class="otabs">${orderTabs.map((t,i)=>btn('otab/'+i,t,i===tab?'picked':'')).join('')}</div></div>
 <div id="olist">${orderResults(tab)}</div></section>`
}
function filters(){
 const f=view.filters,year=+isoDay().slice(0,4)
 const choices=(k,arr)=>arr.map(x=>`<label><input type="radio" name="${k}" value="${x}" ${f[k]===x?'checked':''}><span>${x||'全部'}</span></label>`).join('')
 show('筛选订单',`<form id="filters"><h3>订单状态</h3><div><label><input type="checkbox" name="valid" ${f.valid?'checked':''}><span>有效</span></label></div>
 <h3>预订时间</h3><div>${choices('period',['','一年内',...Array.from(new Set(records().map(o=>o.booked.slice(0,4)).concat(String(year))))])}</div>
 <section><label>起始日期<input type="date" name="start" value="${f.start}"></label><label>截止日期<input type="date" name="end" value="${f.end}"></label></section>
 <h3>旅行产品</h3><div>${choices('type',['',...Object.keys(product)])}</div><p role="alert"></p>
 <footer>${btn('filterReset','重置')}<button class="primary">确认</button></footer></form>`)
 sheet.className='drawer'
 const form=$('#filters')
 form.onchange=e=>{
 const {period,start,end}=form.elements
 if(e.target.name==='period')start.value=end.value=''
 if(['start','end'].includes(e.target.name))period.value=''
 }
 form.onsubmit=e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(form))
 if(f.start&&f.end&&f.start>f.end){$('#filters p').textContent='截止日期应不早于起始日期';return}
 view.filters={...freshFilters(),...f};offsets[current]=0;render()
 }
}
function orderDetail(o){
 if(!o)return header('订单详情')+empty('未找到这笔订单')
 const [title,sub,line]=info(o)
 return `<section class="receipt">${header('订单号 '+o.id)}<h1>${displayStatus(o)}</h1>
 <div class="hint">仅供行程规划，不可作为出行凭证</div>
 <article>${badge(o.type)} ${o.type}<h2>${title}</h2><p>${sub}</p><p>${line}</p>
 ${o.rooms?'<p>'+o.guests+' 位成人 · 含双早</p>':''}
 ${btn('city/'+o.place,cities[o.place].name+'旅行攻略'+arrow,'more')}</article>
 <article>${heading('费用明细')}<p>预订时间 <b>${o.booked}</b></p><p>订单金额 <b>¥${o.amount}</b></p>${o.flag==='refund'?'<p>退款金额<b>¥'+o.amount+'</b></p>':''}
 <p>来源 <b>${o.example?'预置行程':'手动添加'}</b></p></article>
 ${status(o)==='已完成'?btn('allMemory/'+o.place,svg('Footprints')+' 查看旅行记录'+arrow,'refer'):''}
 <div class="actions">${orderActions(o)}</div></section>`
}
function openOrders(tab=0,type=''){
 view.q='';view.filters={...freshFilters(),type}
 offsets['orders/'+tab]=0
 if(parts()[0]==='orders')replaceTab(tab)
 else go('orders/'+tab)
}
function replaceTab(tab){
 history.replaceState(history.state,'','#orders/'+tab)
 offsets['orders/'+tab]=0;render()
}
function createOrder(place,type,date,end,rooms=1,guests=1){
 const c=cities[place]
 if(date<isoDay()||end<date||(type==='酒店'&&end===date))return
 const amount=type==='酒店'?nights(date,end)*rooms*c.price:68
 const o={id:'D'+Date.now().toString(36).toUpperCase(),place,type,date,end,rooms:type==='酒店'?rooms:0,guests,amount,booked:isoDay(),flag:'pay'}
 state.bookings.unshift(o);save();go('order/'+o.id)
}
function booking(place,type){
 const c=cities[place],hotel=type==='酒店',p=view.hotel
 const preset=hotel&&p?.place===place&&p.date>=isoDay()?p:null
 const date=preset?.date||isoDay()
 show('记录预订',`<form id="book"><h3>${hotel?c.hotel:c.spots[0]+'游览票'}</h3>
 <label>${hotel?'入住':'游玩'}日期${dateInput('date',date,isoDay())}</label>
 ${hotel?`<label>离店日期${dateInput('end',preset?.end||shift(date,1),shift(date,1))}</label><label>房间<select name="rooms">${options([1,2,3,4],preset?.rooms||1)}</select>成人<select name="guests">${options([1,2,3,4],preset?.guests||1)}</select></label>`:''}
 <p>只保存到本机，不会向商家提交或扣款。</p><button class="primary"></button></form>`)
 bindDates($('#book'),hotel,(date,end,rooms,guests)=>createOrder(place,type,date,end,rooms,guests),hotel?c.price:68)
}
function bindDates(form,hotel,submit,price){
 function values(){
 const {date,end,rooms,guests}=form.elements
 if(hotel){end.min=shift(date.value||isoDay(),1);if(end.value<end.min)end.value=end.min}
 return [date.value,end?.value||date.value,Number(rooms?.value||1),Number(guests?.value||1)]
 }
 form.onchange=()=>{
 const [date,end,num]=values(),len=hotel&&date?nights(date,end):1
 form.querySelector('.primary').textContent=price?'保存订单 · ¥'+len*num*price:'查 询 · 共'+len+'晚'
 }
 form.onchange()
 form.onsubmit=e=>{e.preventDefault();submit(...values())}
}
function hotels(){
 const p=view.hotel||{place:state.city},date=p.date>=isoDay()?p.date:isoDay()
 return `<section class="hotels"><div>${icon('back','ChevronLeft','返回')}<b>酒店</b>${btn('openHotel','我的订单'+arrow)}</div>
 <form id="hotel"><h2>酒店查询</h2><label>目的地<select name="city">${options(cities.map(c=>c.name),cities[p.place].name)}</select></label>
 <div><label>入住${dateInput('date',date,isoDay())}</label><label>离店${dateInput('end',p.end||shift(date,1),shift(date,1))}</label></div>
 <label>房间<select name="rooms">${options([1,2,3,4],p.rooms||1)}</select>成人<select name="guests">${options([1,2,3,4],p.guests||1)}</select></label>
 <button class="primary">查询</button></form>
 ${heading('精选住宿',btn('sort',ui.order?'恢复推荐排序':'价格从低到高','more'))}
 ${cities.slice().sort((a,b)=>ui.order?a.price-b.price:0).map(c=>listRow(c,'stay/'+c.id,c.hotel,c.name+' · '+c.spots[0]+'附近','<strong class="price">¥'+c.price+'</strong>')).join('')}</section>`
}


function myTrips(){
 const manual=state.plans.map((p,i)=>({...p,end:p.date,index:i,manual:true,place:+p.id}))
 const list=[...records().filter(o=>activeOrder(o)||status(o)==='已完成'),...manual]
 .filter(o=>(o.end<isoDay())===view.past)
 .sort((a,b)=>(view.past?-1:1)*a.date.localeCompare(b.date))
 const first=list[0]
 const card=(o,i)=>{
 const c=cities[o.place],prior=list[i-1]
 const nextDay=prior?.date!==o.date
 const head=nextDay?(o.date.slice(0,4)!==isoDay().slice(0,4)?o.date.slice(0,4)+'年':'')+shortDay(o.date)+' <small>'+weekday(o.date)+'</small>':''
 const data=o.manual?null:info(o)
 return `<div class="stop"><h3>${head} <small>· 前往${c.name}</small></h3>
 <article>${o.manual?`<div class="flex">${svg('NotebookPen',17)}手动计划 · ${esc(o.origin)}出发${icon('remove/'+o.index,'Trash2','移除行程','push')}</div>${listRow(c,o.path,esc(o.name),esc(o.date))}`:
 `<div class="flex">${badge(o.type)}${o.code||o.type}</div>
 ${o.from?`<div class="rail"><div><b>${o.depart}</b>${o.from}</div><span>${svg('ArrowRight',24)}<br>直达</span><div><b>${o.arrive}</b>${o.to}</div></div>`:
 `<div class="flex lodging">${img(c)}<div><b>${data[0]}</b><p>${data[2]}</p></div></div>`}
 <p class="ticketline">${displayStatus(o)}　${o.from?o.code.split(' · ')[1]:data[1]}</p>
 <div class="triplinks">${btn('order/'+o.id,'查看详情')}${btn('city/'+o.place,'目的地攻略')}</div>`}</article></div>`
 }
 return `<div class="tripcover"><nav>${btn('plans',svg('Route',19)+'我的路线') }${btn('marks',svg('MapPinned',19)+'旅行足迹')}${btn('tripMenu',svg('ListFilter',19)+'更多')}</nav>
 <div class="flex"><h1>我的行程</h1></div>
 <div class="tripfocus"><div class="flex">${btn('when/next','近期行程',!view.past?'accent':'')}${btn('when/past','历史行程',view.past?'accent':'')}${btn('openOrders/0','全部订单'+arrow,'push')}</div>
 ${first?listRow(cities[first.place],'city/'+first.place,cities[first.place].name+' · '+cities[first.place].theme,cities[first.place].spots.join(' · ')):'<p>本栏暂无行程</p>'}</div></div>
 <section class="timeline">${list.map(card).join('')||btn('dest','去探索目的地'+arrow,'more')}</section>${icon('addTrip','Plus','添加行程','addtrip')}`
}
// 足迹按到访城市去重，详情保留每一次到访。手动计划不推断为已出行。
const countries=['中国','中国','中国','中国','中国','中国','日本','法国','泰国']
function visits(){
 return [...records().filter(o=>status(o)==='已完成'),...state.marks.map((o,index)=>({...o,index,manual:true}))].sort((a,b)=>b.date.localeCompare(a.date))
}
function shownVisits(){
 return visits().filter(o=>(view.world||o.place<6)&&(view.year==='全部'||o.date.startsWith(view.year)))
}
function marks(){
 const all=visits(),years=['全部',...new Set(all.map(o=>o.date.slice(0,4)))]
 if(!years.includes(view.year))view.year='全部'
 const list=shownVisits(),ids=[...new Set(list.map(o=>o.place))]
 const count=new Set(ids.map(id=>countries[id])).size
 const points=view.world?[[290,108],[257,190],[212,141],[245,50],[189,91],[278,146],[332,76],[39,55],[194,198]]:[[303,111],[193,199],[56,148],[232,40],[100,91],[267,146]]
 const pins=ids.map(id=>{const [x,y]=points[id];return btn('memory/'+id,`<i></i>${cities[id].name}`,'pin').replace('class="pin"',`class="pin" style="left:${x/3.6}%;top:${y/2.4}%"`)})
 return `<section class="marks"><header class="flex">${icon('back','ChevronLeft','返回')}${svg('CircleUserRound',36)}<div><h1>我的旅行足迹</h1><small>${count} 个国家/地区　${ids.length} 个足迹</small></div></header>
 <div class="constellation"><svg viewBox="0 0 360 240" aria-hidden="true">
 <defs><pattern id="ocean" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="#6ca6ce" opacity=".42"/></pattern></defs>
 <ellipse cx="180" cy="120" rx="179" ry="112" fill="url(#ocean)" stroke="#275075"/>
 ${[50,100,145].map(r=>`<ellipse cx="180" cy="120" rx="${r}" ry="112" fill="none" stroke="#244868"/>`).join('')}
 ${[30,65].map(r=>`<ellipse cx="180" cy="120" rx="179" ry="${r}" fill="none" stroke="#244868"/>`).join('')}
 <polyline points="${ids.map(i=>points[i].join(',')).join(' ')}" stroke="#61d6ff" stroke-dasharray="4 4" fill="none"/></svg>${pins.join('')}</div>
 <div class="flex"><div class="modes">${btn('mode/world','世界',view.world?'lit':'')}${btn('mode/cn','中国',!view.world?'lit':'')}</div><small>城市示意图</small>${btn('addMark',svg('CirclePlus',17)+' 添加足迹','push')}</div>
 <nav>${years.map(y=>btn('year/'+y,y,view.year===y?'yfocus':'')).join('')}</nav>
 <article><span>我已去过</span><b>${ids.length} 座城市</b><b>${list.length} 条记录</b></article>
 <div class="tiles">${ids.map(id=>btn('memory/'+id,img(cities[id])+'<b>'+cities[id].name+'</b><small>'+list.find(o=>o.place===id).date.slice(0,4)+'</small>','tile')).join('')}</div>
 <footer>${list.length?'来自已完成的订单和手动足迹':'本范围还没有足迹'} · 仅保存在本机</footer></section>`
}
function memory(id){
 const c=cities[id],list=shownVisits().filter(o=>o.place===+id)
 return header(c.name+' · 旅行记录')+`<div class="pad"><img class="memory" src="${c.img}" alt="${c.name}">${heading(view.year+' · '+list.length+' 条记录')}
 ${list.map(o=>o.manual?`<div class="plan">${listRow(null,'city/'+id,o.date,'手动添加的足迹')}${icon('eraseMark/'+o.index,'Trash2','移除足迹')}</div>`:listRow(null,'order/'+o.id,info(o)[0],o.date+' · '+o.type+' · 已完成')).join('')}
 ${btn('city/'+id,'重温目的地'+arrow,'refer')}</div>`
}
function messages(){
 const rows=records().filter(o=>status(o)!=='已完成')
 return header('消息').replace(icon('back','ChevronLeft','返回'),'<span></span>')+`<section class="pad"><div class="hint">订单与出行提醒</div>
 ${listRow(null,'trips','我的行程','共 '+state.plans.length+' 条手动计划')}
 ${rows.map(o=>listRow(cities[o.place],'order/'+o.id,displayStatus(o)+' · '+info(o)[0],o.date+' · '+o.type)).join('')}
 ${btn('openOrders/0','查看全部订单'+arrow,'refer')}</section>`
}
const gem='<svg width="20" height="18" viewBox="0 0 40 34" aria-hidden="true"><path fill="#b5a8ff" d="M8 1h24l8 11-20 22L0 12Z"/><path fill="#7346dd" d="M0 12h40L20 34Z"/><path fill="#eeeaff" d="m8 1 4 11 8-11 8 11 4-11Z"/><path fill="#995cff" d="M12 12h16L20 34Z"/><path fill="#c590ff" d="m20 1 8 11H12Z"/></svg>'
const coin='<i class="coin">￥</i>'
const balance=()=>18620+5*state.signs.length
const signed=()=>state.signs.includes(isoDay())
const vouchers=[['酒店满 500 减 50',50,14,'酒店'],['机票满 800 减 30',30,30,'机票'],['门票满 100 减 10',10,7,'门票·玩乐'],['酒店满 300 减 20',20,-2,'酒店']]
const available=v=>shift(state.demoDay,v[2])>=isoDay()
const couponCount=()=>vouchers.filter(available).length
const purse=()=>[['现金','0.00','暂无现金记录'],['返现','0.00','暂无返现记录'],['礼品卡','0','还没有添加礼品卡'],['优惠券',couponCount(),'查看旅行优惠']]
const walletGrid=()=>'<div class="tools totals">'+purse().map(([t,n],i)=>btn(i===3?'coupons':'asset/'+i,'<b>'+n+'</b>'+t)).join('')+'</div>'
function benefits(page,key){
 const points=btn('points',coin+' 积分明细 · '+balance()+arrow,'refer')
 const checkin=btn('sign',signed()?'今日已签到':'签到领 5 积分','primary')
 if(page==='vip')return header('会员中心')+`<div class="pad"><div class="vipcard">${gem} 钻石贵宾<h2>尊敬的会员</h2>本机会员卡 · 旅行权益</div>
 <section class="block">${heading('我的权益')}${points}${btn('coupons',svg('Ticket')+' 专享优惠券 · '+couponCount()+' 张'+arrow,'refer')}${btn('marks',svg('Footprints')+' 查看旅行足迹'+arrow,'refer')}</section>
 <section class="block">${heading('每日签到')}<p>每天签到可积 5 分，已累计签到 ${state.signs.length} 天。</p>${checkin}</section></div>`
 if(page==='points')return header('我的积分')+`<div class="pad"><div class="vipcard">${coin} 可用积分<h2>${balance()}</h2>${checkin}</div>
 <section class="block">${heading('积分明细')}${state.signs.map(d=>'<p class="flex">每日签到 '+d+'<b class="push">+5</b></p>').join('')}<p class="flex">初始积分<b class="push">+18620</b></p><small>仅记录本机积分，不可抵扣或兑换。</small></section></div>`
 if(page==='wallet')return header('我的钱包')+`<div class="pad"><div class="vipcard">我的资产 · 元<h2>¥ 0.00</h2>现金、返现及礼品卡</div>${walletGrid()}<section class="block">${points}${btn('openOrders/0',svg('ReceiptText')+' 全部订单'+arrow,'refer')}<small>资产仅在本机展示，未连接资金账户，不提供收付款服务。</small></section></div>`
 const expired=key==='expired',list=vouchers.filter(v=>available(v)!==expired)
 return header('我的优惠券')+`<div class="pad"><div class="chips">${btn('coupons','可用 ('+couponCount()+')',expired?'':'selected')}${btn('coupons/expired','已过期',expired?'selected':'')}</div>
 ${list.map(([t,n,d,s])=>`<div class="block flex coupon"><strong>¥${n}</strong><div>${t}<br><small>有效期至 ${shift(state.demoDay,d)}</small></div>${expired?'':btn('service/'+s,'去看看','more push')}</div>`).join('')||'<p>暂无优惠券</p>'}<p>仅供本机查看，不能用于真实预订。</p></div>`
}
function me(){
 const shortcuts=[['favs','收藏',state.favs.length],['recent','浏览历史',state.recent.length],['points','积分',balance()],['coupons','优惠券',couponCount()]]
 const row=(labels,ics,actions)=>'<div class="tools">'+labels.map((x,i)=>btn(actions[i],svg(ics[i],24)+x,(i===3&&actions[i]==='openOrders/4'&&records().some(reviewable))?'redtip':'')).join('')+'</div>'
 return `<div class="member"><div class="flex"><span class="avatar">${svg('UserRound',26)}</span><h1>尊敬的会员</h1>
 <nav class="push">${[['locate','MapPin','出发地'],['sign','CalendarCheck',signed()?'已签':'签到'],['about','Info','关于'],['preferences','Settings','设置']].map(([a,i,t])=>btn(a,svg(i,20)+t)).join('')}</nav></div>
 ${btn('vip',gem+'钻石贵宾<span>解锁专属旅行权益</span><b class="push">查看权益 ›</b>','vipstrip flex')}
 <div class="tools totals">${shortcuts.map(([a,t,n])=>btn(a,'<b>'+n+'</b>'+t+(a==='points'&&!signed()?'<i>签到 +5</i>':''))).join('')}</div>
 ${row([...orderTabs.slice(1),'全部订单'],['Wallet','BaggageClaim','RotateCcw','MessageSquareText','ReceiptText'],[1,2,3,4,0].map(x=>'openOrders/'+x))}
 ${row(['我的行程','历史行程','手动计划','赞过','全部服务'],['CalendarDays','FileClock','ClipboardList','Heart','LayoutGrid'],['when/next','when/past','plans','likes','service/全部服务'])}
 <section class="block wallet">${heading('我的钱包',btn('wallet','现金 · 返现 · 礼品卡'+arrow,'more'))}${walletGrid()}</section>
 <div class="mylinks">${[['marks','Footprints','旅行足迹'],['dest','MapPinned','目的地'],['travel','Images','我的社区']].map(([a,i,t])=>btn(a,t+svg(i,22))).join('')}</div>
<section class="block">${heading('我的旅行',btn('marks','全部足迹'+arrow,'more'))}<div class="tiles">${[...new Set(visits().map(o=>o.place))].slice(0,3).map(id=>btn('allMemory/'+id,img(cities[id])+'<b>'+cities[id].name+'</b>','tile')).join('')}</div>${btn('addMark',svg('Plus',16)+'添加足迹','more')}</section>
 <section class="block">${heading('我的社区',btn('travel','携程社区'+arrow,'more'))}${feed([cities[1],cities[2]])}</section></div>`
}
function slide(n){
 ui.slide=(n+slides.length)%slides.length
 document.querySelectorAll('.slide').forEach((el,i)=>{
 el.classList.toggle('active',i===ui.slide)
 el.tabIndex=i===ui.slide?0:-1
 el.setAttribute('aria-hidden',i!==ui.slide)
 })
 document.querySelectorAll('.dots button').forEach((el,i)=>el.classList.toggle('on',i===ui.slide))
}
function home(){
 const hero=slides.map(([id,title,tag,src],i)=>btn('city/'+id,
  `<img alt="" src="${src}"><div class="slogan"><strong>${title}</strong><span>${tag}</span></div>`,'slide'+(i===ui.slide?' active':''))).join('')
 const dots=slides.map((_,i)=>btn('slide/'+i,'',i===ui.slide?'on':'','第'+(i+1)+'张')).join('')

 const top=[['酒店','Hotel','酒店'],['攻略/景点','BookOpen','攻略·景点'],['机票','Plane','机票'],['火车票','TrainFront','火车票'],['旅游/定制','Palmtree','旅游']]
 const lower=[['民宿/客栈','House','民宿·客栈'],['门票/玩乐','Ticket','门票·玩乐'],['接送机/包车','CarFront','接送机'],['租车','CarTaxiFront','专车·租车'],['跟团游','Flag','跟团游']]
 const services=list=>list.map(([label,ic,name])=>btn('service/'+name,svg(ic,24)+label)).join('')
 return `<header class="sky flex"><img src="icon180.png?v=210" alt=""><h1>携程旅行</h1>${btn('vip',gem+'钻石贵宾','push')}${btn('points',coin+balance())}</header>
 <section class="deck"><div class="majors">${services(top)}</div><div class="minors">${services(lower)}</div>
 ${btn('service/全部服务',svg('BusFront',14)+svg('Ship',14)+svg('Gift',14)+' 更多产品 '+svg('ChevronDown',12),'allproducts')}
 <div class="seek"><div class="flex">${btn('search/home',svg('Search',18)+'<span>目的地/酒店/景点/关键字</span><i>'+svg('Search',18)+'</i>','seekbutton')}${btn('dest',svg('MapPinned',21)+'目的地','atlas')}</div>
 <div class="suggest">${[1,2,0,3,5,4,8,6,7].map(id=>btn('city/'+id,cities[id].name)).join('')}</div></div></section>
 <div class="startfeed"><nav>${[['特价精选','BadgePercent','service/特价·爆款'],['门票玩乐','Ticket','service/门票·玩乐'],['行程规划','Route','trips'],['旅行足迹','Footprints','marks'],['全部订单','ReceiptText','openOrders/0']].map(([t,i,a])=>btn(a,t+svg(i,22))).join('')}</nav>
 ${feed([cities[1],cities[2],cities[0],cities[6],cities[3],cities[4]],`<section class="hero" aria-label="目的地推荐">${hero}<div class="dots">${dots}</div></section>`)}
 ${btn('travel','去社区看更多旅拍'+arrow,'refer')}</div>
 ${btn('speak/home',svg('Mic',20)+' 语音搜索','talk')}`
}


function recordAction(action){
 const [cmd,id,op]=action.split('/')
 const redraw=()=>{offsets[current]=0;render()}
 switch(cmd){
 case 'sign':
 if(!signed()){state.signs.unshift(isoDay());save();render(true);toast('签到成功，积分 +5')}
 else toast('今天已经签到啦')
 break
 case 'asset':{
 const [name,n,t]=purse()[+id];show(name,'<h2>¥ '+n+'</h2><p>'+t+'，仅在本机展示。</p>'+btn('wallet','我的钱包'+arrow,'refer'));break
 }
 case 'openOrders':openOrders(+id);break
 case 'openHotel':openOrders(0,'酒店');break
 case 'otab':replaceTab(+id);break
 case 'resetOrders':openOrders();break
 case 'filter':filters();break
 case 'filterReset':{
 const f=$('#filters').elements
 f.period.value=f.type.value=f.start.value=f.end.value='';f.valid.checked=false;$('#filters p').textContent='';break
 }
 case 'orderMenu':show('订单选项',btn('resetOrders','清除筛选与搜索','refer')+btn('trips','我的行程','refer')+btn('preferences','行程设置','refer'));break
 case 'book':booking(+id,op);break
 case 'again':{
 const o=getOrder(id)
 if(o.from)go('service/'+o.type)
 else booking(o.place,o.type)
 break
 }
 case 'change':{
 const o=getOrder(id),label={refund:'记录退订',cancel:'取消订单',confirm:'标记已付'}[op]
 show(label,`<p>${info(o)[0]} · ¥${o.amount}</p><p>仅更新本机状态，不会扣款、退款或通知商家。</p>${btn('apply/'+id+'/'+op,'确认'+label,'primary')}`);break
 }
 case 'apply':{
 const o=getOrder(id)
 if(!o||(op==='refund'?!activeOrder(o):status(o)!=='待付款')){render();break}
 state.changes[id]=op==='confirm'?'':op;save();render(true);toast(op==='confirm'?'已标记付款，已加入行程':'已取消订单记录');break
 }
 case 'rate':{
 const o=getOrder(id)
 show('我的点评',`<p>${info(o)[0]}</p><div class="stars">${[1,2,3,4,5].map(x=>btn('score/'+id+'/'+x,svg('Star',30),x<=o.score?'starred':'',x+'星')).join('')}</div><p>点选星级后保存在本机，不会公开发布。</p>`);break
 }
 case 'score':state.scores[id]=+op;save();render(true);toast('已保存 '+op+' 星点评');break
 case 'tripMenu':show('更多',btn('marks',svg('MapPinned')+' 旅行足迹'+arrow,'refer')+btn('openOrders/0',svg('ReceiptText')+' 全部订单'+arrow,'refer')+btn('when/past',svg('FileClock')+' 历史行程'+arrow,'refer'));sheet.className='drawer';break
 case 'when':view.past=id==='past';offsets.trips=0;if(current==='trips')render();else go('trips');break
 case 'addTrip':show('添加行程',btn('dest','选择目的地，加入手动计划'+arrow,'refer')+btn('service/酒店','添加酒店住宿'+arrow,'refer')+btn('addMark','补记过去的足迹'+arrow,'refer'));break
 case 'allMemory':view.world=true;view.year='全部';go('memory/'+id);break
 case 'year':view.year=id;render(true);break
 case 'mode':view.world=id==='world';render(true);break
 case 'addMark':{
 show('添加足迹',`<form id="mark"><label>到访城市<select name="place">${options(cities.map(c=>c.name),city().name)}</select></label><label>到访日期${dateInput('date',isoDay(),'1900-01-01',isoDay())}</label><p>仅保存在本机，同一天同一城市仅需添加一次。</p><button class="primary">保存足迹</button></form>`)
 $('#mark').onsubmit=e=>{
 e.preventDefault();const place=e.target.elements.place.selectedIndex,date=e.target.elements.date.value
 if(date>isoDay())return
 const exists=visits().some(o=>o.place===place&&o.date===date)
 if(!exists){state.marks.unshift({place,date});save()}
 view.year='全部';view.world=place>=6
 if(current==='marks')redraw();else go('marks')
 toast(exists?'已有这条足迹':'已保存足迹')
 };break
 }
 case 'eraseMark':show('移除手动足迹？',btn('deleteMark/'+id,'确认移除','primary'));break
 case 'deleteMark':state.marks.splice(+id,1);save();render();break
 case 'preferences':show('设置',btn('samples',state.samples?'隐藏预置订单和关联足迹':'显示预置订单和关联足迹','refer')+btn('install','添加到主屏幕'+arrow,'refer')+btn('about','关于应用 · 2.2'+arrow,'refer')+'<p>只影响预置记录的显示，本机添加的行程、订单和足迹将保留。</p>');break
 case 'samples':state.samples=!state.samples;save();render(true);break
 case 'forget':state.history.splice(+id,1);save();inputQuery('');break
 default:return false
 }
 return true
}


function tile(c){return btn('city/'+c.id,img(c)+`<b>${c.name}</b>`,'tile')}
function destinations(){
 const ids=regions[ui.region]
 return `<div class="subtop">${icon('back','ChevronLeft','返回')}<h1>目的地</h1>${launcher('dest','城市 / 景点 / 玩法')}</div>
 <div class="dest"><aside>${Object.keys(regions).map(k=>btn('region/'+k,k,k===ui.region?'selected':'')).join('')}</aside>
 <div class="places">${heading(ui.region)}<div class="tiles">${ids.map(i=>tile(cities[i])).join('')}</div>
 ${heading('人气玩法')}${ids.slice(0,3).map(id=>listRow(cities[id],'city/'+id,cities[id].name+'一日游',cities[id].spots.join(' · '))).join('')}</div></div>`
}
function feed(list,promo=''){
 return `<div class="feed">${[0,1].map(col=>'<div>'+(col===0?promo:'')+list.filter((_,i)=>i%2===col).map((c,j)=>{
 const liked=state.likes.includes(c.id)
 return `<article>${btn('post/'+c.id,`<div class="photo">${img(c)}<span>${svg('MapPin',13)}${c.name}</span></div><b>${c.title}</b>`,'story shape'+((j+col)%2))}
 <div class="byline"><span>${c.author}</span>${btn('like/'+c.id,svg('Heart',16)+(64+c.id*37+Number(liked)),'like'+(liked?' liked':''),liked?'取消点赞':'点赞')}</div></article>`
 }).join('')+'</div>').join('')}</div>`
}
function travel(){
 const list=[2,4,1,6,0,5,3,8,7].map(i=>cities[i]).filter(c=>ui.topic==='推荐'||ui.topic===c.tag||(ui.topic==='国内'&&c.id<6)||(ui.topic==='海外'&&c.id>=6))
 return `<div class="travelhead"><div class="subtop"><h1>社区</h1>${launcher('travel','搜索旅拍、地点、作者')}</div>
 <div class="topics">${topics.map(t=>btn('topic/'+t,t,ui.topic===t?'chosen':'')).join('')}</div></div>
 <div class="pad" id="photos">${feed(list.slice(0,ui.limit))}${list.length>ui.limit?btn('load','加载更多旅拍','load'):'<footer>已看完本栏旅拍</footer>'}</div>`
}
function listRow(c,to,title,sub,tail=arrow){
 return btn(to,`${c?img(c):''}<span><b>${title}</b><small>${sub}</small></span>${tail}`,'listrow')
}
function collection(key){
 const name={favs:'我的收藏',recent:'浏览历史',plans:'我的行程',likes:'赞过的旅拍'}[key]
 const items=state[key]
 return header(name)+(items.length?`<section class="pad">${key==='recent'?btn('clearRecent','清空浏览历史','more clear'):''}
 ${items.map((entry,i)=>{
 if(key==='plans')return `<div class="plan">${listRow(cities[entry.id],entry.path,esc(entry.name),esc(entry.date+' · '+entry.origin+'出发'))}${icon('remove/'+i,'Trash2','移除行程')}</div>`
 const path=key==='likes'?'post/'+entry:entry
 const [type,id]=path.split('/'),c=cities[id]
 return listRow(c,path,type==='post'?c.title:type==='stay'?c.hotel:c.name,c.name+' · '+({post:'旅拍',stay:'住宿',city:'目的地'})[type])
 }).join('')}</section>`:empty('还没有'+name.replace('我的','')))
}

function matches(scope,query){
 const q=query.trim().toLowerCase().replace(/\s+/g,'')
 const rows=[]
 if(!q)return rows
 const hit=s=>s.toLowerCase().includes(q)
 if(scope!=='travel'){
 for(const name of categories)if(hit(name))rows.push(['service/'+name,name,'旅行服务'])
 }
 for(const c of cities){
 const place=c.name+c.en+c.spots.join('')+c.theme+c.tag
 if(scope==='travel'){
 if(hit(place+c.title+c.author+c.body+food[c.id]))rows.push(['post/'+c.id,c.title,c.author+' · '+c.name,c])
 }else{
 if(hit(place)||hit(c.name+'一日游')||hit(c.name+'旅游攻略')||hit(c.name+'景点')||hit(c.name+'美食'+food[c.id]))rows.push(['city/'+c.id,c.name,c.spots.join(' · '),c])
 if(scope==='home'&&(hit(c.name+c.hotel)||hit(c.name+'酒店')||hit(c.en+'hotel')))rows.push(['stay/'+c.id,c.hotel,c.name+' · ¥'+c.price+' 起',c])
 }
 }
 return rows
}
function results(scope,q){
 if(!q.trim()){
 const popular={home:['三亚','酒店','大理','故宫','亚龙湾','西湖'],dest:['一日游','上海','成都','洱海','京都','巴黎'],travel:['海岛','成都','夜景','洱海','亲子','自然']}[scope]
 const chips=items=>`<div class="chips">${items.map(x=>btn('keyword/'+encodeURIComponent(x),esc(x))).join('')}</div>`
 return (state.history.length?heading('搜索历史',icon('clearHistory','Trash2','清空搜索历史'))+'<div class="chips">'+state.history.map((q,i)=>'<span>'+btn('keyword/'+encodeURIComponent(q),esc(q))+btn('forget/'+i,svg('X',14),'','删除这条搜索历史')+'</span>').join('')+'</div>':'')+heading(scope==='travel'?'热门旅拍标签':'热门搜索')+chips(popular)
 }
 const list=matches(scope,q)
 return list.length?list.map(([path,title,sub,c])=>listRow(c,path,title,sub)).join(''):empty('未找到相关内容，试试其他关键词')
}
function search(scope){
 const q=queries[scope]||''
 return `<form class="searchbar"><label>${svg('Search',18)}<input aria-label="搜索" autocomplete="off" enterkeyhint="search" type="search" maxlength="50" placeholder="${scope==='travel'?'旅拍 / 地点 / 作者':'搜索目的地 / 酒店 / 景点'}" value="${esc(q)}">${icon('voice','Mic','语音输入')}</label>${btn('back','取消')}</form>
 <div id="voice" role="status"></div><div class="pad" id="results">${results(scope,q)}</div>`
}
function remember(){
 const q=$('input[type=search]')?.value.trim()
 if(q&&matches(parts()[1],q).length){state.history=[q,...state.history.filter(x=>x!==q)].slice(0,8);save()}
}
function stopVoice(){const old=rec;rec=null;old?.abort()}
function listen(){
 const Voice=window.SpeechRecognition||window.webkitSpeechRecognition
 const msg=$('#voice')
 if(!Voice){msg.textContent='当前环境不支持语音搜索，请使用键盘听写或输入文字';return}
 if(rec){stopVoice();msg.textContent='';return}
 try{
 const r=rec=new Voice()
 r.lang='zh-CN'
 msg.textContent='正在聆听，再点一次麦克风可停止'
 r.onresult=e=>{if(r===rec){inputQuery(e.results[0][0].transcript.slice(0,50));remember();msg.textContent=''}}
 r.onerror=()=>{if(r===rec)msg.textContent='未能识别，请检查麦克风权限或使用键盘输入'}
 r.onend=()=>{if(r===rec){rec=null;if(msg.textContent.startsWith('正在'))msg.textContent='未听清，请重试'}}
 r.start()
 }catch{rec=null;msg.textContent='语音不可用，请使用键盘输入'}
}
function inputQuery(q){
 const scope=parts()[1]
 queries[scope]=q
 const input=$('input[type=search]')
 if(input.value!==q)input.value=q
 $('#results').innerHTML=results(scope,q)
 window.scrollTo(0,0)
}
function service(name){
 if(name==='酒店')return hotels()
 if(name==='全部服务')return header(name)+`<section class="pad servicesList">${categories.slice(0,-1).map(x=>btn('service/'+x,x)).join('')}</section>`
 const stay=['酒店','特价·爆款','民宿·客栈'].includes(name)
 const rides=['机票','火车票','高铁游','汽车·船票','接送机','专车·租车'].includes(name)
 let list=cities.slice()
 if(['高铁游','火车票','汽车·船票','周边游'].includes(name))list=[0,3,4,5].map(id=>cities[id])
 if(['签证','换钞','WiFi电话卡'].includes(name))list=cities.slice(6)
 if(name==='邮轮游')list=[0,1,8].map(id=>cities[id])
 if(rides||name==='周边游')list=list.filter(c=>c.id!==state.city)
 if(name==='民宿·客栈')list=[2,3,6].map(id=>cities[id])
 if(ui.order)list.sort((a,b)=>a.price-b.price)
 return header(name)+`<div class="pad"><p class="hint">${notes[name]}</p>
 ${heading(rides?'选择目的地':stay?'精选住宿':'推荐城市',stay?btn('sort',ui.order?'恢复推荐排序':'价格从低到高','more'):btn('locate',city().name+'出发'+svg('ChevronDown',15),'more'))}
 ${list.map(c=>listRow(c,stay?'stay/'+c.id:'city/'+c.id+'/'+name,stay?c.hotel:rides?city().name+' 至 '+c.name:c.name,stay?c.name+' · '+c.spots[0]+'附近':name==='美食林'?food[c.id]:c.spots.join(' · '),stay?`<strong class="price">¥${c.price}<small> 起</small></strong>`:arrow)).join('')}
 <footer>仅供行程规划</footer></div>`
}
function detail(type,id,serviceName){
 const c=cities[id], post=type==='post', stay=type==='stay'
 const name=post?c.title:stay?c.hotel:c.name
 const path=type+'/'+id
 const fav=state.favs.includes(path)
 const liked=state.likes.includes(c.id)
 state.recent=[path,...state.recent.filter(x=>x!==path)].slice(0,20)
 save()
 return `<div class="detail"><div class="cover">${img(c)}${icon('back','ChevronLeft','返回') }
 ${icon('fav','Star',fav?'取消收藏':'收藏',fav?'starred':'')}</div>
 <section class="paper"><span class="eyebrow">${svg('MapPin',16)}${c.name} · ${post?c.author:stay?'精选住宿':serviceName||c.theme}</span><h1>${name}</h1>
 ${stay?`<p class="price">¥${c.price}<small> 起 / 晚　参考价</small></p><p>${c.spots[0]}附近 · 双人房 · 含双早</p>`:''}
 ${serviceName?`<p>${notes[serviceName]||''}</p>`:''}
 ${!stay?`<p>${c.body}</p>`:''}
 ${heading(stay?'周边游玩':'一日游路线')}
 <ol>${c.spots.map(x=>'<li>'+x+'</li>').join('')}</ol>
 <p>当地美食　${food[c.id]}</p>
 ${post?btn('city/'+id,'去看'+c.name+'攻略'+arrow,'more'):listRow(c,'post/'+id,c.title,c.author+' · 旅拍')}
 ${!stay&&!post?listRow(c,'stay/'+id,c.hotel,'参考价 ¥'+c.price+' 起 / 晚'):''}
 </section>
 <div class="actions">${btn('fav',svg('Star',20)+(fav?'已收藏':'收藏'),fav?'starred':'')}
 ${post?btn('like/'+id,svg('Heart',20)+(liked?'已赞':'点赞'),liked?'liked':''):''}
 ${btn('plan','加入行程',stay||serviceName==='门票·玩乐'?'':'primary')}${stay||serviceName==='门票·玩乐'?btn('book/'+id+'/'+(stay?'酒店':'门票'),'记录预订','primary'):''}</div></div>`
}
function show(title,html){
 sheet.className=''
 sheet.innerHTML=heading(title,icon('close','X','关闭'))+html
 sheet.showModal()
}
function plan(){
 const [type,id,category]=parts(), c=cities[id]
 const today=new Date()
 const date=new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const name=type==='stay'?c.hotel:c.name+' · '+(category||'一日游')
 show('加入行程',`<form id="planner"><h3>${name}</h3><label>出发城市<select name="origin">${cities.map(x=>`<option ${x.id===state.city?'selected':''}>${x.name}</option>`).join('')}</select></label>
 <label>${type==='stay'?'入住':'出发'}日期<input type="date" name="date" required min="${date}" value="${date}"></label>
 <p class="hint">行程只保存在本机，不会提交订单。</p><button class="primary">保存行程</button></form>`)
 $('#planner').onsubmit=e=>{
 e.preventDefault()
 const {origin,date}=Object.fromEntries(new FormData(e.target))
 sheet.close()
 if(state.plans.some(x=>x.path===current&&x.date===date&&x.origin===origin)){toast('已有相同行程');return}
 state.plans.unshift({id,name,path:current,origin,date})
 save();go('plans')
 }
}

function swipe(node,fn){
 let x,y
 node.addEventListener('touchstart',e=>{
 x=e.touches[0].clientX;y=e.touches[0].clientY
 },{passive:true})
 node.addEventListener('touchend',e=>{
 const dx=e.changedTouches[0].clientX-x
 if(x>22&&Math.abs(dx)>45&&Math.abs(dx)>1.4*Math.abs(e.changedTouches[0].clientY-y))fn(dx<0?1:-1)
 },{passive:true})
}
function render(keep=false){
 const y=keep?scrollY:0
 stopVoice()
 if(sheet.open)sheet.close()

 current=route()
 const [page,key,category]=parts()
 const main=nav.some(([id])=>id===current)
 tabs.hidden=!main
 tabs.innerHTML=main?nav.map(([id,ic,name])=>btn(id,svg(ic,25)+name,id===page?'active':'')).join(''):''
 tabs.querySelector('.active')?.setAttribute('aria-current','page')
 document.body.className=main?'mainpage '+page+'page':'inner'
 let html
 if(page==='home')html=home()
 else if(page==='dest')html=destinations()
 else if(page==='travel')html=travel()
 else if(['vip','points','wallet','coupons'].includes(page))html=benefits(page,key)
 else if(page==='me')html=me()
 else if(page==='trips')html=myTrips()
 else if(page==='marks')html=marks()
 else if(page==='memory'&&cities.some(c=>String(c.id)===key))html=memory(key)
 else if(page==='orders'&&/^[0-4]$/.test(key))html=orders(+key)
 else if(page==='order')html=orderDetail(getOrder(key))
 else if(page==='inbox')html=messages()
 else if(['plans','likes','recent','favs'].includes(page))html=collection(page)
 else if(page==='service'&&categories.includes(key))html=service(key)
 else if(page==='search'&&['home','dest','travel'].includes(key))html=search(key)
 else if(['city','post','stay'].includes(page)&&cities.some(c=>String(c.id)===key)&&(!category||categories.includes(category)))html=detail(page,key,category)
 else html=header('页面未找到')+empty('此页面暂时无法访问')
 clearInterval(rotator)
 app.innerHTML=html
 if(current==='home'){
 slide(ui.slide)
 swipe($('.hero'),delta=>slide(ui.slide+delta))
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)rotator=setInterval(()=>{
 if(!document.hidden&&!sheet.open&&scrollY<520&&!$('.hero').matches(':focus-within,:hover'))slide(ui.slide+1)
 },7200)
 }

 if(page==='service'&&key==='酒店'){
 const form=$('#hotel')
 bindDates(form,true,(date,end,rooms,guests)=>{
 const place=form.elements.city.selectedIndex
 view.hotel={place,date,end,rooms,guests};go('stay/'+place)
 })
 }
 if(current==='travel'){
 const active=$('.topics .chosen')
 active.parentNode.scrollLeft=active.offsetLeft-90
 swipe($('#photos'),delta=>{
 const next=topics[topics.indexOf(ui.topic)+delta]
 if(next)act('topic/'+next)
 })
 }
 window.scrollTo(0,keep?y:offsets[current]||0)

}
function toggle(list,value){
 const i=list.indexOf(value)
 if(i<0)list.unshift(value)
 else list.splice(i,1)
 save();render(true)
}
function act(action){
 if(recordAction(action))return
 if(action==='trips'&&parts()[0]!=='trips'){view.past=false;offsets.trips=0}
 const [cmd,value]=action.split('/')
 switch(cmd){
 case 'back':back();break
 case 'slide':slide(+value);break
 case 'close':sheet.close();break

 case 'locate':show('选择出发城市','<div class="chips">'+cities.map(c=>btn('from/'+c.id,c.name,c.id===state.city?'selected':'')).join('')+'</div>');break
 case 'from':state.city=+value;save();render(true);break
 case 'region':ui.region=value;offsets.dest=0;render();break
 case 'topic':ui.topic=value;ui.limit=6;offsets.travel=0;render();break
 case 'load':ui.limit+=6;render(true);break
 case 'like':toggle(state.likes,+value);break
 case 'fav':toggle(state.favs,parts().slice(0,2).join('/'));break
 case 'sort':ui.order=!ui.order;render(true);break
 case 'plan':plan();break
 case 'remove':show('移除这条行程？',btn('confirmRemove/'+value,'确认移除','primary'));break
 case 'confirmRemove':state.plans.splice(+value,1);save();render(true);break
 case 'clearRecent':show('清空浏览历史？',btn('confirmClear','确认清空','primary'));break
 case 'confirmClear':state.recent=[];save();render();break
 case 'clearHistory':state.history=[];save();inputQuery('');break
 case 'search':queries[value]='';offsets[action]=0;go(action);$('input[type=search]').focus();break
 case 'speak':queries[value]='';go('search/'+value);listen();break
 case 'voice':listen();break
 case 'keyword':inputQuery(decodeURIComponent(value));remember();break
 case 'install':show('添加到主屏幕',navigator.standalone||matchMedia('(display-mode: standalone)').matches?'<p>已经在独立窗口中运行。</p>':'<p>在 iPhone 的 Safari 浏览器中打开此页，轻点分享按钮，选择“添加到主屏幕”，然后轻点“添加”。</p><p>首次从主屏幕打开时请保持联网，等待离线资源准备完成。</p>');break
 case 'about':show('关于应用','<p>2.2 · 独立行程管理工具，参考 flutter_ctrip 独立开发，与携程官方无关联。配图由 AI 生成，价格仅供参考，不提供订票或支付服务。</p><p>行程与收藏保存在本机。清除网站数据将删除记录。语音识别由浏览器提供，可能需要联网。</p><p>'+cacheStatus+'</p>');break
 default:
 if(parts()[0]==='search'&&cmd!=='dest')remember()
 if(cmd==='service')ui.order=value==='特价·爆款'
 go(action)
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(b)act(b.dataset.do)
 if(e.target===sheet&&(e.clientY<sheet.getBoundingClientRect().top||e.clientX<sheet.getBoundingClientRect().left))sheet.close()
})
document.addEventListener('input',e=>{
 if(e.target.id==='findOrder'){
 view.q=e.target.value;$('#olist').innerHTML=orderResults(+parts()[1]);window.scrollTo(0,0)
 }else if(e.target.type==='search'&&!e.isComposing)inputQuery(e.target.value)
})
document.addEventListener('compositionend',e=>{if(e.target.type==='search'&&e.target.id!=='findOrder')inputQuery(e.target.value)})
document.addEventListener('submit',e=>{
 if(e.target.matches('.searchbar')){e.preventDefault();remember();e.target.querySelector('input').blur()}
})
let lastDay=isoDay()
let cacheStatus='当前环境不支持离线缓存'
render()
if('serviceWorker' in navigator && window.isSecureContext && location.protocol!=='file:'){
 cacheStatus='正在准备离线资源'
 navigator.serviceWorker.register('./sw.js').then(reg=>{
 document.addEventListener('visibilitychange',()=>{
 if(!document.hidden){reg.update().catch(()=>{});if(!sheet.open&&isoDay()!==lastDay){lastDay=isoDay();render(true)}}
 })
 const worker=reg.installing
 worker?.addEventListener('statechange',()=>{
 if(worker.state==='redundant'&&!reg.active)cacheStatus='离线资源未准备好，请联网重试'
 })
 return navigator.serviceWorker.ready
 }).then(()=>{cacheStatus='离线资源已就绪'}).catch(()=>{cacheStatus='离线缓存不可用，请检查网络或浏览器设置'})
}

