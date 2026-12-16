// 更新任何资源时同步修改缓存版本。仅缓存应用自身的公开静态资源。
const prefix='ctrip-study-'
const version=prefix+'2.4.0'
const assets=['index.html','style.css','icons.js','data.js','app.js','manifest.webmanifest',
 ...['hotel.svg','jet.svg','palm.svg','sea.webp','peaks.webp','icon180.png','icon192.png','icon512.png',
 ...Array.from({length:17},(_,i)=>i+'.webp')].map(x=>''+x)]
const url=path=>new URL(path,self.registration.scope).href
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(assets.map(path=>new Request(url(path),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const names=await caches.keys()
 await Promise.all(names.filter(x=>x.startsWith(prefix)&&x!==version).map(x=>caches.delete(x)))
 await self.clients.claim()
 // 旧版没有 controllerchange 监听，仅自动更新停留在首页的窗口。
 if(names.some(n=>n.startsWith(prefix)&&n!==version)){
 for(const client of await self.clients.matchAll({type:'window'})){
 if([url('./'),url('./#home'),url('index.html')].includes(client.url))await client.navigate(client.url).catch(()=>{})
 }
 }
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET')return
 const target=new URL(req.url)
 if(target.origin!==self.location.origin)return
 const path=target.origin+target.pathname
 const asset=path===url('./')?'index.html':assets.find(x=>url(x)===path)
 if(!asset)return
 event.respondWith((async()=>{
 const cache=await caches.open(version)
 return (await cache.match(url(asset)))||fetch(req)
 })())
})
