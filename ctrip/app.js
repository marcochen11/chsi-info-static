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
const nav=[['home','House','首页'],['dest','MapPin','目的地'],['travel','Camera','旅拍'],['me','UserRound','我的']]
let saved={}
try{saved=JSON.parse(localStorage.getItem('ctrip.v1'))||{}}catch{}
const state=Object.assign({city:0,favs:[],likes:[],recent:[],history:[],plans:[]},saved)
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
 if(to===current){window.scrollTo(0,0);return}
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
const shortcut=([label,name,color],mini=false)=>btn('service/'+label,
 `<i style="--tone:${color}">${svg(name,mini?23:22)}</i><span>${label}</span>`,mini?'extra':'quick')
function home(){
 const hero=slides.map(([id,title,tag,src],i)=>btn('city/'+id,
  `<img alt="" src="${src}"><div class="slogan"><strong>${title}</strong><span>${tag}</span></div>`,'slide'+(i===ui.slide?' active':''))).join('')
 const dots=slides.map((_,i)=>btn('slide/'+i,'',i===ui.slide?'on':'','第'+(i+1)+'张')).join('')
 const rows=grid.map((row,i)=>`<div class="row r${i}">${row.map((x,j)=>btn('service/'+x,x+(i===0&&j===2?'<em>限时抢</em>':''))).join('')}</div>`).join('')
 const offers=[1,2,0].map((id,i)=>{
  const c=cities[id]
  return btn('stay/'+id,`<div>${img(c)}<small>${['海景房','人气民宿','城市精选'][i]}</small></div><b>${c.hotel}</b><span class="price"><small>¥</small>${c.price}<small> 起</small></span>`,'offer')
 }).join('')
 return `<div class="home">
 <header class="top">${btn('locate',city().name+svg('ChevronDown',15),'location') }
 ${launcher('home','搜索目的地 / 酒店 / 景点') }${icon('inbox','MessageCircle','消息','message')}</header>
 <section class="hero" aria-label="目的地推荐">${hero}<div class="dots">${dots}</div></section>
 <div class="homebody"><div class="services">
 <section class="shortcuts">${quick.map(x=>shortcut(x)).join('')}</section>
 <section class="matrix">${rows}</section>
 <section class="extras">${extras.map(x=>shortcut(x,true)).join('')}</section></div>
 <section class="block deals">${heading('<i>特卖汇</i><span class="dealmark">每日精选</span>',btn('service/特价·爆款','更多特惠'+arrow,'more'))}
 <div class="offers">${offers}</div></section>
 <section class="block picks">${heading('热门目的地',btn('dest','查看全部'+arrow,'more'))}
 <div class="tiles">${[4,5,3,8,6,7].map(id=>tile(cities[id])).join('')}</div></section>
 <section class="stories">${heading('旅拍精选',btn('travel','更多旅拍'+arrow,'more'))}${feed([cities[2],cities[6],cities[4],cities[0]])}</section>
 </div><footer>携程旅行 · 非官方学习版　价格为示例</footer></div>`
}
function tile(c){return btn('city/'+c.id,img(c)+`<b>${c.name}</b>`,'tile')}
function destinations(){
 const ids=regions[ui.region]
 return `<div class="subtop"><h1>目的地</h1>${launcher('dest','城市 / 景点 / 玩法')}</div>
 <div class="dest"><aside>${Object.keys(regions).map(k=>btn('region/'+k,k,k===ui.region?'selected':'')).join('')}</aside>
 <div class="places">${heading(ui.region)}<div class="tiles">${ids.map(i=>tile(cities[i])).join('')}</div>
 ${heading('人气玩法')}${ids.slice(0,3).map(id=>listRow(cities[id],'city/'+id,cities[id].name+'一日游',cities[id].spots.join(' · '))).join('')}</div></div>`
}
function feed(list){
 return `<div class="feed">${[0,1].map(col=>'<div>'+list.filter((_,i)=>i%2===col).map((c,j)=>{
 const liked=state.likes.includes(c.id)
 return `<article>${btn('post/'+c.id,`<div class="photo">${img(c)}<span>${svg('MapPin',13)}${c.name}</span></div><b>${c.title}</b>`,'story shape'+((j+col)%2))}
 <div class="byline"><span>${c.author}</span>${btn('like/'+c.id,svg('Heart',16)+(64+c.id*37+Number(liked)),'like'+(liked?' liked':''),liked?'取消点赞':'点赞')}</div></article>`
 }).join('')+'</div>').join('')}</div>`
}
function travel(){
 const list=[2,4,1,6,0,5,3,8,7].map(i=>cities[i]).filter(c=>ui.topic==='推荐'||ui.topic===c.tag||(ui.topic==='国内'&&c.id<6)||(ui.topic==='海外'&&c.id>=6))
 return `<div class="travelhead"><div class="subtop"><h1>旅拍</h1>${launcher('travel','搜索旅拍、地点、作者')}</div>
 <div class="topics">${topics.map(t=>btn('topic/'+t,t,ui.topic===t?'chosen':'')).join('')}</div></div>
 <div class="pad" id="photos">${feed(list.slice(0,ui.limit))}${list.length>ui.limit?btn('load','加载更多旅拍','load'):'<footer>已看完本栏旅拍</footer>'}</div>`
}
function listRow(c,to,title,sub,tail=arrow){
 return btn(to,`${c?img(c):''}<span><b>${title}</b><small>${sub}</small></span>${tail}`,'listrow')
}
function me(){
 const menu=[['plans','CalendarDays','我的行程',state.plans.length],['favs','Star','我的收藏',state.favs.length],['recent','Clock3','浏览历史',state.recent.length],['likes','Heart','赞过的旅拍',state.likes.length],['install','ArrowUpFromLine','添加到主屏幕',''],['about','Info','关于学习版','']]
 return `<div class="profile">${svg('CircleUserRound',66)}<div><h1>旅行者</h1><p>${city().name}出发 · 本机记录</p></div></div>
 <section class="block menu">${menu.map(([to,ic,label,num])=>btn(to,svg(ic)+label+'<small>'+num+'</small>'+arrow)).join('')}</section><footer>携程旅行 · 非官方学习版</footer>`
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
 return (state.history.length?heading('搜索历史',icon('clearHistory','Trash2','清空搜索历史'))+chips(state.history):'')+heading(scope==='travel'?'热门旅拍标签':'热门搜索')+chips(popular)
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
 if(q){state.history=[q,...state.history.filter(x=>x!==q)].slice(0,8);save()}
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
 <footer>本机行程规划 · 使用示例数据，不提供预订</footer></div>`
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
 ${stay?`<p class="price">¥${c.price}<small> 起 / 晚　示例价格</small></p><p>${c.spots[0]}附近 · 双人房 · 含双早</p>`:''}
 ${serviceName?`<p>${notes[serviceName]||''}</p>`:''}
 ${!stay?`<p>${c.body}</p>`:''}
 ${heading(stay?'周边游玩':'一日游路线')}
 <ol>${c.spots.map(x=>'<li>'+x+'</li>').join('')}</ol>
 <p>当地美食　${food[c.id]}</p>
 ${post?btn('city/'+id,'去看'+c.name+'攻略'+arrow,'more'):listRow(c,'post/'+id,c.title,c.author+' · 旅拍')}
 ${!stay&&!post?listRow(c,'stay/'+id,c.hotel,'示例价格 ¥'+c.price+' 起 / 晚'):''}
 </section>
 <div class="actions">${btn('fav',svg('Star',20)+(fav?'已收藏':'收藏'),fav?'starred':'')}
 ${post?btn('like/'+id,svg('Heart',20)+(liked?'已赞':'点赞'),liked?'liked':''):''}
 ${btn('plan','加入行程','primary')}</div></div>`
}
function show(title,html){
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

function slide(n){
 ui.slide=(n+slides.length)%slides.length
 document.querySelectorAll('.slide').forEach((el,i)=>{
 el.classList.toggle('active',i===ui.slide)
 el.tabIndex=i===ui.slide?0:-1
 el.setAttribute('aria-hidden',i!==ui.slide)
 })
 document.querySelectorAll('.dots button').forEach((el,i)=>el.classList.toggle('on',i===ui.slide))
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
function onScroll(){
 const bar=$('.top')
 if(bar){
 bar.style.setProperty('--fade',Math.max(0,Math.min(scrollY/100,1)))
 bar.classList.toggle('opaque',scrollY>50)
 }
}
window.addEventListener('scroll',onScroll,{passive:true})
function render(keep=false){
 const y=keep?scrollY:0
 stopVoice()
 if(sheet.open)sheet.close()
 clearInterval(rotator)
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
 else if(page==='me')html=me()
 else if(['plans','likes','recent','favs'].includes(page))html=collection(page)
 else if(page==='service'&&categories.includes(key))html=service(key)
 else if(page==='search'&&['home','dest','travel'].includes(key))html=search(key)
 else if(['city','post','stay'].includes(page)&&cities.some(c=>String(c.id)===key)&&(!category||categories.includes(category)))html=detail(page,key,category)
 else html=header('页面未找到')+empty('此页面暂时无法访问')
 app.innerHTML=html
 if(page==='home'){
 slide(ui.slide)
 swipe($('.hero'),delta=>slide(ui.slide+delta))
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)rotator=setInterval(()=>{
 if(!document.hidden&&!sheet.open&&scrollY<30&&!$('.hero').matches(':focus-within,:hover'))slide(ui.slide+1)
 },7200)
 }
 if(page==='travel'){
 const active=$('.topics .chosen')
 active.parentNode.scrollLeft=active.offsetLeft-90
 swipe($('#photos'),delta=>{
 const next=topics[topics.indexOf(ui.topic)+delta]
 if(next)act('topic/'+next)
 })
 }
 window.scrollTo(0,keep?y:offsets[current]||0)
 onScroll()
}
function toggle(list,value){
 const i=list.indexOf(value)
 if(i<0)list.unshift(value)
 else list.splice(i,1)
 save();render(true)
}
function act(action){
 const [cmd,value]=action.split('/')
 switch(cmd){
 case 'back':back();break
 case 'close':sheet.close();break
 case 'slide':slide(+value);break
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
 case 'inbox':show('消息',state.plans.length?btn('plans','查看保存在本机的 '+state.plans.length+' 条行程'+arrow,'more'):'<p>暂无行程消息。添加行程后可在这里查看。</p>');break
 case 'install':show('添加到主屏幕',navigator.standalone||matchMedia('(display-mode: standalone)').matches?'<p>已经在独立窗口中运行。</p>':'<p>在 iPhone 的 Safari 浏览器中打开此页，轻点分享按钮，选择“添加到主屏幕”，然后轻点“添加”。</p><p>首次从主屏幕打开时请保持联网，等待离线资源准备完成。</p>');break
 case 'about':show('关于学习版','<p>参考 flutter_ctrip 独立实现的非官方学习项目。配图由 AI 生成，内容和价格为示例，无法预订或付款。</p><p>行程与收藏保存在本机。清除网站数据将删除记录。语音识别由浏览器提供，可能需要联网。</p><p>'+cacheStatus+'</p>');break
 default:
 if(parts()[0]==='search')remember()
 if(cmd==='service')ui.order=value==='特价·爆款'
 go(action)
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(b)act(b.dataset.do)
 if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()
})
document.addEventListener('input',e=>{
 if(e.target.type==='search'&&!e.isComposing)inputQuery(e.target.value)
})
document.addEventListener('compositionend',e=>{if(e.target.type==='search')inputQuery(e.target.value)})
document.addEventListener('submit',e=>{
 if(e.target.matches('.searchbar')){e.preventDefault();remember();e.target.querySelector('input').blur()}
})
let cacheStatus='当前环境不支持离线缓存'
render()
if('serviceWorker' in navigator && window.isSecureContext && location.protocol!=='file:'){
 cacheStatus='正在准备离线资源'
 navigator.serviceWorker.register('./sw.js').then(reg=>{
 const worker=reg.installing
 worker?.addEventListener('statechange',()=>{
 if(worker.state==='redundant'&&!reg.active)cacheStatus='离线资源未准备好，请联网重试'
 })
 return navigator.serviceWorker.ready
 }).then(()=>{cacheStatus='离线资源已就绪'}).catch(()=>{cacheStatus='离线缓存不可用，请检查网络或浏览器设置'})
}

