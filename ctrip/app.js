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
const view={q:'',filters:freshFilters(),past:false,destination:-1,transfer:0,year:'全部',world:false,hotel:null}
const options=(list,val)=>list.map(v=>`<option ${v==val?'selected':''}>${esc(v)}</option>`).join('')
const dateInput=(name,val,min='',max='')=>`<input type="date" name="${name}" value="${val}" min="${min}" max="${max}" required>`
// 本地航线目录。起降时刻使用机场当地时间，飞行时长按分钟保存。
const airports={0:'上海虹桥 T2',1:'三亚凤凰 T1',3:'北京首都 T3',4:'成都双流 T2',5:'杭州萧山 T4',9:'深圳宝安 T3',10:'香港国际 T1',11:'东京羽田 T3',12:'广州白云 T2',13:'昆明长水',14:'长沙黄花 T2'}
const flights=[
 ['MU5102',3,0,'09:00',135],['CA1518',0,3,'08:30',140],['ZH9102',3,9,'11:20',210],
 ['CX369',0,10,'10:15',170,'上海浦东 T2'],['JL26',10,11,'14:30',245],['NH919',11,0,'18:15',205,'','上海浦东 T2'],
 ['MU5317',0,12,'08:10',155],['CZ3803',12,5,'11:40',125],['MF8345',5,13,'09:45',180],
 ['MU5819',13,14,'12:20',115],['CZ3968',14,9,'09:15',100],['CA4302',3,4,'10:20',185],
 ['CA602',0,4,'10:40',190],['HO1123',0,5,'09:40',65],['MU5752',0,13,'09:35',205],
 ['CZ3102',3,12,'08:00',205],['HU7295',0,1,'08:50',190],['MU5371',0,14,'10:55',125],
 ['JL82',0,11,'13:05',170,'上海浦东 T1'],['ZH9512',0,9,'08:45',160],['CX986',10,4,'11:40',175],
 ['CA1702',3,5,'09:10',135],['CZ3523',12,0,'10:00',140],['MU5186',9,3,'10:30',185],
 ['NH968',0,11,'23:40',165,'上海浦东 T2'],['CX390',3,10,'10:30',215],['3U8915',4,1,'10:00',160],
 ['CZ3407',12,13,'13:10',145],['MU5320',9,0,'10:30',150],['MF8051',5,14,'10:05',105],
 ['CZ3475',13,12,'10:45',125],['CA1731',5,9,'12:35',145],['CA4537',4,0,'11:15',160],
 ['MU5108',3,0,'15:00',135],['CA1752',4,5,'10:45',160],['CZ3524',0,12,'15:05',145],
 ['CA1953',3,13,'08:35',210],['MF8023',5,4,'09:10',180],['CZ3127',3,14,'08:05',155],
 ['CA181',3,11,'10:00',205],['MU5113',0,3,'15:35',140],['HX237',0,10,'15:30',175,'上海浦东 T2'],
 ['CZ6754',12,1,'11:00',95],['CZ3965',9,14,'09:30',95],['MU5662',13,5,'09:25',170],
 ['CZ3554',5,12,'10:15',140],['CA4338',9,4,'12:05',160],['ZH9415',13,9,'11:05',145]
].map(([number,origin,place,depart,minutes,from,to])=>({number,origin,place,depart,minutes,from:from||airports[origin],to:to||airports[place]}))
const hotelAlternates={0:'静安里花园酒店',1:'海棠湾白沙度假酒店',3:'东四胡同小院',4:'锦江春熙酒店',5:'钱江新城江景酒店',9:'南山湾畔酒店',10:'湾仔城景酒店',11:'浅草隅田川酒店',12:'越秀庭院酒店',13:'翠湖花园酒店',14:'五一广场云端酒店'}
const zones=id=>id===11?9:8
function flightAt(number,date){
 const f=flights.find(f=>f.number===number)
 const [h,m]=f.depart.split(':').map(Number)
 const value=h*60+m+f.minutes+60*(zones(f.place)-zones(f.origin))
 const end=shift(date,Math.floor(value/1440))
 const arrive=[Math.floor(value/60)%24,value%60].map(x=>String(x).padStart(2,'0')).join(':')
 return {...f,date,end,arrive,type:'机票',code:number+' · 经济舱'}
}
function scheduled(day){
 // 编号独立于排序、日期和筛选，以保留本机点评与退订。
 const routes=[
 [201,1,0,1],[202,6,1,2],[203,8,2,2],[204,14,3,2],[205,16,4,4],[206,20,5,2],[207,31,24,3],
 [301,-6,22,2],[302,-13,7,2],[303,-31,19,3],[304,-40,15,2],[305,-50,18,4],[306,-61,14,3],
 [307,-83,17,2],[308,-96,1,2],[309,-108,3,3],[310,-120,16,4],[311,-134,28,2],[312,-145,21,2],
 [313,-158,10,2],[314,-172,6,3],[315,-185,4,5],[316,-199,8,3],[317,-214,11,3],[318,-230,29,2],
 [319,-245,23,2],[320,-260,25,2],[321,-278,26,4],[322,-293,32,3],[323,-308,34,1],[324,-325,31,2],
 [325,-341,30,3],[326,-357,39,4],[327,-375,27,3],[328,-410,37,2],[329,-430,38,2],[330,-449,40,3],
 [331,-477,41,2],[332,-512,42,4],[333,-545,33,2],[334,-572,44,2],[335,-605,47,3],[336,-620,45,2],
 [337,-645,24,4],[338,-673,36,2],[339,-701,46,2],[340,-733,43,2]
 ]
 const counts={}
 return routes.flatMap(([id,offset,index,len])=>{
 const f=flightAt(flights[index].number,shift(day,offset))
 const place=f.place, c=cities[place],alt=(counts[place]||0)%2
 counts[place]=(counts[place]||0)+1
 const pair={place,example:true,journey:String(id),flag:''}
 const booked=shift(day,Math.min(-1,offset-8-id%14))
 return [{...pair,...f,id:'F'+id,booked,amount:Math.round(f.minutes*3.6)+id%7*60},
 {...pair,id:'H'+id,type:'酒店',date:f.end,end:shift(f.end,len),booked:shift(booked,-2),
 hotel:alt?hotelAlternates[place]:c.hotel,area:alt?c.name+'市区':c.spots[0]+'附近',
 rooms:1,guests:2,amount:(c.price+alt*50)*len}]
 })
}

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
 id,type,place,date:shift(day,start),end:shift(day,start+len),booked:shift(day,booked),amount,flag,from,to,depart,arrive,code,example:true,journey:({F105:'105',H106:'105',T101:'101',H102:'101'})[id]})).concat(scheduled(day))
}
if(!state.demoDay){state.demoDay=isoDay();save()}
// 归档版本按固定日期计算，首次启动时间不会将旧订单推到未来。
const cutoff=isoDay()<'2026-12-15'?isoDay():'2026-12-15'
const preset=examples(shift(cutoff,-40))
function records(){
 const savedRows=state.bookings.filter(o=>!featuredIds.has(o.id))
 return [...featured,...savedRows,...(state.samples?preset:[])].map(o=>({...o,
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
const reviewable=o=>!o.local&&status(o)==='已完成'&&!o.score
const displayStatus=o=>o.featured?'已记录':o.local?(status(o)==='已完成'?'历史记录':'已记录'):status(o)==='未出行'?(o.from?'已出票':'预订成功'):status(o)
function info(o){
 const c=cities[o.place],len=nights(o.date,o.end)
 if(o.from)return [o.from+' → '+o.to,o.date+'　'+o.depart+' – '+nextDay(o)+o.arrive,o.code+(o.via?' · 经'+o.via:'')+(o.minutes?' · '+duration(o)+' · 当地时间':'')]
 if(o.type==='酒店')return [o.hotel||c.hotel,c.name+' · '+(o.area||c.spots[0]+'附近'),o.date+' 至 '+o.end+' · '+len+'晚'+(o.rooms||1)+'间'+(o.local?'':' · 双人房')]
 return [c.name+' · '+c.spots[0]+'游览票',o.date+' 有效 · 1份','成人票 · 上午场']
}
function eligible(o,tab,f=view.filters,q=view.q){
 const s=status(o)
 if(![true,s==='待付款',activeOrder(o),o.flag==='refund',reviewable(o)][tab])return false
 if(f.valid&&['待付款','已取消'].includes(s)||f.type&&o.type!==f.type)return false
 if(f.start&&o.booked<f.start||f.end&&o.booked>f.end)return false
 if(f.period==='一年内'&&o.booked<shift(isoDay(),-365))return false
 if(f.period&&f.period!=='一年内'&&!o.booked.startsWith(f.period))return false
 return [o.type,o.id,countries[o.place],cities[o.place].name,cities[o.place].en,...info(o)].join(' ').toLowerCase().includes(q.trim().toLowerCase())
}
function badge(type){
 const [ic,tone]=product[type]
 return `<i class="typeicon" style="background:${tone}">${svg(ic,14)}</i>`
}
function orderActions(o){
 if(o.local)return btn('localTrips','我的预订','accent')
 const s=status(o),id=o.id
 if(s==='待付款')return btn('change/'+id+'/cancel','取消订单')+btn('change/'+id+'/confirm','标记已付','accent')
 if(activeOrder(o))return btn('change/'+id+'/refund','记录退订')+btn('trips','查看行程','accent')
 return (s==='已完成'?btn('rate/'+id,o.score?'我的点评':'点评'):'')+btn('again/'+id,o.from?'查看路线':'再次预订')
}
function orderCard(o){
 const [title,line,sub]=info(o)
 return `<article class="oc ${status(o)==='已取消'?'void':''}">
 ${btn('order/'+o.id,`<div class="flex">${badge(o.type)}<b>${o.type}</b><span class="push">${displayStatus(o)}</span></div>
 <div class="ocbody"><b>${title}</b><p>${line}</p><p>${sub}</p>${o.featured?'<small>行程记录</small>':o.local?'<small>本机记录</small>':'<strong>¥'+o.amount+'</strong>'}${o.flag==='refund'?'<small>已退款 ¥'+o.amount+'</small>':''}</div>`,'ocopen')}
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
 if(o?.local)return localDetail(o)
 if(!o)return header('订单详情')+empty('未找到这笔订单')
 const [title,sub,line]=info(o)
 return `<section class="receipt">${header('订单号 '+o.id)}<h1>${displayStatus(o)}</h1>
 <div class="hint">仅供行程规划，不可作为出行凭证</div>
 <article>${badge(o.type)} ${o.type}<h2>${title}</h2><p>${sub}</p><p>${line}</p>
 ${o.type==='酒店'?'<p>入住 '+o.date+' 15:00 起<br>离店 '+o.end+' 12:00 前</p>':''}
 ${o.minutes?'<p>抵达 '+o.end+' '+o.arrive+' · UTC+'+zones(o.place)+'</p>':''}
 ${o.rooms?'<p>'+o.guests+' 位成人 · 含双早</p>':''}
 ${btn('city/'+o.place,cities[o.place].name+'旅行攻略'+arrow,'more')}</article>
 <article>${heading('费用明细')}<p>预订时间 <b>${o.booked}</b></p><p>订单金额 <b>¥${o.amount}</b></p>${o.flag==='refund'?'<p>退款金额<b>¥'+o.amount+'</b></p>':''}
 <p>来源 <b>${o.example?'预置行程':'手动添加'}</b></p></article>
 ${o.from||o.type==='酒店'?btn('tripDetail/'+o.id,'行程详情'+arrow,'refer'):''}
 ${o.journey?records().filter(r=>r.journey===o.journey&&r.id!==o.id).map(r=>btn('order/'+r.id,'同行程 · '+info(r)[0]+' · '+displayStatus(r)+arrow,'refer')).join(''):''}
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


// 航线和酒店目录，供内置行程和本机补录使用。
const resort='吉林省抚松县长白山国际度假区南区冠冕街236号'
const resortPage='https://hotels.ctrip.com/hotels/533948.html'
const connections=[
 {number:'9C7075',origin:0,place:15,depart:'09:50',arrive:'12:04',minutes:134,from:'上海浦东 T2',to:'长白山',code:'春秋航空 9C7075',note:'计划 09:30 – 12:10 · 实际 09:50 – 12:04'},
 {number:'ZH9637',origin:9,place:16,depart:'06:50',arrive:'11:05',minutes:255,from:'深圳宝安 T3',to:'长春龙嘉 T2',code:'深圳航空 ZH9637',note:'经济舱 · 波音 737 · 有餐食'},
 {number:'HO2098',origin:15,place:9,depart:'15:20',arrive:'23:20',minutes:480,from:'长白山',to:'深圳宝安 T3',code:'HO2098 + HU7728',via:'上海浦东 T2',
 note:'上海浦东 T2 中转 2小时20分 · 需重新托运及办理值机',
 legs:[['吉祥航空 HO2098','15:20','长白山','18:10','上海浦东 T2'],['海南航空 HU7728','20:30','上海浦东 T2','23:20','深圳宝安 T3']]}
]
function legList(o){
 if(!o.legs)return ''
 return o.legs.map(([code,start,from,end,to],i)=>`${i?'<p class="layover">'+o.note+'</p>':''}<div class="hop"><b>${code}</b><br>${start} ${from} → ${end} ${to}</div>`).join('')
}
function localBooking(key,date,len=3){
 const flight=connections.find(f=>f.number===key)
 const hotel=key==='stay'
 if(!hotel&&!flight)return
 const common={id:'L'+date.replaceAll('-','')+key,date,booked:isoDay(),local:true,flag:'',journey:'local'+date+(hotel?15:flight.place)}
 return hotel?{...common,type:'酒店',place:15,hotel:cities[15].hotel,area:resort,end:shift(date,len),note:'晚间抵达 · 15:00 后入住 · 12:00 前离店'}:
 {...common,...flight,end:date,type:'机票'}
}
// 沿用旧版补录的标识，使已有的本机记录不重复显示。
const featured=[
 ['9C7075','2026-12-15'],['stay','2026-12-15'],['HO2098','2026-12-16'],['ZH9637','2026-12-17']
].map(([key,date])=>({...localBooking(key,date,3),featured:true,booked:date}))
const featuredIds=new Set(featured.map(o=>o.id))
const myReservations=()=>records().filter(o=>o.local)
if(!state.archive24){
 // 只迁移升级前已存在的其他安排，后续手动规划仍可选择未来日期。
 const old=[...state.plans,...state.bookings.filter(o=>!featuredIds.has(o.id))]
 const finalDay=old.reduce((d,o)=>(o.end||o.date)>d?(o.end||o.date):d,'')
 if(finalDay>=cutoff){
 const delta=nights(finalDay,cutoff)-1
 for(const o of old)if((o.end||o.date)>=cutoff){
 for(const k of ['booked','date','end'])if(o[k])o[k]=shift(o[k],delta)
 // 原付款标记保留，过期状态由 status 按新日期计算。
 }
 }
 state.archive24=true
 save()
}
function conflicts(o){
 if(!o.local||o.type!=='酒店')return ''
 const trip=records().find(f=>f.origin===o.place&&f.date>o.date&&f.date<o.end&&status(f)!=='已取消')
 return trip?'<p class="layover">'+shortDay(trip.date)+' 有离开'+cities[o.place].name+'的航班，住宿保留至'+shortDay(o.end)+'</p>':''
}
function bookingPicker(day=isoDay(),len=3){
 const week=shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7))
 const change='bookingPicker/'
 const entries=[...connections.map(f=>f.number),'stay'].map(key=>localBooking(key,day,len))
 show('补录预订',`<div class="flex">${btn(change+shift(week,-7)+'/'+len,'上周','more')}<b>${day}</b>${btn(change+shift(week,7)+'/'+len,'下周','push more')}</div>
 <div class="week">${Array.from({length:7},(_,i)=>shift(week,i)).map(d=>btn(change+d+'/'+len,weekday(d)+'<br>'+shortDay(d).replace('月','/').replace('日',''),d===day?'active':'')).join('')}</div>
 <p>选择出发或入住日期，点选下方记录。仅在本机保存。</p>
 ${entries.map((o,i)=>`${i===3?'<label>住宿晚数<select id="stayLength">'+options([1,2,3,4,5,6,7],len)+'</select></label>':''}${btn('saveLocal/'+(o.number||'stay')+'/'+day+'/'+len, badge(o.type)+'<span>'+(o.code||o.hotel)+'<br><small>'+(o.from?o.from+' → '+o.to+'<br>'+o.depart+' – '+o.arrive:shortDay(day)+' 至 '+shortDay(o.end))+'</small></span><b class="push">'+(getOrder(o.id)?'已添加':'添加')+'</b>','refer importrow')}`).join('')}
 ${btn('localTrips','查看我的预订','primary')}`)
 $('#stayLength').onchange=e=>bookingPicker(day,+e.target.value)
}
function myBookings(){
 const list=journeys(records().filter(o=>o.local)).reverse()
 return header('我的预订')+`<div class="pad">${list.map(g=>`<div class="stop"><h3>${g.date} <small>${weekday(g.date)} · ${cities[g.place].name}</small></h3>${g.items.map(tripCard).join('')}</div>`).join('')||'<p>暂无补录记录</p>'}${btn('bookingPicker','补录预订','primary')}</div>`
}
function localDetail(o){
 return `<section class="receipt">${header('预订记录')}<h1>${info(o)[0]}</h1><div class="hint">仅供行程规划，不可作为出行凭证</div>
 <article>${badge(o.type)} ${o.date} ${weekday(o.date)}<h2>${o.code||o.hotel}</h2>
 ${o.from?legList(o)||'<p>'+o.depart+' '+o.from+' → '+o.arrive+' '+o.to+'</p>':'<p>'+resort+'</p><p>'+o.date+' 入住 · '+o.end+' 离店 · '+nights(o.date,o.end)+'晚</p>'}
 ${o.legs?'':'<p>'+o.note+'</p>'}${conflicts(o)}
 ${o.type==='酒店'?'<a href="'+resortPage+'" target="_blank" rel="noopener noreferrer">携程酒店资料 ›</a>':''}</article>
 ${btn('tripDetail/'+o.id,'行程详情'+arrow,'refer')}${btn('localTrips','我的预订'+arrow,'refer')}${btn('city/'+o.place,'目的地攻略'+arrow,'refer')}
 ${o.featured?'':btn('dropLocal/'+o.id,'移除本机记录','more')}</section>`
}

function journeys(rows){
 const map=new Map()
 for(const o of rows){
 const key=o.journey||o.place+'-'+o.date
 if(!map.has(key))map.set(key,{place:o.place,date:o.date,end:o.end||o.date,items:[]})
 const g=map.get(key)
 if(o.date<g.date)g.date=o.date
 if(o.end>g.end)g.end=o.end
 g.items.push(o)
 }
 const groups=[...map.values()]
 for(const g of groups)g.items.sort((a,b)=>a.date.localeCompare(b.date)||(a.depart||'15:00').localeCompare(b.depart||'15:00'))
 return groups.sort((a,b)=>b.date.localeCompare(a.date))
}
const cityLabel=id=>id===11?'日本·东京':cities[id].name
const duration=o=>o.minutes?Math.floor(o.minutes/60)+'h '+String(o.minutes%60).padStart(2,'0')+'m':'直达'
const nextDay=o=>o.end>o.date?'次日 ':''
function tripRows(){
 const plans=state.plans.map((p,i)=>({...p,end:p.end||p.date,index:i,manual:true,place:+p.id}))
 return journeys([...records().filter(o=>activeOrder(o)||status(o)==='已完成'),...plans]).filter(g=>(!g.items.some(o=>o.featured)&&g.end<isoDay())===view.past)
}
const airlines={MU:'东方航空',CA:'中国国航',ZH:'深圳航空',CX:'国泰航空',JL:'日本航空',NH:'全日空',CZ:'南方航空',MF:'厦门航空',HU:'海南航空',HX:'香港航空','3U':'四川航空'}
function travelDetail(o){
 if(!o)return header('行程')+empty('没有找到行程')
 const c=cities[o.place],air=o.type==='机票',hotel=o.type==='酒店'
 const [title,sub,line]=info(o)
 const map=q=>`<a href="https://maps.apple.com/?q=${encodeURIComponent(q)}" rel="noopener noreferrer" target="_blank">${svg('Navigation',18)} 地图</a>`
 const where=hotel?(o.area||c.spots[0]+'附近'):o.from||c.spots[0]
 const ends=(a,b,center)=>`<div class="endpoints"><div>${a}<strong>${o.depart}</strong><small>${shortDay(o.date)} ${weekday(o.date)}</small></div>
 <div>${svg(air?'Plane':'TrainFront',28)}<small>${center}</small></div><div>${b}<strong>${o.arrive}</strong><small>${shortDay(o.end)} ${weekday(o.end)}</small></div></div>`
 const legs=o.legs||[[((airlines[o.number?.slice(0,2)]||'')+' '+o.code).trim(),o.depart,o.from,o.arrive,o.to]]
 const segment=([code,start,from,end,to],i)=>`${i?'<p class="layover">'+o.note+'</p>':''}<div class="segment"><b>${start}</b><strong>${from}</strong><small>${o.via?'2h 50m':o.type==='火车票'?'58 分钟':duration(o)}</small><small>${code}${o.legs?(i?' · 无餐食 · 中机型':' · 有小食 · 中机型'):''}</small><b>${end}</b><strong>${to}</strong></div>`
 const routeDetails=o.from?`${ends(o.from,o.to,o.via?'上海中转':o.number||o.code.split(' · ')[0])}
 <p class="who">${svg('CircleUserRound',19)} 旅行者 <b>${o.code}</b></p>
 <div class="gates"><div>${air?'值机柜台':'检票口 / 候车地点'}<b>以现场公告为准</b></div><div>${air?'登机口':'车厢 / 座位'}<b>未录入</b></div></div>
 <details open><summary>${air?'航段信息':'经停站点'} · ${air?duration(o):'58 分钟'}</summary>${legs.map(segment).join('')}
 ${o.note&&!o.legs?'<p class="ticketline">'+o.note+'</p>':''}
 ${air?'<small>起降均为当地时间'+(o.origin===11||o.place===11?' · 东京 UTC+9，国内 UTC+8':'')+'</small>':''}</details>
 <details><summary>${air?'行李与值机':'乘车提示'}</summary><p>${o.legs?o.note:air?'行李额度与值机截止时间请查看承运航司的出票信息。':'请核对发车日期和车站，检票信息以车站当日公告为准。'}</p></details>`:`
 <div class="stayhero">${img(c)}<div><h2>${title}</h2><small>${where}</small></div></div>
 ${hotel?`<div class="endpoints"><div>入住<strong>${shortDay(o.date)}</strong><small>${weekday(o.date)} · 15:00 后</small></div><div>${nights(o.date,o.end)} 晚</div><div>离店<strong>${shortDay(o.end)}</strong><small>${weekday(o.end)} · 12:00 前</small></div></div>
 <p class="who">${svg('BedDouble',19)} ${o.local?'晚间抵达 · 房型未录入':(o.rooms||1)+' 间 · 双人房 · '+(o.guests||2)+' 位成人'}</p>${conflicts(o)}
 <details open><summary>入住须知</summary>${o.place===15?`<p>酒店提供固定时段免费接机，具体班次请向酒店确认。</p><a href="${resortPage}" target="_blank" rel="noopener noreferrer">携程酒店资料 ›</a>`:'<p>携带入住人有效证件，早餐与房型以酒店确认为准。</p>'}</details>`:`<p>${sub}</p><p>${line}</p>`}`
 const related=records().filter(r=>r.id!==o.id&&((o.journey&&r.journey===o.journey)||(o.local&&r.local&&Math.abs(nights(o.date,r.date))<=3)))
 return `<div class="journeyDetail">${header('行程')}<div class="tripnotice">${displayStatus(o)} · ${o.featured?'行程记录':o.local?'本机记录':'仅供行程规划'}，不可作为出行凭证</div>
 <article>${routeDetails}</article>
 <div class="station"><div class="flex"><b>${where}</b>${map(hotel&&o.place!==15?c.name+c.spots[0]:where)}</div>
 ${btn('service/'+(o.type==='火车票'?'专车·租车':'接送机'),svg('CarFront',17)+(o.type==='火车票'?'车站接送':'接送机服务'),'more')}
 ${o.from?map(o.to).replace(' 地图',' 到达地') :''}</div>
 <article>${heading('预订信息',btn('order/'+o.id,'订单详情'+arrow,'more'))}<p>${o.featured?'出行':o.local?'录入':'预订'}日期　${o.booked}</p>
 ${related.map(r=>listRow(null,'tripDetail/'+r.id,info(r)[0],r.date+' · '+r.type+' · '+displayStatus(r))).join('')}</article>
 <article>${heading('发现')}${listRow(c,'city/'+c.id,c.name+'旅行攻略',c.spots.join(' · '))}${listRow(c,'post/'+c.id,c.title,c.author+' · 旅拍')}</article></div>`
}

function tripCard(o){
 const c=cities[o.place]
 if(o.manual&&!o.from)return `<article><div class="flex">${svg('NotebookPen',17)}手动计划 · ${esc(o.origin)}出发${icon('remove/'+o.index,'Trash2','移除行程','push')}</div>${listRow(c,o.path,esc(o.name),esc(o.date))}</article>`
 const hotel=o.type==='酒店',[title,sub,line]=info(o)
 return `<article><div class="flex">${badge(o.type)}<b>${o.code||o.type}</b><small class="push">${o.manual?'手动添加':displayStatus(o)}</small></div>
 ${o.from?`<div class="rail"><div><b>${o.depart}</b>${o.from}</div><span>${duration(o)}<i></i>${o.via?'中转':o.minutes?'直飞':'直达'}</span><div><b>${nextDay(o)?'<sup>+1</sup>':''}${o.arrive}</b>${o.to}</div></div>`:
 `<div class="flex lodging">${img(c)}<div><b>${title}</b><p>${hotel?shortDay(o.date)+' 入住　'+shortDay(o.end)+' 离店 · '+nights(o.date,o.end)+'晚':line}</p></div></div>`}
 ${o.local?legList(o)||'<p class="ticketline">'+o.note+'</p>':''}${conflicts(o)}
 ${o.local?'':`<p class="ticketline">${o.from?(o.minutes?'当地时间 · '+(o.place===11?'东京快 1 小时':o.origin===11?'目的地慢 1 小时':shortDay(o.end)+'抵达'):'直达 · '+shortDay(o.date)):hotel?sub+' · '+(o.rooms||1)+'间':sub}</p>`}
 <div class="triplinks">${o.manual?btn('remove/'+o.index,'移除计划'):btn('tripDetail/'+o.id,'查看详情') }${btn(view.past&&!o.manual?'allMemory/'+o.place:'city/'+o.place,view.past&&!o.manual?'旅行记录':'目的地攻略')}</div></article>`
}
function myTrips(){
 const all=tripRows()
 if(!view.past)all.reverse()
 const ids=[...new Set(all.map(g=>g.place))]
 if(!ids.includes(view.destination))view.destination=-1
 const list=all.filter(g=>view.destination===-1||g.place===view.destination),first=list[0]
 const card=g=>`<div class="stop"><h3>${g.date.slice(0,4)!==isoDay().slice(0,4)?g.date.slice(0,4)+'年':''}${shortDay(g.date)} <small>${weekday(g.date)} · </small>${btn('city/'+g.place,'前往'+cityLabel(g.place)+arrow)}</h3>${g.items.map(tripCard).join('')}</div>`
 const service=['送机','接机','包车游']
 const leg=first?.items.find(o=>o.from)
 const station=leg?(view.transfer===0?leg.from:leg.to):first?cityLabel(first.place):city().name
 return `<div class="tripcover"><nav>${btn('plans',svg('Route',19)+'我的线路') }${btn('marks',svg('MapPinned',19)+'旅行足迹') }${btn('tripMenu',svg('MoreHorizontal',19)+'更多')}</nav>
 <div class="flex"><h1>我的行程</h1><span class="push">${first?shortDay(first.date)+' · '+cityLabel(first.place):''}</span></div>
 <div class="tripfocus"><div class="flex">${service.map((t,i)=>btn('transfer/'+i,t,i===view.transfer?'accent':'')).join('')}${btn('openOrders/0','全部订单'+arrow,'push')}</div>
 <div class="flex pickup">${svg('CarFront',20)}${view.transfer===2?'包车游 · '+(first?cityLabel(first.place):city().name):station+' · '+service[view.transfer]}${btn('service/'+(view.transfer===2?'专车·租车':'接送机'),'查看服务','push')}</div></div></div>
 <section class="timeline">${myReservations().length?btn('localTrips',svg('TicketsPlane')+' 我的预订 · '+myReservations().length+' 条'+arrow,'refer quickbooking'):''}<div class="flex switchtrip">${btn('when/next','近期行程',!view.past?'accent':'') }${btn('when/past','历史行程',view.past?'accent':'')}<small class="push">${list.length} 次行程</small></div>
 <div class="citystrip">${[-1,...ids].map(id=>btn('tripCity/'+id,id===-1?'全部':cityLabel(id),view.destination===id?'active':'')).join('')}</div>
 ${list.map(card).join('')||btn('dest','本栏暂无行程，去探索目的地'+arrow,'more')}</section>${icon('addTrip','Plus','添加行程','addtrip')}`
}
function flightPicker(mode){
 const route=mode==='route',day=$('#flightDay')?.value||isoDay()
 const names=Object.keys(airports).map(id=>cities[id].name)
 show('添加航班',`<div class="chips">${btn('flight/code','按航班号',!route?'selected':'')}${btn('flight/route','按起降地',route?'selected':'')}</div>
 <form id="flightForm">${route?`<label>出发地<select name="start">${options(names,'上海')}</select></label><label>目的地<select name="finish">${options(names,'北京')}</select></label>`:'<label>航班号<input name="number" placeholder="如 MU5102" autocapitalize="characters" maxlength="10" required></label>'}
 <label>出发日期<input id="flightDay" name="date" type="date" value="${day}" required></label>
 <p>仅查询本机航线，保存在手动计划中。</p><button class="primary">查询航班</button></form><div id="flightList"></div>`)
 $('#flightForm').onsubmit=e=>{
 e.preventDefault()
 const f=e.target.elements
 const result=flights.filter(x=>route?cities[x.origin].name===f.start.value&&cities[x.place].name===f.finish.value:x.number===f.number.value.replace(/\s/g,'').toUpperCase())
 $('#flightList').innerHTML=result.map(x=>{const o=flightAt(x.number,f.date.value)
 return btn('addFlight/'+x.number+'/'+o.date,o.number+'　'+o.depart+' – '+nextDay(o)+o.arrive+'<br>'+o.from+' → '+o.to+'<b class="push">添加</b>','refer')}).join('')||'<p>未收录该航班。可尝试上海至北京，或 MU5102。</p>'
 }
 $('#flightForm').oninput=()=>{$('#flightList').innerHTML=''}
}
function addFlight(number,date){
 const o=flightAt(number,date)
 const duplicate=state.plans.some(p=>p.number===number&&p.date===date)||records().some(p=>p.number===number&&p.date===date&&status(p)!=='已取消')
 if(!duplicate){
 state.plans.unshift({...o,id:o.place,path:'city/'+o.place,name:number+' · '+o.from+' → '+o.to,origin:cities[o.origin].name})
 save()
 }
 view.past=o.end<isoDay();view.destination=o.place;offsets.trips=0
 if(current==='trips')render();else go('trips')
 toast(duplicate?'行程中已有该航班':'已添加到手动计划')
}
// 足迹按到访城市去重，详情保留每一次到访。手动计划不推断为已出行。
const countries=cities.map((c,id)=>({6:'日本',7:'法国',8:'泰国',11:'日本'})[id]||'中国')
const domestic=id=>countries[id]==='中国'
function visits(){
 return [...records().filter(o=>!o.featured&&status(o)==='已完成'),...state.marks.map((o,index)=>({...o,index,manual:true}))].sort((a,b)=>b.date.localeCompare(a.date))
}
function shownVisits(){
 return visits().filter(o=>(view.world||domestic(o.place))&&(view.year==='全部'||o.date.startsWith(view.year)))
}
function marks(){
 const all=visits(),years=['全部',...new Set(all.map(o=>o.date.slice(0,4)))]
 if(!years.includes(view.year))view.year='全部'
 const list=shownVisits(),ids=[...new Set(list.map(o=>o.place))]
 const count=new Set(ids.map(id=>countries[id])).size
 const points=view.world?[[267,73],[199,201],[112,125],[215,26],[135,72],[258,113],[302,34],[39,55],[85,199],[257,157],[302,180],[332,81],[201,156],[150,171],[202,100],[276,27],[156,23]]:[[303,100],[193,199],[51,140],[232,31],[100,69],[278,142],null,null,null,[249,178],[304,193],null,[190,153],[104,178],[186,94],[311,44],[262,70]]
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
 <article><span>我已去过</span><b>${ids.length} 座城市</b><b>${journeys(list).length} 次旅行</b></article>
 <div class="tiles">${ids.map(id=>btn('memory/'+id,img(cities[id])+'<b>'+cities[id].name+'</b><small>'+journeys(list.filter(o=>o.place===id)).length+' 次到访</small>','tile')).join('')}</div>
 <footer>${list.length?'来自已完成的订单和手动足迹':'本范围还没有足迹'} · 仅保存在本机</footer></section>`
}
function memory(id){
 const c=cities[id],list=shownVisits().filter(o=>o.place===+id)
 return header(c.name+' · 旅行记录')+`<div class="pad"><img class="memory" src="${c.img}" alt="${c.name}">${heading(view.year+' · '+journeys(list).length+' 次到访')}
 ${journeys(list).map(g=>`<section class="block">${heading(g.date+(g.date===g.end?'':' 至 '+g.end.slice(5)))}
 ${g.items.map(o=>o.manual?`<div class="plan">${listRow(null,'city/'+id,o.date,'手动添加的足迹')}${icon('eraseMark/'+o.index,'Trash2','移除足迹')}</div>`:listRow(null,'order/'+o.id,info(o)[0],o.type+' · '+(o.from?o.code+' '+o.depart+'–'+nextDay(o)+o.arrive:o.type==='酒店'?nights(o.date,o.end)+'晚':'已完成')+' · '+o.booked+(o.featured?' 出行':o.local?' 录入':' 预订'))).join('')}</section>`).join('')}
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
 ${btn('vip','<div class="flex">'+gem+'钻石贵宾<span>会员中心 ›</span><b class="push">携程积分 ›</b></div>','vipstrip')}
 <div class="membertrips">${btn('points',svg('Sparkles')+'签到积分')}${btn('when/past',svg('Plane')+journeys(visits()).length+' 次旅行')}${btn('marks',svg('Footprints')+new Set(visits().map(o=>o.place)).size+' 座城市')}</div>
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
 <div class="suggest">${[0,3,9,10,11,5,12,13,14,4,1,2,8,6,7].map(id=>btn('city/'+id,cities[id].name)).join('')}</div></div></section>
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
 case 'bookingPicker':bookingPicker(id,+op||3);break
 case 'saveLocal':{
 const o=localBooking(id,op,+action.split('/')[3])
 if(!getOrder(o.id)){state.bookings.unshift(o);save();render(true)}
 bookingPicker(op,+action.split('/')[3]);break
 }
 case 'dropLocal':show('移除本机记录？',btn('dropConfirmed/'+id,'确认移除','primary'));break
 case 'dropConfirmed':state.bookings=state.bookings.filter(o=>!o.local||o.id!==id);save();go('localTrips');break
 case 'flight':flightPicker(id);break
 case 'addFlight':addFlight(id,op);break
 case 'transfer':view.transfer=+id;render(true);break
 case 'tripCity':view.destination=+id;redraw();break
 case 'when':view.destination=-1;view.past=id==='past';offsets.trips=0;if(current==='trips')render();else go('trips');break
 case 'addTrip':show('添加行程',btn('bookingPicker',svg('TicketsPlane')+' 补录预订'+arrow,'refer')+btn('flight/code',svg('Plane')+' 添加航班'+arrow,'refer')+btn('dest',svg('Route')+' 规划线路'+arrow,'refer')+btn('service/酒店','添加酒店住宿'+arrow,'refer')+btn('service/火车票','添加火车行程'+arrow,'refer')+btn('addMark','补记过去的足迹'+arrow,'refer'));break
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
 view.year='全部';view.world=!domestic(place)
 if(current==='marks')redraw();else go('marks')
 toast(exists?'已有这条足迹':'已保存足迹')
 };break
 }
 case 'eraseMark':show('移除手动足迹？',btn('deleteMark/'+id,'确认移除','primary'));break
 case 'deleteMark':state.marks.splice(+id,1);save();render();break
 case 'preferences':show('设置',btn('samples',state.samples?'隐藏预置历史订单和关联足迹':'显示预置历史订单和关联足迹','refer')+btn('install','添加到主屏幕'+arrow,'refer')+btn('about','关于应用 · 2.4'+arrow,'refer')+'<p>只影响预置历史记录的显示，本机添加的行程、订单和足迹将保留。</p>');break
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
 const list=[2,4,1,6,0,5,3,8,7,9,10,11,12,13,14,15,16].map(i=>cities[i]).filter(c=>ui.topic==='推荐'||ui.topic===c.tag||(ui.topic==='国内'&&domestic(c.id))||(ui.topic==='海外'&&!domestic(c.id)))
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
 const place=(c.id===16?'龙嘉':'')+countries[c.id]+c.name+c.en+(c.id===10?"hk":"")+c.spots.join('')+c.theme+c.tag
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
 if(['签证','换钞','WiFi电话卡'].includes(name))list=cities.filter(c=>!domestic(c.id)||c.id===10)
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
 ${stay?`<p class="price">¥${c.price}<small> 起 / 晚　参考价</small></p><p>${c.id===15?resort+' · 15:00 后入住，12:00 前离店':c.spots[0]+'附近 · 双人房 · 含双早'}</p>`:''}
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
 else if(page==='localTrips')html=myBookings()
 else if(page==='trips')html=myTrips()
 else if(page==='marks')html=marks()
 else if(page==='memory'&&cities.some(c=>String(c.id)===key))html=memory(key)
 else if(page==='orders'&&/^[0-4]$/.test(key))html=orders(+key)
 else if(page==='tripDetail')html=travelDetail(getOrder(key))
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

 if(page==='trips'){
 const active=$('.citystrip .active')
 active.parentNode.scrollLeft=Math.max(0,active.offsetLeft-90)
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
 if(action==='trips'&&parts()[0]!=='trips'){view.past=false;view.destination=-1;offsets.trips=0}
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
 case 'about':show('关于应用','<p>2.4 · 独立行程管理工具，参考 flutter_ctrip 独立开发，与携程官方无关联。配图由 AI 生成，航班时刻和价格仅供参考，不提供订票或支付服务。</p><p>行程与收藏保存在本机。清除网站数据将删除记录。语音识别由浏览器提供，可能需要联网。</p><p>'+cacheStatus+'</p>');break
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

