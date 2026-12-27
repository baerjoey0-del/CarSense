const CACHE='carsense-shell-v2.1',cdn='https://cdn.tailwindcss.com/';
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  const page=await fetch('/',{cache:'reload'});
  if(!page.ok||page.redirected||!(await page.clone().text()).includes('function beginExtras()'))throw Error('Unexpected page');
  await cache.put('/',page);
  await Promise.allSettled([cache.add('/manifest.json'),fetch(cdn,{mode:'no-cors',credentials:'omit'}).then(r=>cache.put(cdn,r))]);
  await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('carsense-shell-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET')return;
  const root=u.origin===location.origin&&['/','/index.html'].includes(u.pathname)&&r.mode==='navigate';
  if(!root&&r.url!==cdn&&r.url!==location.origin+'/manifest.json')return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),key=root?'/':r.url;
    try{
      const res=await fetch(r);
      if(root&&res.ok&&!res.redirected&&!u.search&&(await res.clone().text()).includes('function beginExtras()'))await c.put('/',res.clone()).catch(()=>{});
      return res;
    }catch{return (await c.match(key))||Response.error()}
  })())
});
