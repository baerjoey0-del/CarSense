const CACHE='carsense-shell-BUILD_ID';
async function storePage(response){
 if(!response.ok||response.redirected||!(await response.clone().text()).includes('function beginExtras()'))throw Error('Incomplete shell');
 const cache=await caches.open(CACHE);await cache.put('/',response);
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 await storePage(await fetch('/',{cache:'reload'}));
 await (await caches.open(CACHE)).add('/manifest.json');
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('carsense-shell-')&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==location.origin)return;
 if(url.pathname==='/manifest.json'){event.respondWith(fetch(request).catch(()=>caches.match('/manifest.json')));return}
 if(request.mode!=='navigate'||!['/','/index.html'].includes(url.pathname))return;
 event.respondWith((async()=>{
  try{
   const network=await fetch(request,{signal:AbortSignal.timeout(5500)});
   if(network.ok)return network;
   return (await caches.match('/'))||network;
  }catch{return (await caches.match('/'))||Response.error()}
 })());
});