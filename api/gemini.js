// Keep these maps bounded. Each warm function instance has its own burst guard.
// Reserve a shared, persistent search slot before every provider call.

const cloudURL='https://rwmeqkeshqrxgfmjwzqr.supabase.co',publicKey='sb_publishable_uYIGX_-8XSBaD5mvKWmO4A_H_AicrDM';
async function reserveShared(){
 const r=await fetch(cloudURL+'/rest/v1/rpc/reserve_carsense_lookup',{method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(4000)});
 if(!r.ok)return 0;
 const slots=await r.json();
 return Number.isInteger(slots)&&slots>0&&slots<=850?slots:0;
}
const budgets = new Map(), backoff = new Map();
  const automakers={ford:'ford.com',lincoln:'lincoln.com',chevrolet:'chevrolet.com',gmc:'gmc.com',
    toyota:'toyota.com',lexus:'lexus.com',honda:'honda.com',acura:'acura.com',nissan:'nissanusa.com',
    subaru:'subaru.com',hyundai:'hyundaiusa.com',kia:'kia.com',ram:'mopar.com',jeep:'mopar.com',
    dodge:'mopar.com',chrysler:'mopar.com',tesla:'tesla.com',mazda:'mazdausa.com',volkswagen:'vw.com',bmw:'bmwusa.com',audi:'audiusa.com',buick:'buick.com',cadillac:'cadillac.com',volvo:'volvocars.com',mitsubishi:'mitsubishicars.com',infiniti:'infinitiusa.com',genesis:'genesis.com',porsche:'porsche.com','mercedes-benz':'mbusa.com',mini:'miniusa.com',landrover:'landroverusa.com',jaguar:'jaguarusa.com',rivian:'rivian.com',polestar:'polestar.com',fiat:'mopar.com',alfaromeo:'mopar.com'};

const operations={references:true,shops:true,bulletins:true};
function documentFilter(task,car){
  if(task==='shops')return {};
  if(!/^\d{4}$/.test(car?.year)||typeof car.make!=='string'||typeof car.model!=='string'||!car.model.trim())return null;
  let make=car.make.trim().toLowerCase().replace(/\s+/g,'');
  if(make==='chevy')make='chevrolet';
  if(make==='mercedesbenz')make='mercedes-benz';
  const bulletin=task==='bulletins';
  if(!bulletin&&!Object.hasOwn(automakers,make))return null;
  const domains=bulletin?['static.nhtsa.gov']:[automakers[make]];
  if(!bulletin){
    if(make==='ford'||make==='lincoln')domains.push('fordservicecontent.com');
    if(['chevrolet','cadillac','buick','gmc'].includes(make))domains.push('gm.com');
    if(make==='toyota')domains.push('sia.toyota.com');
  }
  const clean=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const model=clean(car.model).split(' ').filter(Boolean).join('[ ]*');
  if(!model)return null;
  const modelRE=new RegExp('(?:^| )'+model+'(?: |$)');
  const match=row=>{
    try{
      const u=new URL(row.url);
      if(u.protocol!=='https:'||!domains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return false;
      const label=clean([row.title,decodeURIComponent(u.pathname)].join(' '));
      const body=clean(String(row.content||''));
      // NHTSA path years are publication dates. Match the model year only in the text.
      const heading=clean(/^https?:/i.test(row.title||'')?'':String(row.title||''));
      const titleYears=heading.split(' ').filter(x=>/^(19|20)\d{2}$/.test(x));
      if(bulletin&&titleYears.length&&modelRE.test(heading)&&!titleYears.includes(car.year))return false;
      const combined=bulletin?heading+' '+body:label;
      const exact=combined.split(' ').includes(car.year)&&modelRE.test(combined);
      if(!exact)return false;
      if(bulletin){
        const words=combined.split(' ');
        const nearby=words.some((w,i)=>w===car.year&&modelRE.test(words.slice(Math.max(0,i-6),i+8).join(' ')));
        return nearby&&u.pathname.toLowerCase().includes('/tsbs/')&&combined.replaceAll(' ','').includes(clean(make).replaceAll(' ',''));
      }
      if(['honda','ford','toyota','chevrolet','subaru','ram'].includes(make)&&!/(manual|handbook|owners|maintenance)/.test(label+' '+body))return false;
      return /manual|handbook|owners|maintenance|owner s guide/.test(label+' '+body);
    }catch{return false}
  };
  return {domains,match};
}
function reserve(network, kind) {
  const now = Date.now();
  const bins = [[network,60000,5],[network,86400000,20],
                ['*',60000,10],['*',86400000,30]];
  const entries = bins.map(([id,ms,max])=>{
    const k = kind+'|'+ms+'|'+id, old = budgets.get(k);
    return [k,old?.end>now ? old : {n:0,end:(Math.floor(now/ms)+1)*ms},max];
  });
  if(entries.some(([,v,max])=>v.n>=max)) return false;
  for(const [key,v] of entries){
    budgets.delete(key); v.n++; budgets.set(key,v);
    if(budgets.size>4096) budgets.delete(budgets.keys().next().value);
  }
  return true;
}
function filterText(text){
  return text.replace(/\b[A-HJ-NPR-Z0-9]{17}\b/ig,'[VIN]').replace(/\S+@\S+\.\S+/g,'[email]')
    .replace(/\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/g,'[phone]');
}
function shopQuery(prompt){
  const parts=prompt.split(/\s+near\s+/i);
  const area=parts.length>1?parts.pop().trim():'';
  const needs=parts.join(' ').replace(/\b[PBCU][0-9A-F]{4}\b/ig,'').replace(/\s+/g,' ').trim();
  const query=(area+' '+needs+' local business address phone').trim().slice(0,300);
  return {query,area};
}
function shopResults(rows,area){
  if(!Array.isArray(rows))return [];
  const city=area.split(',')[0].trim().toLowerCase().replace(/\s+[a-z]{2}(\s+\d{5})?$/,'');
  const zip=area.match(/\b\d{5}\b/)?.[0];
  return rows.filter(r=>{
    const text=[r?.title,r?.url,r?.content].join(' ').toLowerCase();
    return !/\/(articles?|blogs?|guides?|trouble-codes?)\//i.test(r?.url)&&
      (city&&text.includes(city)||zip&&text.includes(zip))&&
      /\b(auto|repair|service|mechanic|garage|dealership|automotive|motors|tire|transmission|brakes?)\b/.test(text);
  });
}
function safeSources(rows){
  return (Array.isArray(rows)?rows:[]).flatMap(r=>{
    try{
      const u=new URL(r.url);
      return u.protocol==='https:' && !u.username && !u.password ? [{uri:u.href,title:String(r.title||u.hostname).slice(0,160)}] : [];
    }catch{return []}
  }).slice(0,5);
}


// Vercel Node function. Only predefined CarSense operations can use the server key.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(405, "Use POST.");
  }
  if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return fail(415, "Expected JSON.");
  if (req.headers["sec-fetch-site"] === "cross-site") return fail(403, "Open CarSense to use this feature.");
  let data;
  try { data = typeof req.body === "string" ? JSON.parse(req.body) : req.body; }
  catch { return fail(400, "Invalid JSON."); }
  if (typeof data?.task !== "string" || !Object.hasOwn(operations, data.task) ||
      typeof data.prompt !== "string" || !data.prompt.trim() || data.prompt.length > 12000) {
    return fail(400, "Choose a CarSense action and enter a shorter description.");
  }
  const {task}=data, spanish=data.lang==='es';
  const lang=(a,b)=>spanish?b:a;
  const kind='search';
  const usage={task,search:0};
  function finish(status,body){
    res.setHeader('X-CarSense-Usage',JSON.stringify(usage));
    console.info(JSON.stringify({event:'carsense',...usage,status}));
    return res.status(status).json(body);
  }
  const busy=()=>finish(429,{error:lang('Online allowance temporarily unavailable. Try later or use the built-in tools.','Límite temporal. Vuelve más tarde o usa las herramientas locales.')});
  function pause(upstream){
    const wait=Math.min(86400,Math.max(60,Number(upstream.headers?.get('retry-after'))||90));
    backoff.set(kind,Date.now()+wait*1000);
    res.setHeader('Retry-After',String(wait));
    return busy();
  }
  const network=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim().slice(0,64);
  if(backoff.get(kind)>Date.now())return busy();
  {
    const filter=documentFilter(task,data.car);
    const missing=()=>finish(404,{error:lang('No matching manufacturer document found.','No se encontró un documento del fabricante para este vehículo.')});
    if(!filter)return missing();
    const key=process.env.TAVILY_API_KEY?.trim();
    if(!key)return finish(503,{error:lang('Web search unavailable.','Búsqueda no disponible.')});
    if(data.prompt.length>300)return fail(400,'Please shorten your search.');
    if(!reserve(network,kind))return busy();
    try{
      const count=await reserveShared();
      if(!count)return busy();
      if(count>=680){usage.warning=true;if([680,800,850].includes(count))console.warn('CarSense search budget: '+count+' of 850 UTC monthly requests');}
      // Leave headroom for concurrent calls and other consumers of the same plan.
      const check=await fetch('https://api.tavily.com/usage',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(4000)});
      if(!check.ok)return busy();
      const {account}=await check.json();
      if(!Number.isFinite(account?.plan_usage)||!Number.isFinite(account.plan_limit)||
        account.plan_usage>=account.plan_limit-20||account.paygo_usage>0)return busy();
      if(account.plan_usage>=account.plan_limit*.8)usage.warning=true;
      usage.search++;
      const shop=task==='shops'?shopQuery(filterText(data.prompt)):null;
      const upstream=await fetch('https://api.tavily.com/search',{
        method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({query:shop?.query||filterText(data.prompt),search_depth:'basic',auto_parameters:false,max_results:shop?8:5,
          include_answer:false,include_raw_content:false,...(filter.domains?{include_domains:filter.domains}:{})}),
        signal:AbortSignal.timeout(12000)
      });
      if([429,432,433].includes(upstream.status))return pause(upstream);
      if(!upstream.ok)throw Error();
      const rows=(await upstream.json()).results;
      const sources=safeSources(shop?shopResults(rows,shop.area):(rows||[]).filter(filter.match));
      if(!sources.length&&!shop)return missing();
      if(!sources.length)throw Error();
      const text=task==='shops'?lang('Search results via Tavily. Confirm location, services and reviews before booking.','Resultados de Tavily. Confirma ubicación, servicios y opiniones antes de reservar.'):
        lang('Possible matches. Confirm the exact edition, engine and equipment with the manufacturer.','Confirma la edición, el motor y el equipo con el fabricante.');
      return finish(200,{text,sources});
    }catch{return finish(503,{error:lang('No verified links available.','No hay enlaces disponibles.')})}
  }


};
