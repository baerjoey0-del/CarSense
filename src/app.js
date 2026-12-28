    // App data is shared by the stock inline handlers and initialized once per page.
    const STORAGE_KEYS = {
      GARAGE: "carsense.garage.v1", VEHICLE: "carsense.vehicle.v1", SAVED: "carsense.reports.v1",
      MAINT_LOGS: "carsense.logs.v1", MAINT_SCHEDULES: "carsense.schedules.v1"
    };
    const state = {
      activeTab: "code", activeServiceSubTab: "log", shopTypeFilter: "any",
      garage: [], activeVehicleId: null, vehicle: null, editingNewVehicle: false,
      pendingCodes: [], lastCodeResult: null, lastSymptomResult: null, savedReports: [],
      selectedCategory: null, selectedTimings: new Set(), selectedFluidColor: null,
      lightFilter: "all", selectedLightId: null, maintLogs: {}, maintSchedules: {}
    };

    // Common US configurations for the six quick picks. Custom entries remain editable.
    const VEHICLE_PRESETS = Object.fromEntries([
      ["2024 Ford F-250","Ford","F-250","XL|XLT|Lariat|King Ranch|Platinum|Limited","6.8L V8 Gas|7.3L V8 Gas|6.7L Power Stroke Diesel|6.7L High Output Power Stroke Diesel"],
      ["2023 Ford F-150","Ford","F-150","XL|XLT|Lariat|King Ranch|Platinum|Limited|Tremor|Raptor|Raptor R","3.3L V6|2.7L EcoBoost V6|3.5L EcoBoost V6|5.0L V8|3.5L PowerBoost Hybrid|5.2L Supercharged V8"],
      ["2022 Toyota RAV4","Toyota","RAV4","LE|XLE|XLE Premium|Adventure|TRD Off-Road|SE|XSE|Limited","2.5L I4|2.5L Hybrid|2.5L Plug-in Hybrid"],
      ["2021 Honda CR-V","Honda","CR-V","LX|Special Edition|EX|EX-L|Touring","1.5L Turbo I4|2.0L Hybrid"],
      ["2023 Chevy Silverado 1500","Chevrolet","Silverado 1500","WT|Custom|Custom Trail Boss|LT|RST|LT Trail Boss|LTZ|High Country|ZR2","2.7L Turbo I4|5.3L V8|6.2L V8|3.0L Duramax Diesel"],
      ["2022 Ram 1500","Ram","1500","Tradesman|Big Horn|Laramie|Rebel|Limited Longhorn|Limited|TRX","3.6L V6 eTorque|5.7L HEMI V8|5.7L HEMI V8 eTorque|3.0L EcoDiesel V6|6.2L Supercharged V8"]
    ].map(([key,make,model,trims,engines]) => [key,{
      year:key.slice(0,4), make, model, trims:trims.split("|"), engines:engines.split("|")
    }]));

    function symbol(path, size = 22) {
      return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
    }
    const SYMPTOM_CATEGORIES = [
      ["No Start","M12 2v10 M6 6a9 9 0 1 0 12 0"],
      ["Warning Light","M12 3 2 21h20Z M12 9v5m0 3v.2"],
      ["Strange Noise","M3 9h4l5-4v14l-5-4H3Z M16 9q3 3 0 6M19 5q6 7 0 14"],
      ["Vibration","M2 12h4l3-8 5 16 4-8h4"],
      ["Fluid Leak","M12 2C9 7 5 10 5 15a7 7 0 0 0 14 0C19 10 15 7 12 2ZM9 15q0 2 2 3"],
      ["Smoke or Smell","M3 20h18M6 16C12 10 1 9 7 3M12 16C18 10 7 9 13 3M18 16C24 10 13 9 19 3"],
      ["Power Loss","M3 18a10 10 0 1 1 18 0M12 15l5-6M6 13h1M12 7v1"],
      ["Brakes","M12 5a7 7 0 1 0 .01 0M4 5q-5 7 0 14M20 5q5 7 0 14M12 9v4m0 2v.1"],
      ["Steering","M12 2a10 10 0 1 0 .01 0M2 11h20M12 11v11"],
      ["Shifting","M5 4v16M12 4v16M19 4v8H5"],
      ["Overheating","M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 9v9M18 6h3M18 10h2"],
      ["Electrical","M13 2 4 14h7l-1 8 10-13h-8Z"]
    ].map(([label,path]) => ({id:label,label,icon:symbol(path)}));
    const TIMING_OPTIONS = ["Cold start","At idle","Accelerating","Cruising","Braking","Turning","Over bumps","When warm","After parking","Intermittent","Constant"];
    const FLUID_LEAK_COLORS = [
      ["clear","Clear","#e0f2fe","Water or another clear fluid","A/C condensation can leave water. If fuel or brake fluid is possible, avoid driving and get help."],
      ["dark","Brown / black","#513529","Oil or aged fluid","A visible loss or oil pressure light calls for stopping safely and shutting the engine off."],
      ["red","Red / pink","#e11d48","Transmission fluid or coolant","Fluid colors overlap. Have the source checked before driving."],
      ["green","Green / yellow","#84cc16","Possible coolant","Stop safely if overheating. Never open a hot cooling system."],
      ["amber","Amber","#f59e0b","Oil or possible brake fluid","If the leak is near a wheel or braking changes, do not drive. Arrange a tow."],
      ["other","Other / unsure","#94a3b8","Unidentified fluid","Avoid touching or smelling it up close. Get the leak identified before driving."]
    ].map(([id,label,color,likelyFluid,note]) => ({id,label,swatchStyle:"background:"+color,likelyFluid,note,urgency:"check"}));

    // Intervals come from the owner’s selected manual.
    const DEFAULT_MAINT_ITEMS = [
      ["Engine Oil & Filter","ice"],["Tire Rotation"],["Brake Pads & Rotors"],["Brake Fluid"],
      ["Cabin Air Filter"],["Engine Air Filter","ice"],["Transmission Fluid","ice"],["Coolant"],
      ["Spark Plugs","gas"],["Diesel Fuel Filter","diesel"],["Wiper Blades"],["12V Battery Replacement"]
    ].map(([service,powertrain="all"]) => ({
      service,powertrain,intervalMiles:0,intervalMonths:0,
      asNeededNote:getAsNeededHint(service) || "Check the vehicle manual for intervals"
    }));

    const engineIcon = symbol("M2 10v6m0-3h3M9 4h6m-3 0v3M5 8h3l1-1h7l2 3v2l4-2v8l-4-2v3H9l-3-3H5Z",30);
    const brakeIcon = symbol("M4 5q-5 7 0 14M20 5q5 7 0 14M12 5a7 7 0 1 0 .01 0M12 9v4m0 2v.1",30);
    const DASHBOARD_LIGHTS = [
      ["oil","Oil pressure","red","stop","Low oil pressure can damage the engine quickly.","Pull over safely and switch the engine off. Arrange assistance before restarting.",symbol("M2 9h12l2 2 6-4v3l-7 7H7L2 12ZM6 5h6M9 5v4M21 15q-3 4 0 4t0-4",30)],
      ["temp","Temperature","red","stop","The engine may be overheating.","Stop safely, switch off and seek assistance. Leave the coolant cap closed while hot.",symbol("M9 13V4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M16 5h4M16 9h3M2 21q3-2 6 0t6 0t6 0",30)],
      ["brake","Brake system","red","stop","The parking brake may be applied or there may be a braking fault.","Stop safely. If the light stays on with the parking brake fully released, arrange a tow.",brakeIcon],
      ["battery","Charging","red","stop","The electrical system may have stopped charging.","Pull over safely, turn off the engine and call for assistance.",symbol("M2 7h20v12H2zM6 7V4h2v3M16 7V4h2v3M5 13h4M15 13h4m-2-2v4",30)],
      ["engine","Check engine","amber","soon","A steady engine light signals a stored fault.","Read the trouble codes. If the light flashes or the engine runs roughly, stop safely and seek help.",engineIcon],
      ["flash","Flashing engine","amber","stop","A flashing engine light can indicate a serious misfire.","Stop somewhere safe, switch off and call for assistance.",engineIcon],
      ["abs","ABS","amber","soon","Anti-lock braking may be unavailable.","Get the brakes checked promptly. If braking changes or the red brake light also comes on, stop safely and request a tow.","ABS"],
      ["tires","Tire pressure","amber","stop","A tire may be underinflated or pressure monitoring may have failed.","Stop safely and check all tires against the door placard. Do not drive on a flat or damaged tire.",symbol("M6 3Q-1 12 5 20h14Q25 12 18 3M12 7v6m0 3v.1M6 20v2m4-2v2m4-2v2m4-2v2",30)],
      ["airbag","Airbag","amber","soon","An airbag or restraint fault may reduce crash protection.","Arrange a professional inspection promptly. Avoid handling airbag connectors.","SRS"],
      ["traction","Traction","amber","soon","A steady light may mean traction control is off or unavailable.","Check the indicator in your manual. A flashing light can mean the system is intervening on a slippery surface.","ESC"],
      ["dpf","Diesel filter","amber","soon","A diesel particulate filter warning needs vehicle-specific attention.","Read the exact dash message and follow the manufacturer instructions. Seek service for persistent warnings.","DPF","diesel"],
      ["def","Diesel exhaust","amber","soon","Low DEF or a fault in the exhaust treatment system may limit operation.","Check the dash message for a fluid warning or system fault. Follow the instructions for your model.","DEF","diesel"]
    ].map(([id,short,color,urgency,meaning,action,svg,powertrainOnly]) => ({
      id,short,name:short+" warning",color,urgency,meaning,actions:[action],svg,powertrainOnly,
      blinking:id==="flash",symptomPrompt:"My "+short.toLowerCase()+" warning is on. What should I check?"
    }));

    function switchTab(tab) {
      const tabs = ["home","code","symptom","lights","service","saved"];
      if (!tabs.includes(tab)) return;
      state.activeTab = tab;
      if(tab==="home") renderHome();
      else { cancelAudio(); if(tab==="service") renderDue(); }
      document.getElementById('scope').hidden=tab==="home";
      for (const key of tabs) {
        const active = key === tab;
        const button = document.getElementById("nav-"+key);
        document.getElementById("tab-"+key).classList.toggle("hidden", !active);
        button.classList.toggle("text-sky-600",active);
        button.classList.toggle("bg-sky-50/80",active);
        button.classList.toggle("text-slate-500",!active);
        button.classList.toggle("hover:text-slate-700",!active);
        if (active) button.setAttribute("aria-current","page");
        else button.removeAttribute("aria-current");
      }
      if (tab === "saved") renderSavedList();
      if (tab === "service") switchServiceSubTab(state.activeServiceSubTab);
      if (tab === "lights") renderDashLights();
      if (tab === "symptom") renderSymptomControls();
      document.querySelector("main").scrollTop = 0;
      window.scrollTo(0,0);
    }

    function initializeCarSense() {
      loadGarageState();
      loadMaintenanceData();
      loadSavedReports();
      updateVehicleUI();
      renderQueuedCodes();
      renderSymptomControls();
      renderSavedList();
      switchTab("home");
    }

// Only cache public manual and bulletin searches on disk.
const CACHE='carsense.literature.v3', USE='carsense.usage.v1', PAUSE='carsense.paused';
const pending=new Map(), recent=new Map(), cooldown={}, limits={search:8};
let cacheEpoch=0, paused=false, memoryUse;
try{localStorage.removeItem('carsense.literature.v2')}catch{}
try{paused=localStorage.getItem(PAUSE)==='true'}catch{}
function putLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
function usageToday(){
 const day=new Date().toISOString().slice(0,10);
 const u=memoryUse?.unsaved ? memoryUse : readLocal(USE,memoryUse);
 return u?.day===day?u:{day,search:0,local:0,hits:0,features:{}};
}
function countUse(task,events){
 const u=usageToday(), feature=u.features[task]??={search:0,local:0,hits:0};
 for(const key of ['search','local','hits']){
   const n=Number(events[key])||0;u[key]=Math.max(0,u[key]+n);feature[key]=Math.max(0,feature[key]+n);
 }

 u.unsaved=false;memoryUse=u;u.unsaved=!putLocal(USE,u);
}
function savingsPage(){
 const u=usageToday(), labels={codes:T('Codes','Códigos'),symptoms:T('Symptoms','Síntomas'),options:T('Vehicle','Vehículo'),plan:T('Planning','Plan'),inspect:T('Media','Archivos'),references:T('Manuals','Manuales'),shops:T('Shops','Talleres'),bulletins:T('Bulletins','Boletines'),schedule:T('Service','Servicio')};
 mount(pageTitle(T('Usage & offline tools','Uso y herramientas locales'))+
 panel(`<h3>${T('Today on this device','Hoy en este dispositivo')}</h3>
 <small>${T('Resets at midnight UTC. Counts attempts, including retries. Other users share the provider limits.','Se reinicia a medianoche UTC. Incluye reintentos. Los límites del proveedor se comparten.')}</small>
 <div class="row between"><b>${T("Web searches","Búsquedas")}</b><b>${u.search} / ${limits.search}</b></div><progress style="width:100%" value="${u.search}" max="${limits.search}"></progress>
 <small>${T('Shared cap: 850 search reservations per UTC month. Searches pause early to leave room on the provider plan.','Tope compartido de 850 reservas al mes UTC. Las búsquedas se pausan antes de agotar el plan.')}</small>
 ${note(`<b>${u.local} ${T('built-in answers','respuestas locales')} · ${u.hits} ${T('reused','reutilizadas')}</b>${T('These used no online requests.','Sin solicitudes en línea.')}`)}
 ${Object.entries(u.features).map(([k,v])=>`<div class="row between"><b>${labels[k]||''}</b><small>Web ${v.search} · ${T('Free saves','Ahorro')} ${v.local+v.hits}</small></div>`).join('')}
`)+
 panel(`<h3>${T('Save requests','Ahorrar solicitudes')}</h3>
 <p>${T("Your recent manual and bulletin searches can be reused for 24 hours.","Tus consultas de manuales y boletines se conservan durante 24 horas.")}</p>
 ${btn(paused?T('Resume search','Reanudar búsqueda'):T('Pause search','Pausar búsqueda'),'toggleOnline()','wide primary')}
 ${btn(T('Clear lookup cache','Borrar caché de consultas'),'clearAnswers()','wide')}
 <small>${T('This leaves saved reports and maintenance records intact. VIN decoding, recalls and external links use separate services.','Tus informes y registros se conservan. El VIN, las campañas y los enlaces usan otros servicios.')}</small>`)+
 note(T('Searches use Tavily. Leave out personal details.','Las búsquedas usan Tavily. Omite datos personales.')));
}
function toggleOnline(){paused=!paused;putLocal(PAUSE,paused);savingsPage()}
function clearAnswers(){cacheEpoch++;recent.clear();putLocal(CACHE,[]);showToast(T('Lookup cache cleared','Caché borrada'))}
function modelQuery(){
 const v=state.vehicle||{};return [v.year,v.make,v.model,v.engine].filter(Boolean).join(' ').slice(0,145)
}
function cleanQuery(s){return s.replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi,'[VIN]').replace(/\S+@\S+\.\S+/g,'[email]').replace(/\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/g,'[phone]').trim()}
async function requestCarSense(task,prompt,v=state.vehicle){
 const vehicle=state.vehicle, lang=prefs.lang, epoch=cacheEpoch;
 const kind='search',media=false, car=task==='shops'?null:{year:String(v?.year||''),make:v?.make,model:v?.model};
 prompt=cleanQuery(prompt);
 const raw=JSON.stringify([task,scopeKey(),lang,car,prompt]);
 const digest=globalThis.crypto?.subtle&&!media?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).join('.') : null;
 const disk=digest&&['references','bulletins'].includes(task);
 const key=digest||raw;
 const valid=()=>vehicle===state.vehicle&&lang===prefs.lang&&epoch===cacheEpoch;
 const copy=value=>{
   if(!valid())throw Error(T('Selection changed. Try again.','La selección cambió. Inténtalo de nuevo.'));
   return JSON.parse(JSON.stringify(value));
 };
 if(!media){
   const found=recent.get(key)||(disk&&readLocal(CACHE,[]).find(r=>r.key===key));
   if(found?.expires>Date.now()){
     countUse(task,{hits:1});showToast(T('Reused a recent result','Resultado reutilizado'));return copy(found.value)
   }
   if(pending.has(key)){const value=await pending.get(key);countUse(task,{hits:1});return copy(value)}
 }
 const available=limits[kind]-usageToday()[kind];
 if(paused||navigator.onLine===false||!valid())throw Error(T('Online tools paused or offline.','Herramientas pausadas o sin conexión.'));
 if(available<1||cooldown[kind]>Date.now())throw Error(T('Request limit reached. Try later or use local tools.','Límite alcanzado. Inténtalo más tarde o usa herramientas locales.'));
 const reserved=1;
 countUse(task,{[kind]:reserved});
 const call=async()=>{
   let response;
   try{response=await fetch('/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,prompt,car,lang})})}
   catch{countUse(task,{[kind]:1-reserved});throw Error(T('Check your connection and try later.','Revisa tu conexión.'))}
   const meta=JSON.parse(response.headers?.get('X-CarSense-Usage')||'null');
   if(meta?.warning)showToast(T('Shared search allowance nearly used. Local tools still work.','Quedan pocas búsquedas. Las herramientas locales siguen disponibles.'));
   countUse(task,{[kind]:(meta?.[kind]??1)-reserved});
   if(response.status===429)cooldown[kind]=Date.now()+1000*(Number(response.headers?.get('Retry-After'))||90);
   const value=await response.json().catch(()=>null);
   if(!response.ok||!value)throw Error(value?.error||T('Service unavailable.','Servicio no disponible.'));
   if(!media&&valid()){
     const record={key,value,expires:Date.now()+(disk?86400000:900000)};
     if(recent.size>=24)recent.delete(recent.keys().next().value);
     recent.set(key,record);
     if(disk)putLocal(CACHE,[record,...readLocal(CACHE,[]).filter(r=>r.expires>Date.now()&&r.key!==key)].slice(0,24));
   }
   return value;
 };
 const wait=call();if(!media)pending.set(key,wait);
 try{return copy(await wait)}finally{if(!media)pending.delete(key)}
}

// Generic OBD-II meanings. The code identifies a monitor, not a failed part.
function builtIn(c){
 const bank=T('Bank ','Banco ')+(['P0430','P0174','P0175'].includes(c)?2:1);
 const clue=(en,sp,a,b,q,r)=>({meaning:T(en,sp),possible:T(a,b),question:T(q,r)});
 if(/^P03(0\d|1[012])$/.test(c)){
   const n=Number(c.slice(-2));
   return clue(n?'Misfire detected in cylinder '+n:'Random or multiple misfires detected',n?'Falla de combustión en el cilindro '+n:'Fallas de combustión aleatorias o múltiples',
    'Ignition, fuel delivery or compression could each cause a misfire.','Podría ser encendido, combustible o compresión.',
    'Which cylinders counted misfires and under what conditions?','¿Qué cilindros registraron fallas y en qué condiciones?')
 }
 if(['P0420','P0430'].includes(c))return clue(bank+' · The exhaust catalyst monitor measured lower efficiency than expected.',bank+' · El monitor del catalizador detectó eficiencia baja.',
 'Exhaust leaks, mixture problems or catalyst wear.','Fuga de escape, mezcla incorrecta o desgaste del catalizador.',
 'Were exhaust leaks, misfires and oxygen sensor readings checked before quoting a converter?','¿Se revisaron fugas, fallas de combustión y lecturas de oxígeno antes de cotizar un catalizador?');
 if(['P0171','P0172','P0174','P0175'].includes(c)){
  const lean=['P0171','P0174'].includes(c);
  return clue(bank+(lean?' · Mixture appears lean (too much air for the fuel).':' · Mixture appears rich (too much fuel for the air).'),bank+(lean?' · Mezcla pobre, con exceso de aire.':' · Mezcla rica, con exceso de combustible.'),
    'Air measurement or fuel delivery could affect the mixture.','Puede influir la medición del aire o el suministro de combustible.',
    'What do fuel corrections show at different engine speeds?','¿Cómo cambia la corrección de combustible con las revoluciones?')
 }
 const vapor={P0440:['System fault','Falla del sistema'],P0441:['Incorrect purge flow','Flujo de purga incorrecto'],P0442:['Small leak','Fuga pequeña'],P0446:['Vent control circuit','Circuito de ventilación'],P0449:['Vent valve circuit','Circuito de válvula de ventilación'],P0455:['Large leak indication','Indicación de fuga grande'],P0456:['Very small leak','Fuga muy pequeña']}[c];
 if(vapor)return clue('Fuel vapor control · '+vapor[0],'Control de vapores · '+vapor[1],
 'Sealing, valve operation or an electrical problem.','Sellado, funcionamiento de válvulas o un problema eléctrico.',
 'Which test distinguishes a vapor leak from a valve or wiring fault?','¿Qué prueba distingue una fuga de una falla de válvula o cableado?');
 if(['P0401','P0402'].includes(c))return clue('Exhaust gas recirculation flow is '+(c==='P0401'?'low':'high'),'Flujo de recirculación de escape '+(c==='P0401'?'bajo':'alto'),
 'Flow control or measurement.','Control o medición del flujo.','Does measured flow match the commanded flow?','¿El flujo medido coincide con el solicitado?');
 if(c==='P20EE')return clue('The SCR exhaust system measured low nitrogen oxide conversion on bank 1.','El sistema SCR detectó baja conversión de óxidos de nitrógeno en el banco 1.',
 'Fluid dosing, temperature, sensor readings or catalyst performance.','Dosificación, temperatura, lecturas de sensores o catalizador.',
 'How did you verify NOx readings and dosing before recommending parts?','¿Cómo verificaron las lecturas de NOx y la dosificación antes de recomendar piezas?');
 if(c==='P0700')return clue('The transmission controller reported a problem.','El controlador de transmisión informó de un problema.',
 'A more specific code may be stored in the transmission module.','Puede haber un código más específico en el módulo.',
 'Can you read the transmission module and show me the underlying codes?','¿Pueden leer el módulo de transmisión y mostrarme sus códigos?');
 if(c==='P0562')return clue('The vehicle recorded low system voltage.','Se registró voltaje bajo.',
 'Battery condition, charging or connections.','Batería, carga o conexiones.',
 'What did the battery and charging tests show?','¿Qué mostraron las pruebas de batería y carga?');
 if(['P0117','P0118','P0128'].includes(c))return clue(c==='P0128'?'Coolant stayed cooler than expected.':'Coolant sensor signal is '+(c==='P0117'?'low.':'high.'),c==='P0128'?'Refrigerante más frío de lo esperado.':'Señal del sensor de refrigerante '+(c==='P0117'?'baja.':'alta.'),
 'Temperature measurement or cooling system operation.','Medición de temperatura o sistema de enfriamiento.',
 'How did you verify actual temperature against the sensor reading?','¿Cómo compararon la temperatura real con la lectura del sensor?');
 if(c==='P0101')return clue('The airflow reading is outside the expected range.','La lectura del flujo de aire está fuera de rango.',
 'Intake airflow or sensor signal.','Flujo de admisión o señal del sensor.',
 'How did you rule out intake leaks or restrictions?','¿Cómo descartaron fugas u obstrucciones en la admisión?');
  return extraCode(c);
}
function reportBanner(data,saved){
 const risk=saved&&data.context?riskLevel(data.context,'',''):'unknown';
 if(risk!=='unknown')return renderUrgencyBanner('stop',emergencyText(risk));
 return renderUrgencyBanner(data.urgency,data.urgencySummary);
}
function explainCodes(codes){
 const clues=codes.map(c=>licensedEntry(state.vehicle,c)?.guide||builtIn(c)), unknown=clues.some(v=>!v);

 countUse('codes',{local:1});
 const entries=clues.filter(Boolean);
 const each=codes.map((code,i)=>({code,meaning:clues[i]?.meaning||T('Outside the built-in list. Verify with the manufacturer.','Fuera de la lista. Confirma con el fabricante.')}));
 const unique=key=>[...new Set(entries.map(x=>x[key]))];
 return {local:true,title:T('General OBD-II code guide','Guía de códigos local'),urgency:'soon',
 urgencySummary:T('Arrange a professional check promptly. A code alone cannot establish safety. For a flashing light, smoke, fuel odor, overheating, brake or steering trouble, stop safely and call for help.','Pide una revisión profesional pronto. El código no determina la seguridad. Si hay luz intermitente, humo, olor a combustible, sobrecalentamiento o problemas de frenos o dirección, detente de forma segura y pide ayuda.'),
 plainEnglish:each.length===1?each[0].meaning:T('Here is what each monitor reported.','Esto registró cada monitor.'),
 combinedRootCause:T('These may be separate issues. Ask which code appeared first and whether they occurred together.','Pueden ser problemas distintos. Pregunta cuál apareció primero y si ocurrieron juntos.'),
 codeBreakdowns:each,commonCauses:entries.length?unique('possible'):[T('The manufacturer’s code definition is needed.','Hace falta la definición del fabricante.')],
 safeQuickChecks:[T('While parked, save the scanner screen and note any warning lights. Leave the codes stored for the technician.','Con el auto estacionado, guarda la pantalla del escáner y anota los testigos. Conserva los códigos para el técnico.')],
 shopQuestions:[...unique('question'),...(unknown?[T('What does the factory service information say for these codes?','¿Qué dice la información del fabricante sobre estos códigos?')]:[])]};
}
async function symptomGuide(prompt){
 const level=riskLevel(prompt.split('Category:').slice(1).join(' '),state.selectedCategory,el('symptom-risk')?.value,state.selectedCategory==='Warning Light'&&interview[0]?.i===1);
 const urgent=level!=='unknown';


 countUse('symptoms',{local:1});
 return {local:true,summaryTitle:T('Your observations','Tus observaciones'),urgency:urgent?'stop':'soon',
 urgencySummary:urgent?emergencyText(level):T('The risk is unknown. If unsure, stop safely and seek professional help.','El riesgo es desconocido. Ante la duda detente en un lugar seguro y pide ayuda.'),
  likelyCauses:[{cause:T('What to look up','Qué consultar'),explanation:symptomTopic()}],
 safeChecks:[T('Only once safe, note when it started and any warning lights. Do not recreate the problem.','Cuando estés a salvo, anota cuándo empezó y los testigos. No reproduzcas la falla.')],
  advisorScript:""};
}
function symptomTopic(){
 const topics={
  'No Start':['Starting the engine, key recognition and starting messages','Arranque, reconocimiento de llave y avisos de arranque'],
  'Strange Noise':['Warning chimes, unusual noises and the system in use when it happened','Alertas sonoras, ruidos y sistema en uso'],
  'Fluid Leak':['Fluid warnings and roadside assistance','Avisos de líquidos y asistencia en carretera'],
  'Warning Light':['Instrument cluster, indicators and warning messages','Tablero, indicadores y mensajes de advertencia'],
  'Vibration':['Tires, wheels and vibration','Neumáticos, ruedas y vibración'],
  'Brakes':['Brake warnings and roadside assistance','Alertas de frenos y asistencia'],
  'Steering':['Steering warnings and roadside assistance','Alertas de dirección y asistencia'],
  'Smoke or Smell':['Emergencies and roadside assistance','Emergencias y asistencia'],
  'Overheating':['Engine temperature warnings','Avisos de temperatura del motor'],
  'Electrical':['Battery and charging warnings','Avisos de batería y carga'],
  'Shifting':['Transmission messages','Avisos de transmisión'],
  'Power Loss':['Reduced power warnings','Avisos de potencia reducida']
 };
 const t=topics[state.selectedCategory]||['Warning messages and roadside assistance','Mensajes de advertencia y asistencia'];
 return T('In your manual, look for these topics. ','Busca estos temas en tu manual. ')+T(...t)+'.';
}
function receiptOnly(pic){return pic.kind==='receipt'||/^(Receipt|Recibo)\s*·/i.test(pic.label)}

    // =========================================================================
    // VEHICLE, GARAGE & POWERTRAIN HELPERS
    // =========================================================================
    function formatMileage(mileage) {
      const n = parseInt(String(mileage || "").replace(/[^0-9]/g, ""), 10);
      return Number.isFinite(n) && n > 0 ? `${n.toLocaleString()} mi` : "";
    }

    function getVehicleString(veh = state.vehicle) {
      if (!veh) return "";
      const base = [veh.year, veh.make, veh.model].filter(Boolean).join(" ");
      const extras = [veh.trim, veh.engine].filter(Boolean).join(" • ");
      return extras ? `${base} (${extras})` : base;
    }

    function getVehiclePromptContext() {
      if (!state.vehicle) return "Not specified";
      const parts = [];
      const ymm = [state.vehicle.year, state.vehicle.make, state.vehicle.model].filter(Boolean).join(" ");
      if (ymm) parts.push(`Vehicle: ${ymm}`);
      if (state.vehicle.trim) parts.push(`Trim: ${state.vehicle.trim}`);
      if (state.vehicle.engine) parts.push(`Engine: ${state.vehicle.engine}`);
      if (state.vehicle.drivetrain) parts.push(`Drivetrain: ${state.vehicle.drivetrain}`);
      if (state.vehicle.mileage) parts.push(`Current Mileage: ${Number(state.vehicle.mileage).toLocaleString()} miles`);

      return parts.join(" | ");
    }

    function getVehiclePowertrainType(veh = state.vehicle) {
      if (!veh) return "unknown";
      const eng = (veh.engine || "").toLowerCase();
      const model = (veh.model || "").toLowerCase();
      if (/\b(diesel|power\s*stroke|duramax|cummins|ecodiesel|tdi|bluetec|def)\b/i.test(eng)) {
        return "diesel";
      }
      if (/\b(electric|bev|ev)\b/i.test(eng) || /\b(model\s*[3sxy]|leaf|bolt|ioniq\s*[56]|mach-e|lightning|rivian|lucid)\b/i.test(model)) {
        return "electric";
      }
      if (eng) return "gas";
      return "unknown";
    }

    function loadGarageState() {
      try {
        const rawGarage = localStorage.getItem(STORAGE_KEYS.GARAGE);
        if (rawGarage) {
          const parsed = JSON.parse(rawGarage);
          state.garage = Array.isArray(parsed.garage) ? parsed.garage.filter(v => typeof v?.id === 'string') : [];
          state.activeVehicleId = parsed.activeVehicleId || null;
          state.vehicle = state.garage.find(v => v.id === state.activeVehicleId) || null;
          if (state.vehicle) state.activeVehicleId = state.vehicle.id;
          return;
        }
        const legacy = localStorage.getItem(STORAGE_KEYS.VEHICLE);
        if (legacy) {
          const v = JSON.parse(legacy);
          if (v && (v.year || v.make || v.model)) {
            v.id = v.id || `veh_${Date.now()}`;
            state.garage = [v];
            state.activeVehicleId = v.id;
            state.vehicle = v;
            saveGarageState();
          }
        }
      } catch {
        state.garage = [];
        state.vehicle = null;
        state.activeVehicleId = null;
      }
    }

    function persistVehicle(vehData) {
      if(!state.editingNewVehicle&&state.vehicle){
        const old=state.vehicle,changed=['make','model','year'].some(k=>String(old[k]).toLowerCase()!==String(vehData[k]).toLowerCase())||(old.vin&&vehData.vin&&old.vin!==vehData.vin);
        if(changed)state.editingNewVehicle=true;
      }
      const id = (!state.editingNewVehicle && state.activeVehicleId)
        ? state.activeVehicleId
        : `veh_${Date.now()}`;
      const record = { ...vehData, id };
      const idx = state.garage.findIndex(v => v.id === id);
      if (idx >= 0) {
        state.garage[idx] = record;
      } else {
        state.garage.unshift(record);
      }
      state.activeVehicleId = id;
      state.vehicle = record;
      state.editingNewVehicle = false;
      if(!saveGarageState())return;
      updateVehicleUI();
      return true;
    }

    let displayedVehicle = null;
    function updateVehicleUI() {
      if (displayedVehicle !== state.vehicle) {
        displayedVehicle = state.vehicle;
        resetCase();
        updateSavedCountBadge(); renderSavedList();
        for (const id of ["specs-result","tsbs-result","recalls-result","shop-results","code-result","symptom-result"]) {
          document.getElementById(id).replaceChildren();
        }
        document.getElementById("log-entry-form").reset();
        syncLogDate();
        document.getElementById("log-oem-status").classList.add("hidden");
        document.getElementById("shop-issue-input").value = "";
        state.lastCodeResult = state.lastSymptomResult = null;
      }
      const label = document.getElementById("vehicle-label");
      const sublabel = document.getElementById("vehicle-sublabel");
      const vinBadge = document.getElementById("vehicle-vin-badge");
      const garageBadge = document.getElementById("garage-count-badge");
      const editBtn = document.getElementById("vehicle-edit-btn");
      const clearBtn = document.getElementById("vehicle-clear-btn");

      const vehStr = getVehicleString();
      if (vehStr) {
        label.textContent = vehStr;
        const mileageStr = formatMileage(state.vehicle.mileage);
        const subParts = [state.vehicle.drivetrain, mileageStr].filter(Boolean);
        sublabel.textContent = subParts.length
          ? `${subParts.join(" • ")} • Guidance for this vehicle`
          : "Guidance for this vehicle";
        editBtn.textContent = state.garage.length > 1 ? "Switch" : "Edit";
        clearBtn.classList.remove("hidden");
        vinBadge.classList.toggle("hidden", !state.vehicle.vin);
        garageBadge.classList.toggle("hidden", state.garage.length <= 1);
        if (state.garage.length > 1) {
          garageBadge.textContent = `${state.garage.length} Cars`;
        }
      } else {
        label.textContent = "No vehicle set (optional)";
        sublabel.textContent = "Tap to decode VIN or pick Year, Make, Model & Engine";
        editBtn.textContent = "Set Up";
        clearBtn.classList.add("hidden");
        vinBadge.classList.add("hidden");
        garageBadge.classList.toggle("hidden", state.garage.length === 0);
        if (state.garage.length > 0) {
          garageBadge.textContent = `${state.garage.length} Saved`;
        }
      }

      // Hide diesel-only P20EE chip when a non-diesel vehicle is active
      const p20eeChip = document.getElementById("chip-p20ee");
      if (p20eeChip) {
        const pt = getVehiclePowertrainType();
        p20eeChip.classList.toggle("hidden", pt === "gas" || pt === "electric");
      }

      syncServiceTabState();
      renderDashLights(); refreshExtras();
    }

    function clearVehicle() {
      state.vehicle = null;
      state.activeVehicleId = null;
      state.editingNewVehicle = false;
      if(!saveGarageState())return;

      // 1. Reset Codes tab
      state.pendingCodes = [];
      state.lastCodeResult = null;
      const obdInput = document.getElementById("obd-input");
      if (obdInput) obdInput.value = "";
      renderQueuedCodes();
      const codeResult = document.getElementById("code-result");
      if (codeResult) { codeResult.innerHTML = ""; codeResult.classList.add("hidden"); }
      const codeError = document.getElementById("code-error");
      if (codeError) codeError.classList.add("hidden");

      // 2. Reset Symptoms tab
      state.selectedCategory = null;
      state.selectedFluidColor = null;
      state.selectedTimings = new Set();
      state.lastSymptomResult = null;
      const symptomNotes = document.getElementById("symptom-notes");
      if (symptomNotes) symptomNotes.value = "";
      renderSymptomControls();
      const symptomResult = document.getElementById("symptom-result");
      if (symptomResult) { symptomResult.innerHTML = ""; symptomResult.classList.add("hidden"); }
      const symptomError = document.getElementById("symptom-error");
      if (symptomError) symptomError.classList.add("hidden");

      // 3. Reset Lights tab
      state.lightFilter = "all";
      state.selectedLightId = null;
      filterDashLights("all");

      // 4. Reset Specs & TSBs tab
      ["recalls-result", "tsbs-result", "specs-result"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = "";
      });
      const tsbFilter = document.getElementById("tsb-filter-input");
      if (tsbFilter) tsbFilter.value = "";

      // 5. Close modals, refresh UI, return to home tab
      closeVehicleModal();
      closeModal();
      closeHandoffModal();
      closeShopFinderModal();
      updateVehicleUI();
      switchTab("code");
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast("Vehicle cleared — back to home screen");
    }

    // =========================================================================
    // VEHICLE SETUP MODAL (GARAGE + VIN DECODER + MANUAL ENTRY)
    // =========================================================================
    function openVehicleModal(defaultTab = "vin") {
      state.editingNewVehicle = false;
      renderGarageList();
      prefillVehicleModalFields(state.vehicle);
      switchVehicleTab(defaultTab);
      document.getElementById("vehicle-modal").classList.remove("hidden");
    }

    function closeVehicleModal() {
      const m = document.getElementById("vehicle-modal");
      if (m) m.classList.add("hidden");
    }

    function switchVehicleTab(tab) {
      const vinPanel = document.getElementById("vtab-vin");
      const manualPanel = document.getElementById("vtab-manual");
      const vinBtn = document.getElementById("vtab-btn-vin");
      const manualBtn = document.getElementById("vtab-btn-manual");

      const isVin = tab === "vin";
      vinPanel.classList.toggle("hidden", !isVin);
      manualPanel.classList.toggle("hidden", isVin);

      vinBtn.className = isVin
        ? "py-2 rounded-lg text-xs font-bold transition bg-white text-slate-900 shadow-xs"
        : "py-2 rounded-lg text-xs font-bold transition text-slate-500 hover:text-slate-800";
      manualBtn.className = !isVin
        ? "py-2 rounded-lg text-xs font-bold transition bg-white text-slate-900 shadow-xs"
        : "py-2 rounded-lg text-xs font-bold transition text-slate-500 hover:text-slate-800";
    }

    function renderGarageList() {
      const section = document.getElementById("garage-section");
      const list = document.getElementById("garage-list");
      if (!section || !list) return;

      if (!state.garage.length) {
        section.classList.add("hidden");
        return;
      }

      section.classList.remove("hidden");
      list.innerHTML = state.garage.map(v => {
        const isActive = v.id === state.activeVehicleId && !state.editingNewVehicle;
        const title = [v.year, v.make, v.model].filter(Boolean).join(" ") || "Unnamed Vehicle";
        const mileageStr = formatMileage(v.mileage);
        const sub = [v.trim, v.engine, mileageStr].filter(Boolean).join(" • ") || (v.vin ? `VIN: ${v.vin}` : "No engine set");
        return `
          <div data-record="${escapeHtml(v.id)}" onclick="selectGarageVehicle(this.dataset.record)" class="flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
            isActive ? "bg-white border-sky-400 shadow-xs ring-1 ring-sky-400/30" : "bg-white/70 border-slate-200 hover:bg-white"
          }">
            <div class="min-w-0 flex items-center gap-2">
              <span class="w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${isActive ? "bg-sky-500 text-white" : "border border-slate-300"}">
                ${isActive ? `<svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/></svg>` : ""}
              </span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(title)}</p>
                <p class="text-[10px] text-slate-500 truncate">${escapeHtml(sub)}</p>
              </div>
            </div>
            <button type="button" data-record="${escapeHtml(v.id)}" onclick="event.stopPropagation(); removeGarageVehicle(this.dataset.record)" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0" title="Remove from garage">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
        `;
      }).join("");
    }

    function selectGarageVehicle(id) {
      state.editingNewVehicle = false;
      state.activeVehicleId = id;
      state.vehicle = state.garage.find(v => v.id === id) || null;
      if(!saveGarageState())return;
      updateVehicleUI();
      renderGarageList();
      prefillVehicleModalFields(state.vehicle);
      showToast(`Switched to ${[state.vehicle?.year, state.vehicle?.make, state.vehicle?.model].filter(Boolean).join(" ")}`);
    }

    function startAddingNewVehicle() {
      state.editingNewVehicle = true;
      prefillVehicleModalFields(null);
      renderGarageList();
      showToast("Enter details for your new vehicle");
    }

    function prefillVehicleModalFields(veh) {
      document.getElementById("veh-year").value = veh?.year || "";
      document.getElementById("veh-make").value = veh?.make || "";
      document.getElementById("veh-model").value = veh?.model || "";
      document.getElementById("veh-mileage").value = veh?.mileage || "";
      document.getElementById("dec-mileage").value = veh?.mileage || "";
      document.getElementById("vin-input").value = veh?.vin || "";
      document.getElementById("vin-counter").textContent = `${(veh?.vin || "").length}/17`;
      document.getElementById("vin-decoded-box").classList.add("hidden");
      document.getElementById("vin-error").classList.add("hidden");
      if (veh) {
        checkBuiltInPresetMatch(veh.trim || "", veh.engine || "");
      } else {
        populateSpecSelect("veh-trim-select", "veh-trim-custom", [], "");
        populateSpecSelect("veh-engine-select", "veh-engine-custom", [], "");
      }
    }

    function handleVinInput(el) {
      el.value = el.value.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, "").slice(0, 17);
      const counter = document.getElementById("vin-counter");
      if (counter) {
        counter.textContent = `${el.value.length}/17`;
        counter.className = el.value.length === 17
          ? "text-[11px] font-bold text-emerald-600"
          : "text-[11px] font-bold text-slate-400";
      }
    }

    function toggleVinHelp() {
      const body = document.getElementById("vin-help-body");
      const chev = document.getElementById("vin-help-chevron");
      body.classList.toggle("hidden");
      chev.classList.toggle("rotate-180");
    }

    function trySampleVin() {
      const input = document.getElementById("vin-input");
      input.value = "1FT8W2BT5RED12345";
      handleVinInput(input);
      decodeVin();
    }

    function formatTitleCase(str) {
      if (!str) return "";
      if (/^[A-Z0-9-]+$/.test(str) && str.length <= 5) return str;
      return str.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    }

    async function decodeVin() {
      const vin = document.getElementById("vin-input").value.trim().toUpperCase();
      const loading = document.getElementById("vin-loading");
      const errBox = document.getElementById("vin-error");
      const errMsg = document.getElementById("vin-error-msg");
      const decodedBox = document.getElementById("vin-decoded-box");
      const btn = document.getElementById("decode-vin-btn");

      errBox.classList.add("hidden");
      decodedBox.classList.add("hidden");

      if (vin.length !== 17) {
        errMsg.textContent = "A valid VIN must be exactly 17 characters (no I, O, or Q).";
        errBox.classList.remove("hidden");
        return;
      }

      loading.classList.remove("hidden");
      btn.disabled = true;
      btn.classList.add("opacity-60");

      try {
        const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`);
        if (!res.ok) throw new Error(`NHTSA returned ${res.status}`);
        const json = await res.json();
        const r = json?.Results?.[0];
        if (!r || (!r.Make && !r.Model && !r.ModelYear)) {
          throw new Error("No vehicle data found for that VIN. Double-check the characters.");
        }

        const disp = r.DisplacementL ? `${parseFloat(r.DisplacementL).toFixed(1)}L` : "";
        const cyl = r.EngineCylinders ? `${r.EngineCylinders}-Cyl` : "";
        const fuel = r.FuelTypePrimary && r.FuelTypePrimary !== "Not Applicable" ? r.FuelTypePrimary : "";
        const engineStr = [disp, cyl, r.EngineModel, fuel].filter(Boolean).join(" ").trim();

        document.getElementById("dec-year").value = r.ModelYear || "";
        document.getElementById("dec-make").value = formatTitleCase(r.Make || "");
        document.getElementById("dec-model").value = r.Model || "";
        document.getElementById("dec-trim").value = r.Trim || r.Series || "";
        document.getElementById("dec-drive").value = r.DriveType || "";
        document.getElementById("dec-engine").value = engineStr;

        decodedBox.classList.remove("hidden");
      } catch (err) {
        errMsg.textContent = err.message || "Could not reach NHTSA VIN decoder.";
        errBox.classList.remove("hidden");
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    function saveDecodedVehicle() {
      const year = document.getElementById("dec-year").value.trim();
      const make = document.getElementById("dec-make").value.trim();
      const model = document.getElementById("dec-model").value.trim();
      const trim = document.getElementById("dec-trim").value.trim();
      const drivetrain = document.getElementById("dec-drive").value.trim();
      const engine = document.getElementById("dec-engine").value.trim();
      const mileage = document.getElementById("dec-mileage").value.trim();
      const vin = document.getElementById("vin-input").value.trim().toUpperCase();

      if (!year && !make && !model) {
        showToast("Please decode or enter a vehicle first");
        return;
      }

      if(!persistVehicle({ year, make, model, trim, engine, drivetrain, mileage, vin }))return;
      closeVehicleModal();
      showToast("Vehicle saved from VIN!");
    }

    function applyVehiclePreset(presetKey) {
      const p = VEHICLE_PRESETS[presetKey];
      if (!p) return;
      if (state.vehicle && !state.editingNewVehicle && (state.vehicle.model !== p.model || state.vehicle.year !== p.year)) {
        startAddingNewVehicle();
      }
      document.getElementById("veh-year").value = p.year;
      document.getElementById("veh-make").value = p.make;
      document.getElementById("veh-model").value = p.model;
      populateSpecSelect("veh-trim-select", "veh-trim-custom", p.trims, "");
      populateSpecSelect("veh-engine-select", "veh-engine-custom", p.engines, "");
      showSpecsStatus(`${presetKey} · Confirm trim and engine on your vehicle label or build sheet.`, "success");
    }

    function checkBuiltInPresetMatch(selectedTrim = "", selectedEngine = "") {
      const y = document.getElementById("veh-year").value.trim();
      const mk = document.getElementById("veh-make").value.trim().toLowerCase();
      const md = document.getElementById("veh-model").value.trim().toLowerCase();

      const match = Object.values(VEHICLE_PRESETS).find(p =>
        p.year === y &&
        (p.make.toLowerCase() === mk || (p.make === "Chevrolet" && mk === "chevy")) &&
        p.model.toLowerCase() === md
      );

      if (match) {
        populateSpecSelect("veh-trim-select", "veh-trim-custom", match.trims, selectedTrim);
        populateSpecSelect("veh-engine-select", "veh-engine-custom", match.engines, selectedEngine);
      } else {
        populateSpecSelect("veh-trim-select", "veh-trim-custom", selectedTrim ? [selectedTrim] : [], selectedTrim);
        populateSpecSelect("veh-engine-select", "veh-engine-custom", selectedEngine ? [selectedEngine] : [], selectedEngine);
      }
    }

    function populateSpecSelect(selectId, customInputId, options, selectedVal) {
      const sel = document.getElementById(selectId);
      const custom = document.getElementById(customInputId);
      if (!sel || !custom) return;

      const unique = Array.from(new Set(options.filter(Boolean)));
      sel.innerHTML = `<option value="">Not Sure / Skip</option>` +
        unique.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join("") +
        `<option value="__custom__">Custom...</option>`;

      if (selectedVal && unique.includes(selectedVal)) {
        sel.value = selectedVal;
        custom.classList.add("hidden");
        custom.value = "";
      } else if (selectedVal) {
        sel.value = "__custom__";
        custom.classList.remove("hidden");
        custom.value = selectedVal;
      } else {
        sel.value = "";
        custom.classList.add("hidden");
        custom.value = "";
      }
    }

    function handleSpecSelectChange(kind) {
      const sel = document.getElementById(`veh-${kind}-select`);
      const custom = document.getElementById(`veh-${kind}-custom`);
      if (sel.value === "__custom__") {
        custom.classList.remove("hidden");
        custom.focus();
      } else {
        custom.classList.add("hidden");
      }
    }

    function showSpecsStatus(msg, tone = "info") {
      const el = document.getElementById("specs-status");
      if (!el) return;
      el.textContent = msg;
      el.className = "text-[11px] font-medium text-center px-2 py-1.5 rounded-lg " + (
        tone === "error" ? "bg-rose-50 text-rose-700" :
        tone === "success" ? "bg-emerald-50 text-emerald-700" :
        "bg-sky-50 text-sky-700"
      );
      el.classList.remove("hidden");
    }

    async function autoLoadTrimsAndEngines() {
      const year = document.getElementById("veh-year").value.trim();
      const make = document.getElementById("veh-make").value.trim();
      const model = document.getElementById("veh-model").value.trim();
      if (!year || !make || !model) {
        showSpecsStatus("Enter Year, Make, and Model first.", "error");
        return;
      }

      const box=el('specs-status');box.classList.remove('hidden');
      await showLiterature(box,{year,make,model});
    }

    function saveManualVehicle() {
      const year = document.getElementById("veh-year").value.trim();
      const make = document.getElementById("veh-make").value.trim();
      const model = document.getElementById("veh-model").value.trim();
      const mileage = document.getElementById("veh-mileage").value.trim();

      const trimSel = document.getElementById("veh-trim-select").value;
      const trim = trimSel === "__custom__" ? document.getElementById("veh-trim-custom").value.trim() : trimSel;

      const engSel = document.getElementById("veh-engine-select").value;
      const engine = engSel === "__custom__" ? document.getElementById("veh-engine-custom").value.trim() : engSel;

      if (!year && !make && !model) {
        clearVehicle();
        closeVehicleModal();
        return;
      }

      const old = state.vehicle;
      const same = !state.editingNewVehicle && old && old.year === year && old.make === make && old.model === model;
      if(!persistVehicle({ year, make, model, trim, engine, mileage,
        drivetrain: same ? old.drivetrain : "", vin: same ? old.vin : "" }))return;
      closeVehicleModal();
      showToast("Vehicle saved!");
    }

    // =========================================================================
    // SHARED UI RENDERER: URGENCY BANNER
    // =========================================================================
    function renderUrgencyBanner(urgency, summaryText) {
      const u = (urgency || "soon").toLowerCase();
      if (u === "stop") {
        return `
          <div class="rounded-2xl p-4 bg-rose-600 text-white shadow-sm space-y-1">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>
              <span class="text-xs font-extrabold uppercase tracking-wider">${T("Stop safely • Get help","Detente con seguridad • Pide ayuda")}</span>
            </div>
            <p class="text-xs text-rose-50 leading-relaxed">${escapeHtml(summaryText || "Stop driving safely as soon as possible to prevent damage or injury.")}</p>
          </div>
        `;
      }
      if (u === "safe") {
        return `
          <div class="rounded-2xl p-4 bg-emerald-600 text-white shadow-sm space-y-1">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-200"></span>
              <span class="text-xs font-extrabold uppercase tracking-wider">Lower urgency • Verify before driving</span>
            </div>
            <p class="text-xs text-emerald-50 leading-relaxed">${escapeHtml(summaryText || "Ask a qualified technician to assess the vehicle.")}</p>
          </div>
        `;
      }
      return `
        <div class="rounded-2xl p-4 bg-amber-500 text-slate-950 shadow-sm space-y-1">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-slate-900"></span>
            <span class="text-xs font-extrabold uppercase tracking-wider">${T("Safety unknown • Request an inspection","Seguridad sin confirmar • Pide revisión")}</span>
          </div>
          <p class="text-xs text-amber-950 leading-relaxed">${escapeHtml(summaryText || "Request an inspection. Driving safety cannot be determined here.")}</p>
        </div>
      `;
    }

    // =========================================================================
    // TAB 1: OBD-II MULTI-CODE TRANSLATOR
    // =========================================================================
    function parseCodesFromText(raw) {
      return raw
        .toUpperCase()
        .split(/[\s,+]+/)
        .map(s => s.trim())
        .filter(s => /^[PBCU][0-9A-F]{4}$/.test(s));
    }

    function addCodeFromInput() {
      const input = document.getElementById("obd-input");
      const found = parseCodesFromText(input.value);
      if (!found.length) {
        showToast("Type a 5-character code like P0420 first");
        return;
      }
      for (const c of found) {
        if (!state.pendingCodes.includes(c)) state.pendingCodes.push(c);
      }
      input.value = "";
      renderQueuedCodes();
    }

    function removePendingCode(code) {
      state.pendingCodes = state.pendingCodes.filter(c => c !== code);
      renderQueuedCodes();
    }

    function renderQueuedCodes() {
      const wrap = document.getElementById("queued-codes-wrap");
      const btnLabel = document.getElementById("translate-btn-label");
      if (!wrap) return;

      if (!state.pendingCodes.length) {
        wrap.classList.add("hidden");
        wrap.classList.remove("flex");
        wrap.innerHTML = "";
        if (btnLabel) btnLabel.textContent = "Translate Code";
        return;
      }

      wrap.classList.remove("hidden");
      wrap.classList.add("flex");
      wrap.innerHTML = state.pendingCodes.map(c => `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
          ${escapeHtml(c)}
          <button type="button" onclick="removePendingCode('${escapeHtml(c)}')" class="text-slate-400 hover:text-rose-300 ml-0.5">&times;</button>
        </span>
      `).join("");
      if (btnLabel) {
        btnLabel.textContent = state.pendingCodes.length > 1
          ? `Translate ${state.pendingCodes.length} Codes Together`
          : `Translate ${state.pendingCodes[0]}`;
      }
    }

    function quickCode(code) {
      state.pendingCodes = [];
      renderQueuedCodes();
      document.getElementById("obd-input").value = code;
      handleCodeLookup(new Event("submit"));
    }

    function quickMultiCode(codes) {
      state.pendingCodes = [...codes];
      document.getElementById("obd-input").value = "";
      renderQueuedCodes();
      handleCodeLookup(new Event("submit"));
    }

    async function handleCodeLookup(e) {
      e.preventDefault();
      const input = document.getElementById("obd-input");
      const typed = parseCodesFromText(input.value);
      const codes = Array.from(new Set([...state.pendingCodes, ...typed]));

      const errBox = document.getElementById("code-error");
      const errMsg = document.getElementById("code-error-msg");
      const loading = document.getElementById("code-loading");
      const resultEl = document.getElementById("code-result");
      const btn = document.getElementById("translate-btn");

      errBox.classList.add("hidden");
      resultEl.classList.add("hidden");

      if (!codes.length) {
        errMsg.textContent = "Please enter a valid 5-character OBD-II code like P0420, P0300, or P0171.";
        errBox.classList.remove("hidden");
        return;
      }

      loading.classList.remove("hidden");
      btn.disabled = true;
      btn.classList.add("opacity-60");

      try {
        const level=requireSafety('code');if(!level)return;
        const requestedFor=scopeKey();const data = explainCodes(codes);if(requestedFor!==scopeKey())return;
        if(level!=='unknown'){data.urgency='stop';data.urgencySummary=emergencyText(level);data.safeQuickChecks=[T('Skip DIY checks and get help first.','Evita las pruebas y pide ayuda primero.')]}
        data.codes = codes;
        state.lastCodeResult = data;
        resultEl.innerHTML = buildCodeResultHTML(data, false);
        resultEl.classList.remove("hidden");
        if(data.urgency==='stop')resultEl.scrollIntoView({block:'start'});
      } catch (err) {
        errMsg.textContent = err.message || "Network error while translating code.";
        errBox.classList.remove("hidden");
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    function buildCodeResultHTML(data, isSavedView = false) {
      const codeList = data.codes || [];
      const primaryCode = codeList[0] || "OBD-II";
      return `
        ${reportBanner(data,isSavedView)}${isSavedView?(!data.local?note(T("Earlier saved report. Verify it with the manufacturer.","Informe anterior. Verifica con el fabricante.")):""):sourceBox()}${adviceBox(data,isSavedView)}${monitorReferences(codeList)}

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex flex-wrap gap-1 mb-1">
                ${codeList.map(c => `<span class="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">${escapeHtml(c)}</span>`).join("")}
              </div>
              <h3 class="text-sm font-extrabold text-slate-900">${escapeHtml(data.title || "Code overview")}</h3>
            </div>
            ${!isSavedView ? `
              <button type="button" onclick="saveLastCodeReport()" class="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold shrink-0 transition">
                Save
              </button>
            ` : ""}
          </div>

          <h4 class="text-xs font-bold">What this could mean</h4><p class="text-xs text-slate-700 leading-relaxed">${escapeHtml(data.plainEnglish || "")}</p>

          ${data.combinedRootCause && codeList.length > 1 ? `
            <div class="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-1">
              <p class="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">How these codes might relate</p>
              <p class="text-xs text-sky-950 leading-relaxed">${escapeHtml(data.combinedRootCause)}</p>
            </div>
          ` : ""}

          ${data.codeBreakdowns?.length > 1 ? `
            <div class="space-y-1.5">
              <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Individual Code Breakdown</h4>
              ${data.codeBreakdowns.map(b => `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <span class="font-mono font-bold text-slate-900">${escapeHtml(b.code)}:</span>
                  <span class="text-slate-600">${escapeHtml(b.meaning)}</span>
                </div>
              `).join("")}
            </div>
          ` : ""}

          <div class="space-y-1.5">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Possibilities to explore</h4>
            <ul class="space-y-1.5">
              ${(data.commonCauses || []).map(c => `
                <li class="flex items-start gap-2 text-xs text-slate-700">
                  <span class="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0"></span>
                  <span>${escapeHtml(c)}</span>
                </li>
              `).join("")}
            </ul>
          </div>

          <div class="space-y-1.5">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">What can I safely check?</h4>
            <ul class="space-y-1.5">
              ${(data.safeQuickChecks || []).map(c => `
                <li class="flex items-start gap-2 text-xs text-slate-700">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"></span>
                  <span>${escapeHtml(c)}</span>
                </li>
              `).join("")}
            </ul>
          </div>

          <div class="space-y-1.5">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Smart Questions for Your Shop</h4>
            <ul class="space-y-1.5">
              ${(data.shopQuestions || []).map(q => `
                <li class="flex items-start gap-2 text-xs text-slate-700">
                  <span class="text-sky-600 font-bold">?</span>
                  <span>${escapeHtml(q)}</span>
                </li>
              `).join("")}
            </ul>
          </div>

          ${!isSavedView ? `
            <div class="pt-2 border-t border-slate-100 space-y-2">
              <button type="button" data-arg="${escapeHtml(primaryCode)}" onclick="jumpToTsbsForCode(this.dataset.arg)" class="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-800 hover:text-sky-700 text-xs font-bold transition">
                Check Manufacturer Service bulletins for ${escapeHtml(primaryCode)} →
              </button>
              <button type="button" data-arg="${escapeHtml(codeList.join(", "))} diagnostic" onclick="openShopFinderModal(this.dataset.arg)" class="w-full py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition">
                Find a Repair Shop Near Me →
              </button>
            </div>
          ` : ""}
        </div>
      `;
    }

    function saveLastCodeReport() {
      if (!state.lastCodeResult) return;
      const d = state.lastCodeResult;
      const title = `${(d.codes || []).join(" + ")} — ${d.title || "Code Report"}`;
      state.savedReports.unshift({
        vehicleId: state.activeVehicleId,
        id: `rep_${Date.now()}`,
        type: "code",
        title,
        urgency: d.urgency || "soon",
        vehicle: getVehicleString() || "General Vehicle",
        date: new Date().toLocaleDateString(),
        data: d
      });
      if(!saveReportsToStorage())return;
      showToast("Saved to your reports!");
    }

    // =========================================================================
    // TAB 2: SYMPTOM TRIAGE & FLUID LEAK COLOR GUIDE
    // =========================================================================
    function renderSymptomControls() {
      const catGrid = document.getElementById("category-grid");
      const timingWrap = document.getElementById("timing-chips");
      if (!catGrid || !timingWrap) return;

      catGrid.innerHTML = SYMPTOM_CATEGORIES.map(c => {
        const active = state.selectedCategory === c.id;
        return `
          <button
            type="button"
            onclick="selectCategory('${escapeHtml(c.id)}')"
            class="flex items-center gap-2 p-3 rounded-xl border text-left transition ${
              active
                ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
            }"
          >
            <span class="${active ? "text-sky-400" : "text-slate-500"} shrink-0">${c.icon}</span>
            <span class="text-xs font-bold leading-tight">${escapeHtml(c.label)}</span>
          </button>
        `;
      }).join("");

      timingWrap.innerHTML = (state.selectedCategory==="No Start"?["Cold start","When warm","After parking","Intermittent","Constant"]:TIMING_OPTIONS).map(t => {
        const active = state.selectedTimings.has(t);
        return `
          <button
            type="button"
            onclick="toggleTiming('${escapeHtml(t)}')"
            class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              active
                ? "bg-sky-600 text-white border-sky-600"
                : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
            }"
          >
            ${escapeHtml(t)}
          </button>
        `;
      }).join("");

      renderFluidLeakGuide(); renderInterview();
    }

    function renderFluidLeakGuide() {
      const guide = document.getElementById("fluid-leak-guide");
      const grid = document.getElementById("fluid-swatch-grid");
      const info = document.getElementById("fluid-swatch-info");
      if (!guide || !grid || !info) return;

      if (state.selectedCategory !== "Fluid Leak") {
        guide.classList.add("hidden");
        state.selectedFluidColor = null;
        return;
      }

      guide.classList.remove("hidden");
      grid.innerHTML = FLUID_LEAK_COLORS.map(f => {
        const selected = state.selectedFluidColor === f.id;
        return `
          <button
            type="button"
            onclick="selectFluidColor('${f.id}')"
            class="flex items-center gap-2 p-2 rounded-xl border text-left transition ${
              selected
                ? "bg-white border-sky-500 ring-2 ring-sky-500/20 shadow-xs"
                : "bg-white/70 border-slate-200 hover:bg-white"
            }"
          >
            <span class="w-5 h-5 rounded-full border-2 shrink-0" style="${f.swatchStyle}"></span>
            <span class="text-[11px] font-bold text-slate-800 leading-tight">${escapeHtml(f.label)}</span>
          </button>
        `;
      }).join("");

      const chosen = FLUID_LEAK_COLORS.find(f => f.id === state.selectedFluidColor);
      if (!chosen) {
        info.classList.add("hidden");
        info.innerHTML = "";
        return;
      }

      const tone = chosen.urgency === "stop"
        ? "bg-rose-50 border-rose-200 text-rose-900"
        : chosen.urgency === "safe"
          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
          : "bg-amber-50 border-amber-200 text-amber-950";
      info.className = `rounded-xl p-2.5 border text-xs space-y-1 animate-fade-in ${tone}`;
      info.innerHTML = `
        <p class="font-bold">Possible fluid: ${escapeHtml(chosen.likelyFluid)}</p>
        <p class="text-[11px] leading-relaxed">${escapeHtml(chosen.note)}</p>
      `;
      info.classList.remove("hidden");
    }

    function selectFluidColor(colorId) {
      state.selectedFluidColor = state.selectedFluidColor === colorId ? null : colorId;
      renderFluidLeakGuide(); renderInterview();
    }

    function selectCategory(catId) { if(catId!==state.selectedCategory)requestAnimationFrame(()=>el("interview")?.scrollIntoView({block:"nearest",behavior:"smooth"}));
      interview=[];state.selectedTimings.clear();
      state.selectedCategory = state.selectedCategory === catId ? null : catId;
      if (state.selectedCategory !== "Fluid Leak") {
        state.selectedFluidColor = null;
      }
      renderSymptomControls();
    }

    function toggleTiming(t) {
      if (state.selectedTimings.has(t)) {
        state.selectedTimings.delete(t);
      } else {
        state.selectedTimings.add(t);
      }
      renderSymptomControls();
    }

    async function handleSymptomTriage(isFollowUp = false) {
      const notes = document.getElementById("symptom-notes").value.trim();
      const followUpInput = document.getElementById("symptom-followup-input");
      const guided=answersText();
      const followUpText=isFollowUp?[state.lastSymptomResult?.followups,followUpInput?.value.trim()].filter(Boolean).join(" · ").slice(-1800):"";

      const errBox = document.getElementById("symptom-error");
      const errMsg = document.getElementById("symptom-error-msg");
      const loading = document.getElementById("symptom-loading");
      const resultEl = document.getElementById("symptom-result");
      const btn = document.getElementById("triage-btn");

      errBox.classList.add("hidden");
      if (!state.selectedCategory && !notes && !followUpText) {
        errMsg.textContent = "Pick a symptom category or describe what you're noticing first.";
        errBox.classList.remove("hidden");
        return;
      }
      if(!requireSafety('symptom',[notes,guided,followUpText].join(' ')))return;

      loading.classList.remove("hidden");
      resultEl.classList.add("hidden");
      btn.disabled = true;
      btn.classList.add("opacity-60");

      const vehCtx = getVehiclePromptContext();
      const timings = Array.from(state.selectedTimings).join(", ") || "Not specified";
      const chosenFluid = FLUID_LEAK_COLORS.find(f => f.id === state.selectedFluidColor);
      const fluidLine = chosenFluid
        ? `\nFluid leak color observed: ${chosenFluid.label} (commonly ${chosenFluid.likelyFluid})`
        : "";

      const userPrompt = `Vehicle context: ${vehCtx}
Category: ${state.selectedCategory || "Not selected"}${fluidLine}
When it happens: ${timings}
Guided answers: ${guided}
Driver's description: ${notes || "None provided"}
${followUpText ? `Additional follow-up detail from driver: ${followUpText}` : ""}`;

      try {
        const requestedFor=scopeKey();const data = await symptomGuide(userPrompt);if(requestedFor!==scopeKey())return;
        data.context=[state.selectedCategory,chosenFluid?.label,notes,guided,timings==='Not specified'?'':timings,followUpText].filter(Boolean).join(" · ");data.advisorScript=[data.context,symptomTopic(),T("Can you check for relevant manufacturer service notices and explain what tests would confirm the issue?","¿Pueden revisar los boletines y explicar qué pruebas confirmarían la falla?")].filter(Boolean).join(" · ");
        data.followups=followUpText; state.lastSymptomResult = data;
        if(data.urgency==='stop')data.safeChecks=[T('Skip checks and get help first.','Evita las pruebas y pide ayuda primero.')];
        resultEl.innerHTML = buildSymptomResultHTML(data, false);
        resultEl.classList.remove("hidden");
        if(data.urgency==='stop')resultEl.scrollIntoView({block:'start'});
      } catch (err) {
        errMsg.textContent = err.message || "Could not complete symptom triage.";
        errBox.classList.remove("hidden");
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    function buildSymptomResultHTML(data, isSavedView = false) {
      const scriptId = isSavedView ? "saved-advisor-script" : "live-advisor-script";
      return `
        ${reportBanner(data,isSavedView)}${isSavedView?(!data.local?note(T("Earlier saved report. Verify it with the manufacturer.","Informe anterior. Verifica con el fabricante.")):""):sourceBox()}${adviceBox(data,isSavedView)}

        <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3.5">
          <div class="flex items-start justify-between gap-2">
            <h3 class="text-sm font-extrabold text-slate-900">${escapeHtml(data.summaryTitle || "Symptom Assessment")}</h3>
            ${!isSavedView ? `
              <button type="button" onclick="saveLastSymptomReport()" class="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold shrink-0 transition">
                Save
              </button>
            ` : ""}
          </div>

          <div class="space-y-2">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Where to look next</h4>
            ${(data.likelyCauses || []).map(item => `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-0.5">
                <p class="text-xs font-bold text-slate-900">${escapeHtml(item.cause)}</p>
                <p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(item.explanation)}</p>
              </div>
            `).join("")}
          </div>

          <div class="space-y-1.5">
            <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">What to observe while parked</h4>
            <ul class="space-y-1.5">
              ${(data.safeChecks || []).map(c => `
                <li class="flex items-start gap-2 text-xs text-slate-700">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"></span>
                  <span>${escapeHtml(c)}</span>
                </li>
              `).join("")}
            </ul>
          </div>
        </div>

        <div class="bg-slate-900 text-white rounded-2xl p-4 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-sky-400">What to tell the mechanic</h4>
            <button type="button" onclick="copyTextById('${scriptId}')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold transition">
              Copy
            </button>
          </div>
          <p id="${scriptId}" class="text-xs text-slate-200 leading-relaxed italic">"${escapeHtml(data.advisorScript || "")}"</p>
          ${!isSavedView ? `
            <button type="button" data-arg="${escapeHtml(data.summaryTitle || state.selectedCategory || "")}" onclick="openShopFinderModal(this.dataset.arg)" class="w-full mt-1 py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-300 text-xs font-bold transition">
              Find a Repair Shop Near Me →
            </button>
          ` : ""}
        </div>

        ${!isSavedView && data.urgency!=="stop" ? `
          <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 space-y-2">
            <label for="symptom-followup-input" class="block text-xs font-bold text-slate-700">Want to narrow this down?</label>
            <div class="flex gap-2">
              <input id="symptom-followup-input" type="text" placeholder="Add another clue (e.g. only when cold, steering shakes)..." class="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white" />
              <button type="button" onclick="handleSymptomTriage(true)" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shrink-0">Refine</button>
            </div>
          </div>
        ` : ""}
      `;
    }

    function saveLastSymptomReport() {
      if (!state.lastSymptomResult) return;
      const d = state.lastSymptomResult;
      state.savedReports.unshift({
        vehicleId: state.activeVehicleId,
        id: `rep_${Date.now()}`,
        type: "symptom",
        title: d.summaryTitle || state.selectedCategory || "Symptom Check",
        urgency: d.urgency || "soon",
        vehicle: getVehicleString() || "General Vehicle",
        date: new Date().toLocaleDateString(),
        data: d
      });
      if(!saveReportsToStorage())return;
      showToast("Saved to your reports!");
    }

    // =========================================================================
    // TAB 3: DASHBOARD WARNING LIGHT DECODER
    // =========================================================================
    function filterDashLights(filter) {
      state.lightFilter = filter;
      ["all", "red", "amber"].forEach(f => {
        const btn = document.getElementById(`light-filter-${f}`);
        if (!btn) return;
        if (f === filter) {
          btn.className = f === "red"
            ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white transition"
            : f === "amber"
              ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 transition"
              : "px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white transition";
        } else {
          btn.className = f === "red"
            ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
            : f === "amber"
              ? "px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
              : "px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition";
        }
      });
      renderDashLights();
    }

    function renderDashLights() {
      const grid = document.getElementById("dash-lights-grid");
      const detail = document.getElementById("dash-light-detail");
      if (!grid) return;

      const powertrain = getVehiclePowertrainType();
      const visible = DASHBOARD_LIGHTS.filter(l => {
        if (l.powertrainOnly === "diesel" && (powertrain === "gas" || powertrain === "electric")) {
          return false;
        }
        if (state.lightFilter !== "all" && l.color !== state.lightFilter) return false;
        return true;
      });

      if (state.selectedLightId && !visible.some(l => l.id === state.selectedLightId)) {
        state.selectedLightId = null;
        if (detail) { detail.innerHTML = ""; detail.classList.add("hidden"); }
      }

      grid.innerHTML = visible.map(l => {
        const selected = state.selectedLightId === l.id;
        const iconTone = l.color === "red"
          ? "text-rose-600 bg-rose-50 border-rose-200"
          : "text-amber-600 bg-amber-50 border-amber-200";
        return `
          <button
            type="button"
            onclick="selectDashLight('${l.id}')"
            class="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-center transition ${
              selected
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-50 hover:bg-white text-slate-700 border-slate-200"
            }"
          >
            <div class="w-11 h-11 rounded-xl border flex items-center justify-center ${selected ? "bg-slate-800 border-slate-700 " + (l.color === "red" ? "text-rose-400" : "text-amber-400") : iconTone} ${l.blinking ? "animate-blink-warning" : ""}">
              ${l.svg}
            </div>
            <span class="text-[11px] font-bold leading-tight">${escapeHtml(l.short)}</span>
          </button>
        `;
      }).join("");
    }

    function selectDashLight(id) {
      const light = DASHBOARD_LIGHTS.find(l => l.id === id);
      const detail = document.getElementById("dash-light-detail");
      if (!light || !detail) return;

      state.selectedLightId = id;
      renderDashLights();

      detail.innerHTML = `
        <div class="space-y-3">
          ${renderUrgencyBanner(light.urgency, light.meaning)}${sourceBox("lights")}
          <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3">
            <h3 class="text-sm font-extrabold text-slate-900">${escapeHtml(light.name)}</h3>
            <div class="space-y-1.5">
              <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">What To Do Right Now</p>
              <ul class="space-y-1.5">
                ${light.actions.map(a => `
                  <li class="flex items-start gap-2 text-xs text-slate-700">
                    <span class="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0"></span>
                    <span>${escapeHtml(a)}</span>
                  </li>
                `).join("")}
              </ul>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button type="button" data-arg="${escapeHtml(light.symptomPrompt)}" onclick="triageFromDashLight(this.dataset.arg)" class="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition">
                Triage This Light
              </button>
              <button type="button" data-arg="${escapeHtml(light.name)}" onclick="openShopFinderModal(this.dataset.arg)" class="py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition">
                Find a Shop →
              </button>
            </div>
          </div>
        </div>
      `;
      detail.classList.remove("hidden");
      detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function triageFromDashLight(promptText) { interview=[]; state.selectedTimings.clear();
      state.selectedCategory = "Warning Light";
      document.getElementById("symptom-notes").value = promptText;
      renderSymptomControls();
      switchTab("symptom");
    }

    // =========================================================================
    // TAB 4: SPECS & TSBs (NHTSA VIN-ONLY RECALLS, TSB/FSA SEARCH, MAINTENANCE)
    // =========================================================================
    function syncServiceTabState() {
      const noVeh = document.getElementById("service-no-vehicle");
      const content = document.getElementById("service-content");
      const vinReq = document.getElementById("recalls-vin-required");
      const vinReady = document.getElementById("recalls-vin-ready");
      const activeVinEl = document.getElementById("recalls-active-vin");
      const ymmLabel = document.getElementById("recalls-ymm-label");

      if (!noVeh || !content) return;

      if (!state.vehicle) {
        noVeh.classList.remove("hidden");
        content.classList.add("hidden");
        return;
      }

      noVeh.classList.add("hidden");
      content.classList.remove("hidden");

      const hasVin = Boolean(state.vehicle.vin && state.vehicle.vin.length === 17);
      el('vin-copy-row').hidden=!hasVin;
      if(activeVinEl)activeVinEl.textContent=hasVin?state.vehicle.vin:'';

      renderMaintenanceLogTab();
    }

    function switchServiceSubTab(sub) {
      state.activeServiceSubTab = sub;
      ["log", "specs", "recalls", "tsbs"].forEach(s => {
        const panel = document.getElementById(`stab-${s}`);
        const btn = document.getElementById(`stab-btn-${s}`);
        if (panel) panel.classList.toggle("hidden", s !== sub);
        if (btn) {
          btn.className = s === sub
            ? "py-2 px-2 rounded-xl text-[11px] font-bold leading-tight transition bg-slate-900 text-white shadow-xs"
            : "py-2 px-2 rounded-xl text-[11px] font-bold leading-tight transition text-slate-600 hover:bg-slate-50";
        }
      });
      if (sub === "log") renderMaintenanceLogTab();
    }

    function jumpToTsbsForCode(code) {
      if (!state.vehicle) {
        showToast("Set up your vehicle first to search TSBs");
        openVehicleModal();
        return;
      }
      switchTab("service");
      switchServiceSubTab("tsbs");
      document.getElementById("tsb-filter-input").value = code;
      fetchGroundedBulletins();
    }

    function normalizeNhtsaMake(make) {
      const m = (make || "").trim().toUpperCase();
      if (m === "CHEVY") return "CHEVROLET";
      if (m === "VW") return "VOLKSWAGEN";
      if (m === "MERCEDES") return "MERCEDES-BENZ";
      return m;
    }

    async function fetchNhtsaRecalls(overrideModel = null) {
      if(!state.vehicle)return;

      const loading = document.getElementById("recalls-loading");
      const resultEl = document.getElementById("recalls-result");
      const btn = document.getElementById("fetch-recalls-btn");

      loading.classList.remove("hidden");
      resultEl.innerHTML = "";
      btn.disabled = true;
      btn.classList.add("opacity-60");

      const queriedVehicle = state.vehicle;
      const year = state.vehicle.year;
      const make = normalizeNhtsaMake(state.vehicle.make);
      let model = (overrideModel || state.vehicle.model || "").trim();

      try {
        let url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${encodeURIComponent(year)}`;
        let res = await fetch(url);
        if (queriedVehicle !== state.vehicle) return;

        // If NHTSA rejects the model name with 400 (e.g. F-250 vs F-250 SD), resolve official model name
        if (res.status === 400 && !overrideModel) {
          const listRes = await fetch(`https://api.nhtsa.gov/products/vehicle/models?modelYear=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}&issueType=r`);
          if (listRes.ok) {
            const listJson = await listRes.json();
            const models = (listJson?.results || []).map(x => x.model).filter(Boolean);
            const cleanTarget = model.toLowerCase().replace(/[^a-z0-9]/g, "");
            const matched = models.find(m => m.toLowerCase().replace(/[^a-z0-9]/g, "").includes(cleanTarget))
              || models.find(m => cleanTarget.includes(m.toLowerCase().replace(/[^a-z0-9]/g, "")));

            if (matched) {
              model = matched;
              url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}&modelYear=${encodeURIComponent(year)}`;
              res = await fetch(url);
            } else if (models.length) {
              resultEl.innerHTML = `
                <div class="bg-white rounded-2xl p-4 border border-slate-200 space-y-2.5">
                  <p class="text-xs font-bold text-slate-900">Select NHTSA's model listing for ${escapeHtml(year)} ${escapeHtml(make)}:</p>
                  <div class="flex flex-wrap gap-1.5">
                    ${models.slice(0, 12).map(m => `
                      <button type="button" data-arg="${escapeHtml(m)}" onclick="fetchNhtsaRecalls(this.dataset.arg)" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-xs font-semibold text-slate-700 transition">
                        ${escapeHtml(m)}
                      </button>
                    `).join("")}
                  </div>
                </div>
              `;
              return;
            }
          }
        }

        if (!res.ok) throw new Error(`NHTSA returned ${res.status}`);
        const json = await res.json();
        const items = json?.results || [];

        if (!items.length) {
          resultEl.innerHTML = `
            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-900 space-y-1">
              <p class="font-bold">No matching campaigns returned for ${escapeHtml(year)} ${escapeHtml(make)} ${escapeHtml(model)}</p>
              <p class="text-[11px] text-slate-800">Always double-check your exact VIN on NHTSA.gov for the latest open recall status.</p>
            </div>
          `;
          return;
        }

        resultEl.innerHTML = `
          <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-[11px] text-amber-950">
            <strong>Note:</strong> Showing ${items.length} campaign(s) for ${escapeHtml(year)} ${escapeHtml(make)} ${escapeHtml(model)}. Use the NHTSA.gov link above with your VIN to confirm whether each recall is still open or already completed.
          </div>
          ${items.map(r => `
            <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-mono text-[10px] font-bold">${escapeHtml(r.NHTSACampaignNumber || "Recall")}</span>
                <span class="text-[10px] font-semibold text-slate-400">${escapeHtml(r.ReportReceivedDate || "")}</span>
              </div>
              <p class="text-xs font-extrabold text-slate-900">${escapeHtml(r.Component || "Safety Recall")}</p>
              <p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(r.Summary || "")}</p>
              ${r.Remedy ? `<p class="text-[11px] text-slate-700 bg-slate-50 rounded-xl p-2.5 border border-slate-100"><strong class="text-slate-900">Remedy:</strong> ${escapeHtml(r.Remedy)}</p>` : ""}
            </div>
          `).join("")}
        `;
      } catch (err) {
        resultEl.innerHTML = `
          <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-xs text-rose-800 space-y-1">
            <p class="font-bold">Could not load NHTSA recalls</p>
            <p class="text-[11px]">${escapeHtml(err.message)}</p>
          </div>
        `;
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    async function fetchGroundedBulletins() {
      const loading = document.getElementById("tsbs-loading");
      const resultEl = document.getElementById("tsbs-result");
      const btn = document.getElementById("fetch-tsbs-btn");
      const filterText = (document.getElementById("tsb-filter-input")?.value || "").trim();

      if(/\brecalls?\b/i.test(filterText)){switchServiceSubTab('recalls');return}

      loading.classList.remove("hidden");
      resultEl.innerHTML = "";
      btn.disabled = true;
      btn.classList.add("opacity-60");

      const vehCtx = getVehiclePromptContext();

      const userPrompt = cleanQuery(modelQuery()+' manufacturer technical service bulletin '+filterText).slice(0,280);
      const current=scopeKey();
      try {
        const { text, sources } = await requestCarSense("bulletins", userPrompt);if(current!==scopeKey())return;
        const formatted = escapeHtml(text || "No bulletins were returned.")
          .replace(/\*\*(.+?)\*\*/g, '<strong class="text-slate-900">$1</strong>')
          .replace(/\n/g, "<br />");

        resultEl.innerHTML = `
          <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80 space-y-3">
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Manufacturer Bulletins</h4>
              <span class="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-bold">NHTSA · Tavily</span>
            </div>
            <div class="text-xs text-slate-700 leading-relaxed space-y-1">${formatted}</div>
            ${sources.length ? `
              <div class="pt-2.5 border-t border-slate-100 space-y-1.5">
                <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Sources</p>
                <div class="flex flex-col gap-1">
                  ${sources.slice(0, 5).map(s => `
                    <a href="${escapeHtml(s.uri)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-sky-600 hover:text-sky-700 underline truncate">
                      ${escapeHtml(s.title)}
                    </a>
                  `).join("")}
                </div>
              </div>
            ` : ""}
          </div>
        `;
      } catch (err) {
        resultEl.innerHTML = `
          <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-xs text-rose-800">
            <p class="font-bold">Check the manufacturer notices directly</p>${link(T("Check NHTSA","Consultar NHTSA"),"https://www.nhtsa.gov/recalls")}
            <p class="text-[11px] mt-0.5">${escapeHtml(err.message)}</p>
          </div>
        `;
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    async function fetchMaintenanceSpecs() {
      const loading = document.getElementById("specs-loading");
      const resultEl = document.getElementById("specs-result");
      const btn = document.getElementById("fetch-specs-btn");

      loading.classList.remove("hidden");
      resultEl.innerHTML = "";
      btn.disabled = true;
      btn.classList.add("opacity-60");

      try{await showLiterature(resultEl,state.vehicle)}
      finally{btn.disabled=false;btn.classList.remove('opacity-60');loading.classList.add('hidden')}

    }

    // =========================================================================
    // MAINTENANCE LOG BOOK (PER-VEHICLE TRACKING & OEM INTERVALS)
    // =========================================================================
    function loadMaintenanceData() {
      try {
        const rawLogs = localStorage.getItem(STORAGE_KEYS.MAINT_LOGS);
        const value = rawLogs ? JSON.parse(rawLogs) : null;
        state.maintLogs = value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch {
        state.maintLogs = {};
      }
      try {
        const rawSched = localStorage.getItem(STORAGE_KEYS.MAINT_SCHEDULES);
        const value = rawSched ? JSON.parse(rawSched) : null;
        state.maintSchedules = value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch {
        state.maintSchedules = {};
      }
    }

    function getVehicleMaintKey() {
      if (!state.vehicle) return null;
      return state.vehicle.id || getVehicleString();
    }

    function getAsNeededHint(serviceName) {
      const s = String(serviceName || "").toLowerCase();
      if (/12v\s*battery|\bbattery\b/.test(s)) {
        return "As needed — battery test";
      }
      if (/brake\s*pad|rotor|wiper/.test(s)) {
        return "As needed — visual inspection";
      }
      return "";
    }

    function getMaintItemsForActiveVehicle() {
      const key = getVehicleMaintKey();

      const pt = getVehiclePowertrainType();

      const filteredDefaults = DEFAULT_MAINT_ITEMS.filter(item => {
        if (item.powertrain === "all") return true;
        if (pt === "electric") return false;
        if (item.powertrain === "ice") return true;
        if (item.powertrain === "diesel") return pt === "diesel" || pt === "unknown";
        if (item.powertrain === "gas") return pt === "gas" || pt === "unknown";
        return true;
      });

      return filteredDefaults;

    }

    function formatDisplayDate(dateStr) {
      if (!dateStr) return "";
      const parts = dateStr.split("-").map(Number);
      if (parts.length !== 3) return dateStr;
      return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    }

    function syncLogDate() {
      const value = document.getElementById("log-date").value;
      document.getElementById("log-date-display").textContent = value
        ? new Date(value + "T12:00:00").toLocaleDateString(es() ? "es-US" : "en-US", {
            month: "short", day: "numeric", year: "numeric"
          })
        : T("Select date", "Elige fecha");
    }

    function renderMaintenanceLogTab() {
      const key = getVehicleMaintKey();
      if (!key) return;

      const odoInput = document.getElementById("log-current-odometer");

      const selectEl = document.getElementById("log-service-select");
      const dateInput = document.getElementById("log-date");
      const mileInput = document.getElementById("log-mileage");
      const upcomingWrap = document.getElementById("log-upcoming-section");
      const historyWrap = document.getElementById("log-history-section");

      if (!selectEl || !upcomingWrap || !historyWrap) return;

      const currentOdo = parseInt(String(state.vehicle?.mileage || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (odoInput) odoInput.value = currentOdo > 0 ? currentOdo : "";

      const items = getMaintItemsForActiveVehicle();
      const prevSelected = selectEl.value;
      selectEl.innerHTML = items.map(item => {
        const isAsNeeded = !item.intervalMiles || Number(item.intervalMiles) <= 0 || Boolean(item.asNeededNote);
        const intervalLabel = isAsNeeded
          ? (getAsNeededHint(item.service) ? "As Needed" : "Set interval")
          : `Every ${Number(item.intervalMiles).toLocaleString()} mi`;
        return `<option value="${escapeHtml(item.service)}">${escapeHtml(item.service)} (${intervalLabel})</option>`;
      }).join("") + `<option value="__custom__">+ Custom Maintenance Service...</option>`;

      if (prevSelected && Array.from(selectEl.options).some(o => o.value === prevSelected)) {
        selectEl.value = prevSelected;
      }
      handleLogServiceChange();

      if(dateInput)dateInput.max=today();
      if (dateInput && !dateInput.value) {
        dateInput.value = today();
      }
      syncLogDate();
      if (mileInput && !mileInput.value && currentOdo > 0) {
        mileInput.value = currentOdo;
      }

      const logs = Array.isArray(state.maintLogs[key]) ? [...state.maintLogs[key]] : [];
      logs.sort((a,b)=>b.date.localeCompare(a.date)||b.mileage-a.mileage);
      const tracked=latestServices(logs,currentOdo,today());
      if(tracked.length){
        const statusCards=tracked.map(({row:entry})=>{
          const {statusBadge,remainingLine,progressPct,barColor}=serviceCard(entry,currentOdo);
          const intervalMi=Number(entry.intervalMiles)||0,intervalMo=Number(entry.intervalMonths)||0,nextDueMi=intervalMi;

          return `
            <div class="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200/80 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(entry.service)}</p>
                  <p class="text-[11px] text-slate-500">Last done: ${formatDisplayDate(entry.date)} at ${Number(entry.mileage).toLocaleString()} mi</p>
                </div>
                ${statusBadge}
              </div>

              <div class="space-y-1">
                <p class="text-[11px] font-semibold text-slate-700">${escapeHtml(remainingLine)}</p>
                ${nextDueMi > 0 && currentOdo > 0 ? `
                  <div class="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div class="h-full rounded-full ${barColor} transition-all" style="width: ${progressPct}%"></div>
                  </div>
                ` : ""}
              </div>

              <div class="flex justify-end">
                <button type="button" data-arg="${escapeHtml(entry.service)}" onclick="prefillLogService(this.dataset.arg, ${intervalMi}, ${intervalMo})" class="text-[11px] font-bold text-sky-600 hover:text-sky-700">
                  + Log Done Again
                </button>
              </div>
            </div>
          `;
        }).join("");

        upcomingWrap.innerHTML = `
          <div class="flex items-center justify-between px-1">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Next Due Tracker</h4>
            <span class="text-[10px] font-semibold text-slate-400">${tracked.length} tracked</span>
          </div>
          ${statusCards}
        `;
      } else {
        upcomingWrap.innerHTML = `
          <div class="bg-sky-50/80 border border-sky-200/80 rounded-2xl p-3.5 text-xs text-sky-950 space-y-1">
            <p class="font-bold">Start Your Vehicle Log Book</p>
            <p class="text-[11px] text-sky-900 leading-relaxed">Log your last oil change, tire rotation, or filter replacement above. CarSense will automatically calculate when each service is due next using the intervals you enter from your manual.</p>
          </div>
        `;
      }

      // Full chronological service history
      if (logs.length > 0) {
        historyWrap.innerHTML = `
          <div class="flex items-center justify-between px-1 pt-1">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Service History (${logs.length})</h4>
          </div>
          <div class="space-y-2">
            ${logs.map(entry => `
              <div class="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200/80 flex items-start justify-between gap-2.5">
                <div class="min-w-0 space-y-0.5">
                  <p class="text-xs font-bold text-slate-900">${escapeHtml(entry.service)}</p>
                  <p class="text-[11px] font-semibold text-sky-700">${formatDisplayDate(entry.date)} • ${Number(entry.mileage).toLocaleString()} mi</p>
                  ${entry.notes ? `<p class="text-[11px] text-slate-500 leading-relaxed">${escapeHtml(entry.notes)}</p>` : ""}
                </div>
                <button type="button" data-record="${escapeHtml(entry.id)}" onclick="deleteMaintenanceLogEntry(this.dataset.record)" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0" title="Delete entry">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
                </button>
              </div>
            `).join("")}
          </div>
        `;
      } else {
        historyWrap.innerHTML = "";
      }
    }

    function handleLogServiceChange() {
      const sel = document.getElementById("log-service-select");
      const custom = document.getElementById("log-service-custom");
      const intMiles = document.getElementById("log-interval-miles");
      const intMonths = document.getElementById("log-interval-months");
      if (!sel || !custom) return;

      if (sel.value === "__custom__") {
        custom.classList.remove("hidden");
        if (intMiles) { intMiles.value = ""; intMiles.placeholder = "e.g. 7500 (or leave blank)"; }
        if (intMonths) { intMonths.value = ""; intMonths.placeholder = "e.g. 6 (or leave blank)"; }
        custom.focus();
      } else {
        custom.classList.add("hidden");
        const items = getMaintItemsForActiveVehicle();
        const found = items.find(i => i.service === sel.value);
        if (found) {
          const isAsNeeded = !found.intervalMiles || Number(found.intervalMiles) <= 0 || Boolean(found.asNeededNote);
          if (intMiles) {
            intMiles.value = isAsNeeded ? "" : (found.intervalMiles || "");
            intMiles.placeholder = isAsNeeded ? (getAsNeededHint(sel.value) ? "As needed" : "See manual") : "e.g. 7500";
          }
          if (intMonths) {
            intMonths.value = isAsNeeded ? "" : (found.intervalMonths || "");
            intMonths.placeholder = isAsNeeded
              ? (getAsNeededHint(sel.value) ? "As needed" : "See manual")
              : "e.g. 6";
          }
        }
      }
    }

    function updateOdometerFromLog() {
      if (!state.vehicle) return;
      const val = parseInt(document.getElementById("log-current-odometer").value, 10);
      if (!Number.isFinite(val) || val < 0) {
        showToast("Enter a valid mileage number");
        return;
      }
      state.vehicle.mileage = String(val);
      const idx = state.garage.findIndex(v => v.id === state.vehicle.id);
      if (idx >= 0) state.garage[idx].mileage = String(val);
      if(!saveGarageState())return;
      updateVehicleUI();
      showToast(`Odometer updated to ${val.toLocaleString()} mi`);
    }

    function prefillLogService(serviceName, intervalMiles, intervalMonths) {
      const sel = document.getElementById("log-service-select");
      const custom = document.getElementById("log-service-custom");
      const hasOption = Array.from(sel.options).some(o => o.value === serviceName);
      if (hasOption) {
        sel.value = serviceName;
        custom.classList.add("hidden");
      } else {
        sel.value = "__custom__";
        custom.classList.remove("hidden");
        custom.value = serviceName;
      }
      document.getElementById("log-interval-miles").value = intervalMiles || "";
      document.getElementById("log-interval-months").value = intervalMonths || "";
      el("log-date").value = today();
      syncLogDate();
      if (state.vehicle?.mileage) {
        document.getElementById("log-mileage").value = state.vehicle.mileage;
      }
      document.getElementById("log-entry-form").scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function addMaintenanceLogEntry(e) {
      e.preventDefault();
      const key = getVehicleMaintKey();
      if (!key) return;

      const sel = document.getElementById("log-service-select");
      const service = sel.value === "__custom__"
        ? document.getElementById("log-service-custom").value.trim()
        : sel.value;
      const date = document.getElementById("log-date").value;
      if(!date||date>today())return showToast(T('Choose today or a past date','Elige hoy o una fecha pasada'));
      const mileage = parseInt(document.getElementById("log-mileage").value, 10);
      const intervalMiles = parseInt(document.getElementById("log-interval-miles").value, 10) || 0;
      const intervalMonths = parseInt(document.getElementById("log-interval-months").value, 10) || 0;
      const notes = document.getElementById("log-notes").value.trim();

      if (!service) {
        showToast("Enter a maintenance service name");
        return;
      }
      if (!Number.isFinite(mileage) || mileage < 0) {
        showToast("Enter the mileage when performed");
        return;
      }

      if(!Number.isSafeInteger(intervalMiles)||!Number.isSafeInteger(intervalMonths)||intervalMonths<0||intervalMonths>120||intervalMiles<0||intervalMiles>200000)return showToast('Check the service intervals');
      if (!Array.isArray(state.maintLogs[key])) {
        state.maintLogs[key] = [];
      }
      const matchedItem = getMaintItemsForActiveVehicle().find(i => i.service.toLowerCase() === service.toLowerCase());
      const asNeededNote = intervalMiles === 0
        ? (matchedItem?.asNeededNote || getAsNeededHint(service) || "As needed — visual inspection")
        : "";

      state.maintLogs[key].unshift({
        id: `mlog_${Date.now()}`,
        service,
        date,
        mileage,
        intervalMiles,
        intervalMonths,
        asNeededNote,
        notes
      });


      // Auto-advance saved vehicle odometer if this service was done at a higher mileage
      const savedOdo = parseInt(String(state.vehicle?.mileage || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (mileage > savedOdo && state.vehicle) {
        state.vehicle.mileage = String(mileage);
        const idx = state.garage.findIndex(v => v.id === state.vehicle.id);
        if (idx >= 0) state.garage[idx].mileage = String(mileage);
        if(!writeRecords([logRow(),garageRow()])){state.maintLogs[key].shift();loadGarageState();return}
        updateVehicleUI();
      } else {
        if(!saveMaintenanceData()){state.maintLogs[key].shift();return}
        renderMaintenanceLogTab();
      }

      document.getElementById("log-notes").value = "";
      document.getElementById("log-service-custom").value = "";
      showToast("Logged to Maintenance Book!");
    }

    function deleteMaintenanceLogEntry(entryId) {
      const key = getVehicleMaintKey();
      if (!key || !Array.isArray(state.maintLogs[key])) return;
      state.maintLogs[key] = state.maintLogs[key].filter(e => e.id !== entryId);
      if(!saveMaintenanceData()){loadMaintenanceData();return}
      renderMaintenanceLogTab();
      showToast("Maintenance entry deleted");
    }

    async function syncOemMaintenanceSchedule(){
      const dest=el('log-oem-status'),button=el('sync-oem-schedule-btn');
      dest.className='cs';button.disabled=true;
      try{await showLiterature(dest,state.vehicle,'maintenance');
        if(!dest.classList.contains('hidden'))dest.insertAdjacentHTML('beforeend',note(T('Use Scheduled Maintenance for your engine and driving conditions. Enter the miles or months below. Review any intervals saved before this update.','Consulta el mantenimiento para tu motor y uso. Ingresa millas o meses abajo. Revisa los intervalos anteriores.')))}
      finally{button.disabled=false}
    }

    // =========================================================================
    // TAB 5: SAVED REPORTS & DRIVER SHOP HANDOFF SHEET
    // =========================================================================
    function loadSavedReports() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.SAVED);
        const saved = raw ? JSON.parse(raw) : [];
        state.savedReports = Array.isArray(saved) ? saved.filter(r => r?.id && r.data) : [];
      } catch {
        state.savedReports = [];
      }
      updateSavedCountBadge();
    }

    function updateSavedCountBadge() {
      const el = document.getElementById("header-saved-count");
      if (el) el.textContent = vehicleReports().length;
    }

    function renderSavedList() {
      const list = document.getElementById("saved-list");
      if (!list) return;

      if (!vehicleReports().length) {
        list.innerHTML = `
          <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 text-center space-y-2">
            <p class="text-sm font-bold text-slate-800">No saved reports yet</p>
            <p class="text-xs text-slate-500">Tap <strong>Save</strong> on any OBD-II code or symptom check to keep it ready for your repair shop.</p>
          </div>
        `;
        return;
      }

      list.innerHTML = vehicleReports().map(rep => {
        const dotColor = rep.urgency === "stop" ? "bg-rose-500" : rep.urgency === "safe" ? "bg-emerald-500" : "bg-amber-500";
        return `
          <div data-record="${escapeHtml(rep.id)}" onclick="openSavedReport(this.dataset.record)" class="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200/80 hover:border-sky-300 cursor-pointer transition flex items-center justify-between gap-3">
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full ${dotColor} shrink-0"></span>
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${rep.type === "code" ? "OBD-II Code" : "Symptom"} • ${escapeHtml(rep.date || "")}</span>
              </div>
              <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(rep.title)}</p>
              <p class="text-[11px] text-slate-500 truncate">${escapeHtml(rep.vehicle || "")}</p>
            </div>
            <button type="button" data-record="${escapeHtml(rep.id)}" onclick="event.stopPropagation(); deleteSavedReport(this.dataset.record)" class="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0" title="Delete report">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
            </button>
          </div>
        `;
      }).join("");
    }

    function openSavedReport(id) {
      const rep = state.savedReports.find(r => r.id === id);
      if (!rep) return;
      document.getElementById("modal-title").textContent = rep.title;
      document.getElementById("modal-body").innerHTML =
        rep.type === "code" ? buildCodeResultHTML(rep.data, true) : buildSymptomResultHTML(rep.data, true);
      document.getElementById("detail-modal").classList.remove("hidden");
    }

    function closeModal() {
      const m = document.getElementById("detail-modal");
      if (m) m.classList.add("hidden");
    }

    function deleteSavedReport(id) {
      state.savedReports = state.savedReports.filter(r => r.id !== id);
      if(!saveReportsToStorage())return;
      showToast("Report deleted");
    }

    function openHandoffModal() {
      renderHandoffPreview();
      document.getElementById("handoff-modal").classList.remove("hidden");
    }

    function closeHandoffModal() {
      const m = document.getElementById("handoff-modal");
      if (m) m.classList.add("hidden");
    }

    function buildHandoffPlainText() {
      const veh = getVehicleString() || "Not specified";
      const vin = state.vehicle?.vin ? `VIN: ${state.vehicle.vin}` : "VIN: Not provided";
      const mileage = formatMileage(state.vehicle?.mileage) ? `Mileage: ${formatMileage(state.vehicle.mileage)}` : "Mileage: Not provided";
      const note = (document.getElementById("handoff-custom-note")?.value || "").trim();
      const codes = vehicleReports().filter(r => state.activeVehicleId && r.type === "code");
      const symptoms = vehicleReports().filter(r => state.activeVehicleId && r.type === "symptom");
      const mKey = getVehicleMaintKey();
      const recentMaint = (mKey && Array.isArray(state.maintLogs[mKey]) ? state.maintLogs[mKey] : []).slice(0, 4);

      const lines = [
        "CARSENSE • DRIVER OBSERVATIONS • Not a diagnosis",
        `Date: ${new Date().toLocaleDateString()}`,
        `Vehicle: ${veh}`,
        vin,
        mileage,
        "",
        "OBD-II CODES:"
      ];

      if (codes.length) {
        codes.forEach(c => lines.push(`- ${c.title}`));
      } else {
        lines.push("- None saved");
      }

      lines.push("", "SYMPTOMS & ADVISOR NOTES:");
      if (symptoms.length) {
        symptoms.forEach(s => {
          lines.push(`- ${s.title}`);
          if(s.data?.context)lines.push(s.data.context);
            if (s.data?.advisorScript) lines.push(`  "${s.data.advisorScript}"`);
        });
      } else {
        lines.push("- None saved");
      }

      if (recentMaint.length) {
        lines.push("", "RECENT MAINTENANCE LOG:");
        recentMaint.forEach(m => {
          lines.push(`- ${m.service}: ${formatDisplayDate(m.date)} at ${Number(m.mileage).toLocaleString()} mi`);
        });
      }

      if (note) {
        lines.push("", `CUSTOMER NOTE: ${note}`);
      }
      return lines.join("\n");
    }

    function renderHandoffPreview() {
      const box = document.getElementById("handoff-sheet-preview");
      if (!box) return;

      const veh = getVehicleString() || "No vehicle selected";
      const vin = state.vehicle?.vin || "Not entered";
      const mileage = formatMileage(state.vehicle?.mileage) || "Not entered";
      const note = (document.getElementById("handoff-custom-note")?.value || "").trim();
      const codes = vehicleReports().filter(r => state.activeVehicleId && r.type === "code");
      const symptoms = vehicleReports().filter(r => state.activeVehicleId && r.type === "symptom");
      const mKey = getVehicleMaintKey();
      const recentMaint = (mKey && Array.isArray(state.maintLogs[mKey]) ? state.maintLogs[mKey] : []).slice(0, 4);

      box.innerHTML = `
        <div class="border-b border-slate-200 pb-2.5 flex items-start justify-between">
          <div>
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-sky-600">Driver observations • Not a diagnosis</p>
            <h4 class="text-sm font-extrabold text-slate-900 mt-0.5">${escapeHtml(veh)}</h4>
            <p class="text-[11px] font-mono text-slate-500">VIN: ${escapeHtml(vin)}</p>
            <p class="text-[11px] text-slate-500">Odometer: ${escapeHtml(mileage)}</p>
          </div>
          <span class="text-[11px] text-slate-400 font-medium">${new Date().toLocaleDateString()}</span>
        </div>

        <div class="space-y-1.5">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Saved OBD-II Codes</p>
          ${codes.length
            ? codes.map(c => `<p class="text-xs font-semibold text-slate-800">• ${escapeHtml(c.title)}</p>`).join("")
            : `<p class="text-xs text-slate-400 italic">No OBD-II codes saved yet.</p>`}
        </div>

        <div class="space-y-1.5">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Symptoms &amp; Advisor Script</p>
          ${symptoms.length
            ? symptoms.map(s => `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <p class="text-xs font-bold text-slate-900">${escapeHtml(s.title)}</p>
                  ${s.data?.context?"<p>"+esc(s.data.context)+"</p>":""}${s.data?.advisorScript ? `<p class="text-[11px] text-slate-600 italic">"${escapeHtml(s.data.advisorScript)}"</p>` : ""}
                </div>
              `).join("")
            : `<p class="text-xs text-slate-400 italic">No symptoms saved yet.</p>`}
        </div>

        ${recentMaint.length ? `
          <div class="space-y-1.5">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Recent Maintenance Log</p>
            ${recentMaint.map(m => `<p class="text-xs text-slate-700">• <strong>${escapeHtml(m.service)}</strong> — ${formatDisplayDate(m.date)} (${Number(m.mileage).toLocaleString()} mi)</p>`).join("")}
          </div>
        ` : ""}

        ${note ? `
          <div class="p-2.5 rounded-xl bg-sky-50 border border-sky-100">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">Customer Note</p>
            <p class="text-xs text-slate-800 mt-0.5">${escapeHtml(note)}</p>
          </div>
        ` : ""}
      `;
    }

    function copyHandoffSheet() {
      copyText(buildHandoffPlainText());
    }

    function printHandoffSheet() {
      window.print();
    }

    // =========================================================================
    // FIND A TOP-RATED SHOP NEAR YOU (VEHICLE-MATCHED)
    // =========================================================================
    function getRecommendedShopSpecialty(veh = state.vehicle) {
      if (!veh) {
        return {
          label: "ASE-Certified Independent Repair Shop",
          reason: "Set up your vehicle for brand- or engine-specific shop matching (diesel, hybrid, European, etc.)."
        };
      }
      const make = (veh.make || "").toLowerCase();
      const eng = (veh.engine || "").toLowerCase();
      const powertrain = getVehiclePowertrainType(veh);

      if (powertrain === "diesel") {
        return {
          label: `${veh.make || ""} Diesel Specialist or Authorized Dealer`.trim(),
          reason: "Modern diesel engines (Power Stroke, Duramax, Cummins, DEF/SCR) need a shop with dedicated diesel diagnostics and tooling."
        };
      }
      if (powertrain === "electric" || /\bhybrid\b/i.test(eng)) {
        return {
          label: `${veh.make || ""} Hybrid / EV Specialist or Dealer`.trim(),
          reason: "High-voltage hybrid and EV systems require certified hybrid/EV technicians and factory scan tools."
        };
      }
      if (/\b(bmw|mercedes|audi|volkswagen|vw|porsche|volvo|mini|land rover|jaguar|alfa romeo)\b/i.test(make)) {
        return {
          label: `${veh.make} / European Auto Specialist`,
          reason: "European vehicles use specialized software and fasteners—a dedicated Euro shop or dealer prevents misdiagnosis."
        };
      }
      if (/\b(toyota|lexus|honda|acura|subaru|mazda|nissan|infiniti|hyundai|kia|genesis)\b/i.test(make)) {
        return {
          label: `${veh.make} / Asian Import Specialist or Top-Rated Independent`,
          reason: `Look for an ASE-certified ${veh.make} specialist or top-rated independent shop.`
        };
      }
      return {
        label: `${veh.make || "Domestic"} Specialist, Dealer, or ASE-Certified Shop`.trim(),
        reason: `A top-rated local shop familiar with ${[veh.year, veh.make, veh.model].filter(Boolean).join(" ")} systems.`
      };
    }

    function openShopFinderModal(prefillIssue = "") {
      const modal = document.getElementById("shop-modal");
      const banner = document.getElementById("shop-vehicle-banner");
      const issueInput = document.getElementById("shop-issue-input");
      if (!modal || !banner) return;

      const vehStr = getVehicleString();
      const spec = getRecommendedShopSpecialty();

      banner.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">Best Shop Type For Your Vehicle</p>
          ${!vehStr ? `<button type="button" onclick="closeShopFinderModal(); openVehicleModal()" class="text-[11px] font-bold text-sky-700 underline">Set Vehicle</button>` : ""}
        </div>
        <p class="text-xs font-extrabold text-slate-900">${escapeHtml(spec.label)}</p>
        <p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(spec.reason)}</p>
      `;

      if (issueInput) {
        if (prefillIssue) {
          issueInput.value = prefillIssue;
        } else if (!issueInput.value) {
          if (state.lastCodeResult?.codes?.length) {
            issueInput.value = `${state.lastCodeResult.codes.join(", ")} check engine diagnostic`;
          } else if (state.lastSymptomResult?.summaryTitle) {
            issueInput.value = state.lastSymptomResult.summaryTitle;
          }
        }
      }

      modal.classList.remove("hidden");
    }

    function closeShopFinderModal() {
      const modal = document.getElementById("shop-modal");
      if (modal) modal.classList.add("hidden");
    }

    function setShopTypeFilter(type) {
      state.shopTypeFilter = type;
      ["any", "independent", "dealer"].forEach(t => {
        const btn = document.getElementById(`shop-type-${t}`);
        if (!btn) return;
        btn.className = t === type
          ? "py-2 px-1.5 rounded-xl text-[11px] font-bold bg-slate-900 text-white transition"
          : "py-2 px-1.5 rounded-xl text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition";
      });
    }

    function useMyLocationForShops() {
      if(!confirm(T('Send your GPS coordinates to BigDataCloud for a city or ZIP? Cancel to type a ZIP instead.','¿Enviar tus coordenadas a BigDataCloud? Puedes ingresar tu código postal.')))return;
      const gpsBtn = document.getElementById("shop-gps-btn");
      const locInput = document.getElementById("shop-location-input");
      if (!navigator.geolocation) {
        showToast("Location not supported — type your ZIP code");
        return;
      }

      gpsBtn.disabled = true;
      gpsBtn.classList.add("opacity-60");
      showToast("Getting your location...");

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`);
            const data = await res.json();
            const city = data.city || data.locality || "";
            const stateCode = (data.principalSubdivisionCode || "").replace(/^US-/, "") || data.principalSubdivision || "";
            const zip = data.postcode || "";
            locInput.value = [city, stateCode, zip].filter(Boolean).join(", ") || `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
            showToast("Location detected!");
          } catch {
            showToast("Could not resolve city — enter your ZIP code");
          } finally {
            gpsBtn.disabled = false;
            gpsBtn.classList.remove("opacity-60");
          }
        },
        () => {
          gpsBtn.disabled = false;
          gpsBtn.classList.remove("opacity-60");
          showToast("Location blocked — type your ZIP code or City");
        },
        { timeout: 8000 }
      );
    }

    async function findTopRatedShops() {
      const loc = (document.getElementById("shop-location-input")?.value || "").trim();
      const issue = (document.getElementById("shop-issue-input")?.value || "").trim();
      const loading = document.getElementById("shop-loading");
      const resultsEl = document.getElementById("shop-results");
      const btn = document.getElementById("find-shops-btn");

      if (!loc) {
        showToast("Enter your ZIP code or City, State first");
        document.getElementById("shop-location-input")?.focus();
        return;
      }

      loading.classList.remove("hidden");
      resultsEl.innerHTML = "";
      btn.disabled = true;
      btn.classList.add("opacity-60");

      const type=state.shopTypeFilter==='dealer'?'dealership service':state.shopTypeFilter==='independent'?'independent auto repair':'auto repair shops';
      const query=cleanQuery([state.vehicle?.make,type,issue.slice(0,70),'near',loc.slice(0,85)].filter(Boolean).join(' ')).slice(0,275);
      const maps=link(T('Search Google Maps','Buscar en Google Maps'),'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query));
      const current=scopeKey();
      try {
        if(/-?\d+\.\d+\s*,\s*-?\d+\.\d+/.test(loc))throw Error(T('Enter a city or ZIP code.','Ingresa ciudad o código postal.'));
        const {text,sources}=await requestCarSense('shops',query);
        if(current!==scopeKey())return;
        resultsEl.innerHTML='<div class="cs panel">'+note(esc(text))+sources.map(x=>link(x.title,x.uri)).join('')+maps+'</div>';
      }catch(err){
        resultsEl.innerHTML='<div class="cs panel">'+note(esc(err.message))+maps+'</div>';
      } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    // =========================================================================
    // UTILITIES (ESCAPE, CLIPBOARD, TOAST)
    // =========================================================================
    function escapeHtml(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function copyTextById(id) {
      const el = document.getElementById(id);
      if (!el) return;
      copyText(el.textContent.trim());
    }

    function copyText(text) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast("Copied to clipboard!");
      } catch {
        showToast("Could not copy text");
      }
    }

    let toastTimer = null;
    function showToast(msg) {
      const toast = document.getElementById("toast");
      const toastMsg = document.getElementById("toast-msg");
      if (!toast || !toastMsg) return;
      toastMsg.textContent = msg;
      toast.classList.remove("opacity-0");
      toast.classList.add("opacity-100");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.remove("opacity-100");
        toast.classList.add("opacity-0");
      }, 2400);
    }

const el=id=>document.getElementById(id), esc=escapeHtml;
const readLocal=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const prefs=readLocal("carsense.prefs",{lang:"en",level:0,tools:[]});
const es=()=>prefs.lang==='es', T=(en,sp)=>es()?sp:en;
let book=readLocal('carsense.book',{}),currentPage='',interview=[],mediaMode=0,soundStop=null;
const scopeKey=()=>state.activeVehicleId||'unassigned';
function records(){return book[scopeKey()]??={items:[],expenses:[],reminders:[],jobs:{},checks:{},members:[]}}

function vehicleReports(){return state.savedReports.filter(r=>Object.hasOwn(r,'vehicleId')? r.vehicleId===state.activeVehicleId : !state.vehicle)}
const btn=(label,action,cls='')=>`<button type="button" class="btn ${cls}" onclick="${esc(action)}">${label}</button>`;
const link=(title,url)=>`<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`;
const note=(txt,warn=false)=>`<div class="note ${warn?'warn':''}">${txt}</div>`;
const panel=body=>`<section class="panel">${body}</section>`;
const pageTitle=(s)=>`<div class="row between">${btn(T('‹ Home','‹ Inicio'),"switchTab('home')")}<small>${esc(getVehicleString()||T('No vehicle selected','Sin vehículo'))}</small></div><h2>${s}</h2>`;
function mount(s){el('tab-home').innerHTML=s}
function go(page){
 cancelAudio();currentPage=page;
 if(state.activeTab!=='home'){switchTab('home');currentPage=page}
 const views={usage:savingsPage,guide:renderDIY,media:mediaPage,kit:toolbox,garage:garagePage,terms:glossary,help:roadside,privacy:privacyPage,backup:backupPage};
 views[page]();document.querySelector('main').scrollTop=0;window.scrollTo(0,0);
}
function openMedia(i){mediaMode=i;go('media')}
function caution(){return note(T('<b>Let’s narrow it down.</b>CarSense suggests what to check next. It is not a certified technician, cannot diagnose your vehicle and cannot tell you it’s safe to drive.','<b>Vamos paso a paso.</b>CarSense sugiere qué revisar. No es un técnico certificado, no diagnostica tu vehículo ni determina si es seguro conducir.'))}
function cancelAudio(){window.speechSynthesis?.cancel();soundStop?.();soundStop=null}
const shapes=[
'M9 18h6M10 22h4M8 15C2 9 6 2 12 2S22 9 16 15Z M12 6v4m0 2v.1',
'M12 3 2 21h20Z M12 9v5m0 3v.1',
'M2 10v4M6 6v12M10 3v18M14 7v10M18 5v14M22 10v4',
'M14 6a5 5 0 0 0-6 6L2 18l4 4 6-6a5 5 0 0 0 6-6l-3 3-4-4Z',
'M3 7h5l2-3h4l2 3h5v13H3Z M12 10a3.5 3.5 0 1 0 .1 0',
'M4 3h16v18H4Z M8 8h8M8 12h8M8 16h4',
'M6 7l-5 5 5 5M18 7l5 5-5 5M14 4l-4 16'];
function renderHome(){
 currentPage='';cancelAudio();
 const cards=[
 ['Something feels wrong','Algo no va bien','Answer a few simple questions','Responde preguntas sencillas',"switchTab('symptom')"],
 ['A light came on','Se encendió una luz','Match a symbol','Identifica el símbolo',"switchTab('lights')"],
 ['I hear a noise','Oigo un ruido','Compare sounds','Compara sonidos','openMedia(5)'],
 ['Can I fix it?','¿Puedo hacerlo?','Tools & guided steps','Herramientas y pasos',"go('guide')"],
 ['Read a label','Leer etiqueta','Use a photo','Usa una foto','openMedia(0)'],
 ['Maintenance','Mantenimiento','Logs & reminders','Historial y avisos',"switchTab('service')"],
 ['I have a code','Tengo un código','Type or scan it','Escribe o escanea',"switchTab('code')"]];
 const todo=records().reminders.filter(r=>r.date<=today()||r.miles&&Number(state.vehicle?.mileage)>=r.miles);
 const due=latestServices(state.maintLogs[getVehicleMaintKey()]||[],Number(state.vehicle?.mileage),today()).filter(x=>x.rank<=2);
 mount(`<div class="row between">${btn(T('I’m stranded','Necesito auxilio'),"go('help')","red")}<div class="row">${btn(es()?'English':'Español','toggleLanguage()')}${btn(prefs.dark?'☀':'☾',"setNight()", "theme")}</div></div>
 <h2 style="margin-top:12px">${T('What’s going on?','¿Qué sucede?')}</h2>${caution()}
 ${todo.length?btn(esc(todo[0].name)+' · '+T('Due now','Pendiente'),"go('garage')",'wide red'):''}
 ${due.length?btn(esc(due[0].row.service)+' · '+[T('Overdue','Vencido'),T('Due now','Pendiente'),T('Due soon','Próximo')][due[0].rank]+(due.length>1?' +'+(due.length-1):''),"switchTab('service');switchServiceSubTab('log')",'wide '+(due[0].rank<2?'red':'primary')):''}
 <div class="tiles">${cards.map(([en,sp,a,b,action],i)=>`<button class="tile" onclick="${action}"><i>${symbol(shapes[i],i?20:26)}</i><span>${T(en,sp)}</span><small>${T(a,b)}</small></button>`).join('')}</div>
 <div class="tag">${T('Your car care','Para tu vehículo')}</div>
 ${btn(T('My garage · Costs & receipts','Mi garaje · Gastos y recibos')+' →',"go('garage')","wide")}
 ${btn(T('Experience, tools & parts list','Experiencia, herramientas y piezas')+' →',"go('kit')","wide")}
 ${btn(T('Car lingo explained','Diccionario del auto')+' →',"go('terms')","wide")}
 ${btn(T('Account, backup & family sharing','Cuenta, copias y familia')+' →',"go('backup')","wide")}${btn(T('Usage & offline tools','Uso y herramientas locales'),"go('usage')","wide")}${btn(T('Privacy & data','Privacidad y datos'),"go('privacy')",'wide')}<small id="offline-state" role="status"></small>`);
 el('tab-home').querySelector('.theme').ariaLabel=T('Toggle dark mode','Cambiar modo oscuro');
 offlineStatus();
}
function setNight(){prefs.dark=!prefs.dark;document.documentElement.classList.toggle('night',prefs.dark);persist();renderHome()}
function refreshExtras(){
 if(state.activeTab==="home"){if(currentPage==='guide')renderDIY();else if(currentPage==='garage')garagePage();else renderHome()}
 renderDue();
}
function resetCase(){
 for(const id of ['code','symptom']){const field=el(id+'-risk');if(field){field.value='';riskNotice(field)}}
 interview=[]; el("symptom-notes").value="";state.selectedTimings.clear();state.selectedCategory=state.selectedFluidColor=null;
 state.pendingCodes=[];el("obd-input").value="";renderQueuedCodes();renderSymptomControls();
 for(const key of ['code','symptom']){el(key+'-error').classList.add('hidden');el(key+'-result').classList.add('hidden')}
}
function beginExtras(){
 document.documentElement.classList.toggle('night',!!prefs.dark);
 for(const id of ['code','symptom'])el(id+'-screen').innerHTML=safetyQuestion(id);
 for(const node of ['code-risk','symptom-risk'])el(node).addEventListener('change',()=>el(node.split('-')[0]+'-result').classList.add('hidden'));
 el('code-tools').innerHTML=btn(T("Scan a code photo","Escanear código"),"openMedia(2)")+' '+btn(T("No scanner?","¿Sin escáner?"),"switchTab('symptom')");
 el('sym-tools').innerHTML='<div class="row">'+btn(T('Speak','Dictar'),"dictate('symptom-notes')")+btn(T('Noise library','Ruidos'),"openMedia(5)")+btn(T("Glossary","Glosario"),"go('terms')")+'</div>';
 el('category-grid').insertAdjacentHTML('afterend','<div class="cs" id="interview"></div>');
 el('light-tools').innerHTML=btn(T('Read a dashboard message','Leer mensaje del tablero'),"openMedia(1)")+' '+btn(T('Roadside help','Auxilio'),"go('help')");
 el('saved-tools').innerHTML=btn(T('Backups & family','Copias y familia'),"go('backup')")+' '+btn(T('Expenses & receipts','Gastos y recibos'),"go('garage')")+note(T('Shop sheets only use reports for the active vehicle. Clear the selection to find older unassigned reports.','La hoja incluye solo el vehículo activo. Quita la selección para ver informes sin asignar.'));
 renderDue();localize();
 if('serviceWorker' in navigator && location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{if(el('offline-state'))el('offline-state').textContent=T('Offline copy unavailable. Keep an internet connection.','Sin copia local. Mantén la conexión.')});
}
function renderDue(){
 const box=el('service-tools');if(!box)return;
 box.innerHTML=btn(T('Service reminders','Recordatorios'),"go('garage')")+' '+btn(T('DIY guides','Guías'),"go('guide')")+' '+btn(T('Glossary','Glosario'),"go('terms')");
}
const survey={
 'No Start':['When you tried to start, what did you hear?','¿Qué escuchaste al intentar arrancar?','Nothing|One click|Rapid clicks|Engine spins but won’t start|Starts then stops','Nada|Un clic|Varios clics|Gira sin arrancar|Arranca y se apaga'],
 'Strange Noise':['What does it sound like?','¿Cómo suena?','Squeal|Click|Grind|Knock|Hum|Rattle|Hiss|Clunk','Chillido|Clic|Roce|Golpeteo|Zumbido|Traqueteo|Siseo|Golpe'],
 'Warning Light':['What did the light do?','¿Qué hizo la luz?','Stayed on|Flashed|Came and went','Quedó encendida|Parpadeó|Se apagó'],
 'Fluid Leak':['Where did you see the spot?','¿Dónde viste la mancha?','Front|Near a wheel|Middle|Rear','Adelante|Junto a una rueda|Centro|Atrás'],
 'Vibration':['Where do you feel it?','¿Dónde vibra?','Wheel|Seat|Pedal|Whole car','Volante|Asiento|Pedal|Todo el auto'],
 'Smoke or Smell':['What did you notice?','¿Qué notaste?','Smoke|Fuel smell|Burning|Sweet smell','Humo|Combustible|Quemado|Olor dulce'],
 'Brakes':['What changed?','¿Qué cambió?','Pedal feel|Noise|Stopping distance|Brake light','Pedal|Ruido|Distancia al frenar|Luz'],
 'Steering':['How did the wheel feel?','¿Cómo se sentía el volante?','Heavy|Loose|Pulling|Shaking','Pesado|Flojo|Se desvía|Tiembla'],
 'Electrical':['What stopped working?','¿Qué dejó de funcionar?','Lights|Screen|Windows|Multiple things','Luces|Pantalla|Ventanas|Varias cosas'],
 'Overheating':['What alerted you?','¿Qué observaste?','Hot gauge|Steam|Warning message','Temperatura alta|Vapor|Aviso'],
 'Power Loss':['What changed?','¿Qué cambió?','Slow acceleration|Stalling|Limited speed','Acelera lento|Se apaga|Velocidad limitada'],
 'Shifting':['What did you notice?','¿Qué notaste?','Delay|Hard shift|Slipping|No movement','Demora|Golpe|Patina|No avanza']
};
function nextQuestion(){
 if(!interview.length)return survey[state.selectedCategory];
 if(interview.length===1){
 if(state.selectedCategory==='No Start'&&interview[0].i<=2)return ['What did the dash lights do?','¿Qué hicieron las luces?','Dimmed|Stayed bright|Nothing lit up','Bajaron|Siguieron brillantes|No encendieron'];
 if(state.selectedCategory==='No Start')return ['Did you see a key symbol?','¿Viste el símbolo de una llave?','Yes|No','Sí|No'];
 if(state.selectedCategory==='Strange Noise')return ['Where was it loudest?','¿Dónde era más fuerte?','Front|Rear|Inside|Near a wheel','Adelante|Atrás|Dentro|En una rueda'];
 return ['When did it first appear?','¿Cuándo comenzó?','Today|Days ago|After service|After a bump','Hoy|Hace días|Tras un servicio|Tras un golpe'];
 }
 if(interview.length===2)return ['Has it happened more than once?','¿Ha pasado varias veces?','Once|Sometimes|Every time','Una vez|A veces|Siempre'];
}
function answersText(){return interview.map(x=>x.q+' '+x.a).join(' · ')}
function answer(i){const q=nextQuestion();interview.push({i,q:es()?q[1]:q[0],a:i<0?T('Unsure','No sé'):q[es()?3:2].split('|')[i]});renderInterview()}
function renderInterview(){
 const box=el('interview');if(!box)return;
 const q=nextQuestion(),cat=state.selectedCategory;
 if(!cat){box.innerHTML='';return}
 box.innerHTML=panel(`<div class="tag">${T('A few clues','Algunas pistas')} · ${Math.min(interview.length+1,3)}/3</div>
 ${(['Smoke or Smell','Brakes','Steering','Overheating'].includes(cat)||cat==='Warning Light'&&interview[0]?.i===1)?note(T('Stop safely and get professional help. For fire or immediate danger, call emergency services. Do not try to reproduce the issue.','Detente en un lugar seguro y pide ayuda profesional. Si hay fuego o peligro llama a emergencias. No repitas la falla.'),true):''}
 ${interview.map(a=>`<small>${esc(a.q)} <b>${esc(a.a)}</b></small>`).join('')}
 ${q?`<h3>${q[es()?1:0]}</h3><div class="row">${q[es()?3:2].split('|').map((x,i)=>btn(x,'answer('+i+')')).join('')}${btn(T('Not sure','No sé'),'answer(-1)')}</div>`:note(T('Add any details below, then check your symptom.','Agrega los detalles y revisa el síntoma.'))}
 ${interview.length?btn(T('Back one answer','Volver'),'interview.pop();renderInterview()'):''}`)
}
function adviceBox(d,saved){
 let high=d.urgency==='stop';
 if(saved&&d.context&&riskLevel(d.context,'','')!=='unknown')high=true;
 const causes=d.local&&d.summaryTitle?[]:d.commonCauses||d.likelyCauses?.map(x=>x.cause)||[];
 const key=encodeURIComponent(JSON.stringify([d.codes,d.title,d.summaryTitle,d.context,causes])).slice(0,900);
 const checklist=causes.map((c,i)=>{let k=key+i;return `<label>${esc(c)}<select data-check="${esc(k)}" onchange="saveCheck(this)">${[T('Possible','Posible'),T('Needs testing','Requiere prueba'),T('Confirmed by technician','Confirmado por técnico'),T('Ruled out by technician','Descartado por técnico')].map((v,j)=>`<option value="${j}" ${Number(records().checks[k]||0)===j?'selected':''}>${v}</option>`).join('')}</select></label>`}).join('');
 return `<section class="cs">${note(T('<b>Before you buy parts</b>This is a starting point, not a diagnosis. A clue can have several causes. Ask what test would confirm the fault before buying a part.','<b>Antes de comprar piezas</b>Esto orienta, no diagnostica. Una pista puede tener varias causas. Pregunta qué prueba confirmaría la falla.'))}
 ${d.context?`<small>${esc(d.context)}</small>`:''}
 ${checklist?`<details><summary>${T('Track what’s been checked','Registrar pruebas')}</summary><small>${T('Your notes only. Mark outcomes only after professional testing.','Tus notas. Marca resultados solo después de una prueba profesional.')}</small>${checklist}</details>`:''}
 ${high?note(T('Skip DIY. Ask for professional help.','Evita repararlo. Pide ayuda profesional.'),true):''}
 ${!saved?btn(high?T('Roadside help','Auxilio'):T('Can I fix this myself?','¿Puedo hacerlo?'),high?"go('help')":"go('guide')","wide primary"):''}
 ${btn(T('Read aloud','Leer en voz alta'),"say(this.closest('section').parentElement.innerText)")} ${btn(T('Stop audio','Silencio'),"cancelAudio()")}</section>`;
}
function saveCheck(s){records().checks[s.dataset.check]=Number(s.value);persist()}
// Direct links are selected only for the listed US model years and editions.
function manualFor(v=state.vehicle,topic=''){
 if(!v)return null;
 const key=[v.year,v.make,v.model].join('').toLowerCase().replace(/[^a-z0-9]/g,'');
 const variant=[v.engine,v.trim,v.model].join(' ');
 if(/^2021hondacrv(hybrid)?$/.test(key)){
   const hybrid=/hybrid|2\.0/i.test(variant),id=hybrid?'ATMA2121OM':'ATLA2121OM';
   return ['Honda · 2021 CR-V '+(hybrid?'Hybrid':'1.5L'),'https://techinfo.honda.com/rjanisis/pubs/OM/AH/'+id+'/enu/'+id+'.PDF'];
 }
 const superDuty='https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2024_Ford_Super_Duty_Owners_Manual_version_1.1_om_EN-US.pdf';
 if(/^2024fordf(250|350|450)(superduty|sd)?$/.test(key)){
   const page=topic==='maintenance'?593:topic==='lights'?141:null;
   return ['Ford · 2024 Super Duty'+(page?' · PDF '+page:''),superDuty+(page?'#page='+page:'')];
 }
 if(key==='2023fordf150'&&!/lightning|electric|bev/i.test(variant))return ['Ford · 2023 F-150',fordManual];
 if(key==='2022toyotarav4'&&!/hybrid|prime|plug.in/i.test(variant))return ['Toyota · 2022 RAV4','https://www.toyota.com/owners/warranty-owners-manuals/vehicle/rav4/2022'];
 if(/^2023(chevrolet|chevy)silverado1500$/.test(key))return ['Chevrolet · 2023 Silverado 1500','https://contentdelivery.ext.gm.com/bypass/gma-content-api/resources/sites/GMA/content/staging/MANUALS/6000/MA6526/en_US/2.0/23_CHEV_Silverado_1500_OM_en_US_U_84883873B_2022DEC14_2P.pdf'];
 if(key==='2022ram1500'&&!/classic/i.test(variant))return ['Ram · 2022 1500 DT (excl. Classic)','https://vehicleinfo.mopar.com/assets/publications/en-us/Ram/2022/1500_DT/5586882_22_DT_OM_EN_USC_DIGITAL_V4.pdf'];
 return null;
}
function manualLink(topic=''){
 const doc=manualFor(state.vehicle,topic);
 if(doc)return link(doc[0],doc[1]);
 return state.vehicle?btn(T('Find the manufacturer manual','Buscar manual del fabricante'),'openManual()'):btn(T('Choose your vehicle','Elige tu vehículo'),'openVehicleModal()');
}
function openManual(){switchTab('service');switchServiceSubTab('specs');fetchMaintenanceSpecs()}
function sourceBox(topic=''){
 const doc=manualFor(state.vehicle,topic);
 return '<div class="cs">'+panel('<b>'+T('General automotive guidance','Orientación general')+'</b><small>'+(doc?T('Manufacturer manual linked. This is a general explanation. Verify your engine and equipment.','Manual del fabricante disponible. Verifica motor y equipo.'):T('Vehicle-specific information unavailable.','Información específica no disponible.'))+'</small>'+manualLink(topic))+'</div>';
}
async function findLiterature(v=state.vehicle,topic=''){
 if(!v?.make||!v?.model||!v?.year)throw Error(T('Choose a year, make and model first.','Elige primero año, marca y modelo.'));
 const doc=manualFor(v,topic);
 if(doc){
   countUse('references',{local:1});
   const sources=[{title:doc[0],uri:doc[1]}];
   let text=T('U.S. owner’s manual. Verify your engine, equipment and any supplements.','Manual de EE. UU. Confirma motor, equipo y suplementos.');
   if(doc[0].includes('2021 CR-V')&&!/1\.5|2\.0|hybrid/i.test([v.engine,v.model,v.trim].join(' '))){
      const alt=manualFor({...v,engine:'Hybrid'});
      sources.push({title:alt[0],uri:alt[1]});
   }
   if(doc[0].includes('2024 Super Duty')){
     if(topic==='maintenance'){
       text=T('Ford uses the oil-life monitor to display an oil change message. Check the schedule for your engine and operating conditions.','Ford usa el monitor de vida del aceite para indicar el cambio. Consulta el programa para tu motor y condiciones de uso.');
       sources.push({title:T('Scheduled maintenance · PDF 597','Mantenimiento · PDF 597'),uri:doc[1].split('#')[0]+'#page=597'});
     }else sources.push({title:T('Ford · 2024 Super Duty order guide','Ford · Guía de versiones 2024'),uri:'https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2024/order-guides/2024_Ford_F-Series_Super_Duty_Order_Guide.pdf'});
   }
   return {text,sources};
 }
 return requestCarSense('references',[v.year,v.make,v.model,v.engine,'owner manual'].filter(Boolean).join(' ').slice(0,240),v);
}
function referenceHTML(data){
 return '<p>'+esc(data.text)+'</p>'+data.sources.filter(s=>/^https:\/\//.test(s.uri)).map(s=>link(s.title,s.uri)).join('');
}
async function showLiterature(dest,v,topic=''){
 const scope=scopeKey(), ticket=String(++lookupTicket);
 dest.dataset.ticket=ticket;
 dest.textContent=T('Looking for manufacturer literature…','Buscando documentación del fabricante…');
 let view;
 try{view=referenceHTML(await findLiterature(v,topic))}
 catch(e){view=note(esc(e.message)+' '+T('Check the manual supplied with the vehicle or ask the manufacturer using your VIN.','Consulta el manual de tu auto o pregunta al fabricante con el VIN.'))}
 if(scope===scopeKey()&&dest.dataset.ticket===ticket)dest.innerHTML='<div class="cs panel">'+view+'</div>';
}
let lookupTicket=0;

function queryUrl(q){return 'https://www.google.com/search?q='+encodeURIComponent([state.vehicle?.year,state.vehicle?.make,state.vehicle?.model,q].filter(Boolean).join(' '))}

function roadside(){mount(pageTitle(T('Roadside help','Ayuda en carretera'))+note(T('Immediate danger or fire? Call local emergency services. For fire, get everyone at least 100 feet away from the vehicle and traffic. Do not open the hood.','¿Hay peligro o fuego? Llama a emergencias. Si hay fuego, aléjense al menos 30 metros del auto y del tráfico. No abras el capó.'),true)+panel(T('If you can, move out of traffic, turn on hazards and call roadside assistance. Avoid repairs beside traffic. Tell the dispatcher your road, direction, nearest exit and vehicle.','Si puedes, sal del tráfico, enciende las intermitentes y pide asistencia. No repares junto al tráfico. Indica vía, sentido, salida y vehículo.'))+`<div class="row"><a class="btn red" href="tel:911">911 · US</a>${btn(T('Show my coordinates','Ver coordenadas'),'coords()')}${link(T('Find towing','Buscar grúa'),'https://www.google.com/maps/search/towing+near+me')}</div><p id="coords"></p>`+link('USFA','https://www.usfa.fema.gov/prevention/vehicle-fires/')+link('AAA','https://mwg.aaa.com/automotive/roadside/articles/what-do-if-your-car-breaks-down'))}
function coords(){const target=el("coords");if(!navigator.geolocation){target.textContent=T("Location unavailable","Ubicación no disponible");return}navigator.geolocation.getCurrentPosition(p=>target.textContent=[p.coords.latitude,p.coords.longitude].map(x=>x.toFixed(5)).join(', '),()=>target.textContent=T('Location unavailable. Use a mile marker.','Usa una referencia en carretera.'))}

const toolsEN=['Tire pressure gauge','Flashlight','Clean cloth','Socket set','Screwdrivers','Wrenches','Torque wrench','Multimeter','Scan tool','Floor jack','Jack stands','Pliers','Gloves','Other specialty tools'];
const toolsES=['Medidor de presión','Linterna','Paño limpio','Dados','Destornilladores','Llaves','Torquímetro','Multímetro','Escáner','Gato','Soportes','Alicates','Guantes','Otras herramientas'];
const toolName=i=>(es()?toolsES:toolsEN)[i];
const levels=()=>T(['Beginner','Some practice','Intermediate','Advanced'],['Principiante','Algo de práctica','Intermedio','Avanzado']);
const fordManual='https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2023_Ford_F-150_Owners_Manual_version_1_om_EN-US.pdf';
const tireSource='https://www.nhtsa.gov/vehicle-safety/tires';
function jobs(){
 return [
 {name:T('Check tire pressure','Revisar presión de llantas'),tools:[0],time:'10–15 min',link:tireSource,steps:T([
 'Park away from traffic. Start with cold tires, after at least three hours parked. Stop if you see a flat, bulge or damaged tire.',
 'Find the recommended cold pressure on the driver’s door label or in the manual. Front and rear values can differ. Do not use the maximum on the tire.',
 'Unscrew the valve cap. Press the gauge straight onto the valve and read it. Record the value and refit the cap. Repeat on each tire.',
 'Compare each reading with its label value. For a mismatch, arrange correction and recheck. If a tire keeps losing air, get professional help.'
 ],['Estaciona lejos del tráfico. Espera al menos tres horas para medir en frío. Detente si hay daños, bultos o una llanta plana.','Busca la presión en la puerta del conductor o el manual. Puede variar por eje. No uses la máxima de la llanta.','Quita el tapón y apoya el medidor recto en la válvula. Anota el valor y repón el tapón. Repite en cada rueda.','Compara las lecturas con la etiqueta. Corrige las diferencias con ayuda y vuelve a medir. Una pérdida repetida requiere revisión.'])},
 {name:T('Inspect tire tread','Revisar desgaste'),tools:[1],time:'5–10 min',link:tireSource,steps:T(['Park on level ground away from traffic. Switch off and apply the parking brake. Stay outside the vehicle. Do not reach underneath.','Use a light to check visible tread grooves and wear bars. Look for uneven patches or exposed cords. Never run a hand along a damaged tire.','If tread is level with the wear bars, or you see damage, stop and arrange professional tire service. A visual check cannot confirm roadworthiness.'],['Estaciona en plano lejos del tráfico, apaga y pon el freno de estacionamiento. No te metas debajo.','Ilumina los canales visibles y testigos de desgaste. Busca zonas irregulares o cables expuestos. No pases la mano por una llanta dañada.','Si la banda está al nivel de los testigos o hay daños, pide ayuda profesional. Una revisión visual no garantiza seguridad.'])},
 {name:T('Clean wiper blades','Limpiar escobillas'),ford:true,tools:[2],time:'5–10 min',link:fordManual+'#page=150',steps:T(['Park, switch the wipers and vehicle off. Check the manual for a service position. Stop if the blades are hidden under the hood or difficult to reach.','Dampen a soft cloth with water. Gently clean the accessible rubber edges without forcing the arms or pulling the rubber.','Remove the cloth. With hands clear, test on wet glass from inside while parked. If visibility remains poor, seek service before driving.'],['Estaciona y apaga el auto y los limpiaparabrisas. Consulta la posición de servicio. Si no se alcanzan fácilmente, detente.','Usa un paño suave con agua para limpiar la goma accesible. No fuerces el brazo ni tires de la goma.','Retira el paño. Desde dentro y estacionado prueba en vidrio mojado. Si no ves bien, pide servicio antes de conducir.'])},
 {name:T('Cabin air filter','Filtro de cabina'),ford:true,part:'cabin air filter',tools:[1],time:'15–30 min',link:fordManual+'#page=196',steps:T(['Park, set the brake and switch off. Confirm the replacement fits and compare the lower glove box with page 192. Stop if the layout differs.','Empty and open the lower glove box. Support it and press the tabs at both sides. Lower it fully. Do not force the hinges.','Draw the compartment toward you. Unclip both sides of the filter cover and swing it down. Stop if you see wiring obstructing access.','Photograph orientation before removal. Replace the filter following the air direction markings and matching manufacturer instructions. Do not force it.','Refit the cover and glove box securely. Verify the box latches and the fan runs normally from inside while parked. Stop if parts remain loose.'],['Estaciona, pon el freno y apaga. Confirma la pieza y compara la guantera con la página 192. Si difiere, detente.','Vacía y abre la guantera inferior. Sosténla y presiona ambas pestañas. Bájala sin forzar.','Tira de la guantera hacia ti. Suelta ambos clips y baja la tapa. Detente si hay cables en medio.','Fotografía la orientación. Cambia el filtro según las marcas de flujo y el manual. No fuerces nada.','Fija tapa y guantera. Estacionado, verifica el cierre y el ventilador desde dentro. Detente si algo está suelto.'])},
 {name:T('Front wiper replacement','Cambiar escobillas delanteras'),ford:true,part:'front wiper blades',tools:[2],time:'10–20 min',link:fordManual+'#page=148',steps:T(['Park, switch off the vehicle and wipers. Confirm fit and compare both locking clips with page 144 before starting.','Support the arm itself while lifting it clear of the glass. Guard the glass with a folded towel. Never allow the bare arm to snap down.','Lift the primary locking clip. Press the secondary clip and remove the blade while holding the arm. Stop if the clips differ.','Fit the matching blade in reverse order. Confirm it locks, then gently lower the arm and remove the towel.','With hands clear, check on wet glass while parked. Do not drive with an insecure blade or impaired visibility.'],['Estaciona y apaga el vehículo y las escobillas. Confirma los dos seguros según la página 144.','Sostén el brazo al levantarlo. Protege el vidrio con una toalla doblada. Nunca sueltes el brazo sin escobilla.','Levanta el primer seguro y presiona el segundo. Retira la escobilla sujetando el brazo. Si difiere, detente.','Instala en orden inverso. Confirma el bloqueo y baja el brazo con cuidado. Retira la toalla.','Desde dentro, prueba en vidrio mojado con el auto estacionado. No conduzcas con la escobilla suelta o poca visibilidad.'])}
 ]}
function fordFit(){const v=state.vehicle;return v&&String(v.year)==='2023'&&/^ford$/i.test(v.make)&&/^f[ -]?150$/i.test(v.model)&&getVehiclePowertrainType()==='gas'}
function renderDIY(){
 const list=jobs().map((j,i)=>j.ford&&!fordFit()?'':btn(j.name+' · '+(records().jobs[i]?.step!=null?T('Resume','Continuar'):j.time),'job('+i+')','wide')).join('');
 mount(pageTitle(T('Can I fix it myself?','¿Puedo hacerlo yo?'))+note(T('Start with a simple check. Leave brakes, steering, lifting, fuel, airbags and high voltage to a qualified shop. Never work beside traffic.','Empieza con algo sencillo. Deja frenos, dirección, elevación, combustible, bolsas de aire y alta tensión al taller. No trabajes junto al tráfico.'),true)+
 panel(`<h3>${T('What are you considering?','¿Qué quieres hacer?')}</h3><input id="plan-name" maxlength="160" placeholder="${T('e.g. replace a headlight','Ej. cambiar un faro')}">${btn(T('Look up in manual','Consultar manual'),'planJob()','primary')}<div id="plan-answer"></div>`)+
 `<div class="tag">${T('Step-by-step guides','Guías paso a paso')}</div>${list} <small>${T('General tire checks use NHTSA guidance. Vehicle procedures appear only for supported manuals.','Las revisiones de neumáticos usan la guía NHTSA. Los procedimientos requieren un manual compatible.')}</small>`+btn(T('My toolbox & parts','Mis herramientas y piezas'),"go('kit')",'wide')+btn(T('I finished a repair','Terminé una reparación'),'verifyJob(-1)','wide'));
}
async function planJob(){
 const name=el('plan-name').value.trim(),dest=el('plan-answer');if(!name)return;
 if(/brak|fren|fuel|combust|steer|direcci|airbag|suspens|lift|jack|elev|battery|bater|volt|coolant|refriger|smoke|fire|humo|fuego|hybrid|híbrido/i.test(name)){
 dest.innerHTML=note(T('This needs professional assessment. Do not start disassembly.','Pide una evaluación profesional. No desmontes nada.'),true)+btn(T('Find a shop','Buscar taller'),'openShopFinderModal()');return}
 await showLiterature(dest,state.vehicle);
 if(dest.isConnected)dest.insertAdjacentHTML('afterbegin',note(T('Search the manual for “','Busca en el manual “')+esc(name)+T('”. If there is no matching procedure, contact the manufacturer before starting.','”. Si no existe un procedimiento, consulta al fabricante.')));

}

function job(i){
 const j=jobs()[i],missing=j.tools.filter(k=>!prefs.tools.includes(k)),match=!j.ford||fordFit();
 mount(pageTitle(j.name)+btn(T('‹ Guides','‹ Guías'),"go('guide')")+panel(`<div class="tag">${j.ford?T('2023 Ford F-150 only · non-electric','Solo Ford F-150 2023 no eléctrico'):T('General care','Cuidado general')}</div>
 <h3>${levels()[j.ford?1:0]} · ${j.time}</h3><p>${j.tools.map(toolName).join(', ')}</p>${missing.length?note(T('Borrow or add to your kit first — ','Consigue primero — ')+missing.map(toolName).join(', ')):T('Your checklist includes these tools.','Ya tienes estas herramientas.')}
 ${j.ford&&prefs.level===0?note(T('Ask an experienced helper to join you for your first replacement.','Busca ayuda con experiencia para tu primer cambio.')):''}
 ${j.part?btn(T('Add part to list','Agregar pieza'),'addPart('+i+')')+manualLink():''}
 ${link(j.link===tireSource?'NHTSA TireWise':'Manufacturer verified · Ford manual',j.link)}
 ${match?btn(records().jobs[i]?.step!=null?T('Resume steps','Continuar'):T('Start steps','Empezar'),'step('+i+','+(records().jobs[i]?.step||0)+')','primary wide'):note(T('No verified replacement guide for your selection. Check your own manual before starting.','No hay guía verificada para tu selección. Consulta el manual antes de empezar.'))+manualLink()+btn(T('Set vehicle','Elegir auto'),'openVehicleModal()')}`)+btn(T('Find a shop','Buscar taller'),'openShopFinderModal()','wide'))
}
function sketch(i,n){
 const paths=['M45 49h69v42H45z M54 60h51M54 69h32M54 78h26 M192 40a28 28 0 1 0 .1 0M192 68l14-13m-14 41v16h25','M100 15h80q15 0 15 15v74q0 14-15 14h-80q-15 0-15-14V30q0-15 15-15 M110 16v100M170 16v100M125 18l25 20-25 20 25 20-25 20 25 18M55 57h24l-8-8m8 8-8 8','M29 99l15-73h187l18 73Z M60 94l75-40M98 70l73-38M160 94l45-24M185 79l33-18','M57 25h164l-12 84H69Z M69 36h140l-6 49H75Z M117 45h43M31 63h35l-9-9m9 9-9 9M244 63h-33l9-9m-9 9 9 9','M34 64h210v13H34z M108 64V46h64v18M120 47V30h40v17M140 12v16l-6-6m6 6 6-6M140 77l-54 38'];
 const path=i===3&&n>=2&&n<4?'M55 38h170v60H55Z M64 46h152v44H64Z '+Array.from({length:13},(_,k)=>'M'+(70+k*11)+' 47v42').join(' '):paths[i];
 return `<svg class="sketch" viewBox="0 0 280 134" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}
function step(i,n){
 cancelAudio();const j=jobs()[i];if(j.ford&&!fordFit())return job(i);
 records().jobs[i]={step:n};if(!persist())return;
 mount(pageTitle(j.name)+`<progress max="${j.steps.length}" value="${n+1}"></progress>`+panel(`<div class="tag">${T('Step','Paso')} ${n+1} / ${j.steps.length}</div>${sketch(i,n)}<h3 id="step-text">${j.steps[n]}</h3><p>${T('Illustration only. Stop if your layout differs.','Ilustración orientativa. Detente si difiere.')}</p><div class="row">${btn(T('Read aloud','Escuchar'),"say(el('step-text').textContent)")}{STOP}</div>
 <div class="row">${btn(T('Back','Atrás'),n?'step('+i+','+(n-1)+')':'job('+i+')')}${btn(n+1===j.steps.length?T('Check my work','Verificar'):T('Next step','Siguiente'),n+1===j.steps.length?'verifyJob('+i+')':'step('+i+','+(n+1)+')','primary')}${btn(T('Pause','Pausar'),"go('guide')")}</div>`.replace('{STOP}',btn(T('Stop audio','Silencio'),'cancelAudio()')))+
 btn(T('I’m stuck','Necesito ayuda'),'stuck('+i+',false)','wide')+btn(T('This looks different','Mi auto es diferente'),'stuck('+i+',true)','wide')+'<div id="help-step"></div>'+link(T('View source','Fuente'),j.link)+btn(T('Receipts','Recibos'),"go('garage')"))
}
function stuck(i,mismatch){cancelAudio();el('help-step').innerHTML=note(mismatch?T('Stop. Confirm model, trim and connector with the manual. Do not force parts.','Detente. Confirma modelo, versión y conector con el manual. No fuerces nada.'):T('Pause here. Compare with the source illustration. If anything is loose, do not drive.','Pausa. Compara la ilustración del manual. Si algo está suelto, no conduzcas.'),true)+manualLink()+btn(T('Ask a shop','Consultar taller'),'openShopFinderModal()')+btn(T('Read a label','Leer etiqueta'),'openMedia(0)')}
function verifyJob(i){if(!state.vehicle){showToast(T('Add a vehicle to save the repair','Agrega tu vehículo para registrar'));openVehicleModal();return}
 cancelAudio();
 mount(pageTitle(T('Check your work','Revisa tu trabajo'))+panel(`<label>${T('What did you do?','¿Qué hiciste?')}<input id="done-name" maxlength="140" value="${i<0?'':jobs()[i].name}"></label>
 ${note(T('Check the manual for final inspections, calibration or resets. Never clear a warning just to hide it. A parked check cannot prove driving safety.','Consulta el manual sobre inspecciones y calibraciones. No borres avisos para ocultarlos. Una revisión en reposo no garantiza seguridad.'))}
 <label><input type="checkbox" id="done-safe">${T('I checked for loose parts, tools left behind, leaks and warnings.','Revisé piezas sueltas, herramientas olvidadas, fugas y avisos.')}</label>
 <label>${T('Original concern','Problema inicial')}<select id="done-outcome">${T(['Unsure','No longer noticed','Still present','Warning or code returned'],['No sé','Ya no se nota','Sigue igual','Volvió el aviso']).map(a=>'<option>'+a+'</option>').join('')}</select></label>
 <textarea id="done-notes" placeholder="${T('What changed? Record anything you tried.','¿Qué cambió? Anota lo que intentaste.')}"></textarea>
 ${btn(T('Save to history','Guardar historial'),'completeJob('+i+')','wide primary')}<div id="done-msg"></div>`))
}
function completeJob(i){
 const key=getVehicleMaintKey(),name=el('done-name').value.trim(),out=el('done-outcome'),notes=out.value+' · '+el('done-notes').value.trim();
 if(!key)return openVehicleModal();
 if(!name||!el('done-safe').checked)return showToast(T('Add a task and finish the checklist.','Completa la lista y escribe la tarea.'));
 const v=state.vehicle;const entry={id:'mlog_'+Date.now(),service:name,mileage:Number(v.mileage)||0,date:today(),notes,intervalMiles:0,intervalMonths:0,asNeededNote:T('See vehicle manual','Consulta el manual')};
 if(!v.mileage){let miles=prompt(T('Current odometer in miles','Millas actuales'));if(!miles?.trim()||!/^\d{1,7}$/.test(miles.trim()))return;entry.mileage=Number(miles)}
 (state.maintLogs[key]??=[]).unshift(entry);if(!saveMaintenanceData()){state.maintLogs[key].shift();return}if(i>=0)delete records().jobs[i];persist();renderMaintenanceLogTab();
 const follow=out.selectedIndex!==1;el('symptom-notes').value+='\n'+name+' · '+notes;
 mount(pageTitle(T('Added to the log','Guardado'))+note(follow?T('Get a professional inspection. Your attempt is in the symptom notes.','Pide una inspección. Agregamos tus intentos a las notas.'):T('Watch for recurring symptoms or warning lights. Save the receipt and set a follow-up.','Vigila nuevos síntomas o avisos. Guarda el recibo y programa un seguimiento.'))+btn(T('Continue with symptoms','Revisar síntomas'),"switchTab('symptom')")+btn(T('Set reminder','Programar aviso'),"go('garage')")+btn(T('Shop help','Buscar taller'),'openShopFinderModal()'))
}
function toolbox(){
 mount(pageTitle(T('My toolbox','Herramientas'))+panel(`<label>${T('Experience','Experiencia')}<select onchange="prefs.level=Number(this.value);persist()">${levels().map((l,i)=>`<option value="${i}" ${i===prefs.level?'selected':''}>${l}</option>`).join('')}</select></label>
 <h3>${T('Tools I own','Tengo estas herramientas')}</h3>${toolsEN.map((t,i)=>`<label><input type="checkbox" ${prefs.tools.includes(i)?'checked':''} onchange="prefs.tools=this.checked?[...prefs.tools,${i}]:prefs.tools.filter(x=>x!==${i});persist()">${toolName(i)}</label>`).join('')}`)+panel(`<h3>${T('Parts & supplies','Piezas y materiales')}</h3><small>${T('Verify fit before buying. Compare part prices you enter, excluding labor.','Verifica compatibilidad. Compara tus precios de piezas sin mano de obra.')}</small><input id="part-name" placeholder="${T('Item or part number','Pieza o número')}">${btn(T('Add item','Agregar'),'addPart(-1)')}${records().items.map((a,i)=>`<hr><label><input type="checkbox" ${a.have?'checked':''} onchange="records().items[${i}].have=this.checked;persist()">${esc(a.name)}</label>${manualLink()}${btn('×','records().items.splice('+i+',1);persist();toolbox()')}<div class="row">${['A','B'].map((k,n)=>`<label style="width:46%">${T('Price','Precio')} ${k} ($)<input type="number" min="0" step=".01" value="${Number(a[k])||''}" onchange="records().items[${i}].${k}=Number(this.value);persist();toolbox()"></label>`).join('')}</div>${a.A&&a.B?T('Difference','Diferencia')+' $'+Math.abs(a.A-a.B).toFixed(2):''}`).join('')}`))
}
function addPart(i){const name=i<0?el('part-name').value.trim():jobs()[i].name;if(name){records().items.push({name});if(!persist())return;go('kit')}}

let voice;
function say(text){
 if(!window.speechSynthesis)return showToast(T('Speech unavailable','Voz no disponible'));
 cancelAudio();const msg=new SpeechSynthesisUtterance(text.slice(0,1800));msg.lang=es()?'es-US':'en-US';msg.rate=.94;window.speechSynthesis.speak(msg)
}
function dictate(id){
 const API=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!API)return showToast(T('Use the microphone on your keyboard.','Usa el micrófono del teclado.'));
 if(!confirm(T('Your browser may send speech to its voice service. Start dictation?','El navegador puede enviar audio al servicio de voz. ¿Dictar?')))return;
 voice=new API();voice.lang=es()?'es-US':'en-US';const target=el(id);
 voice.onresult=e=>{if(target?.isConnected)target.value=(target.value+' '+e.results[0][0].transcript).trim()};
 voice.onerror=()=>showToast(T('Try the keyboard microphone.','Usa el micrófono del teclado.'));
 voice.start()
}
const soundNames=()=>T(['Squeal','Click','Grind','Knock','Hum','Rattle','Hiss','Clunk'],['Chillido','Clic','Roce','Golpeteo','Zumbido','Traqueteo','Siseo','Golpe']);
function playExample(i){
 cancelAudio();const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
 const ctx=new C(),b=ctx.createBuffer(1,ctx.sampleRate*1.8,ctx.sampleRate),a=b.getChannelData(0);
 let low=0;
 for(let k=0;k<a.length;k++){
   const t=k/ctx.sampleRate,z=Math.random()*2-1,w=f=>Math.sin(2*Math.PI*t*f);
   low+=.09*(z-low);
   const vals=[w(1540+10*w(2))*.38,z*Math.exp(-120*(t%.24)),(low*3+.3*z)*(.7+.25*w(22)),(w(112)+low)*Math.exp(-20*(t%.32)),w(85)*.6+w(170)*.15,(z*.55+w(540)*.35)*Math.exp(-41*(t%.081)),(z-low)*.44,(w(62)+low*2)*Math.exp(-13*(t%.94))];
   a[k]=vals[i]*.17*Math.min(1,t*35,(1.8-t)*35)
 }
 const src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.onended=()=>ctx.close();src.start();soundStop=()=>{if(ctx.state!=='closed')src.stop()};
}
function describeNoise(i){switchTab('symptom');state.selectedCategory='Strange Noise';interview=[];renderSymptomControls();answer(i);el('symptom-notes').value+=' '+soundNames()[i]}
const modes=()=>T(['Component label','Dashboard message','Scan trouble codes','Read VIN','Part number'],['Etiqueta de pieza','Mensaje del tablero','Leer códigos','Leer VIN','Número de pieza']);
function mediaPage(){
 if(mediaMode===5){
   mount(pageTitle(T('Describe the noise','Describe el ruido'))+note(T('Compare the sounds from memory while parked. Never recreate a dangerous symptom.','Compara los ejemplos de memoria al estacionarte. No reproduzcas situaciones peligrosas.'))+
   panel(`<h3>${T('Sound library','Biblioteca de sonidos')}</h3><p>${T('Simulated examples to describe a noise, not identify a failed part.','Ejemplos simulados para describir un ruido, no para identificar una falla.')}</p>${soundNames().map((n,i)=>`<div class="row between">${btn('▷ '+n,'playExample('+i+')')}${btn(T('Sounds like this','Suena así'),'describeNoise('+i+')')}</div>`).join('')}`)+
   btn(T('Describe a different noise','Describir otro ruido'),"switchTab('symptom');selectCategory('Strange Noise')",'wide'));
   return;
 }
 const actions=T(['Find in manual','Compare warning lights','Use codes','Review VIN','Add to parts list'],['Buscar en el manual','Comparar testigos','Usar códigos','Revisar VIN','Agregar a la lista']);
 mount(pageTitle(T('Read a label or message','Leer etiqueta o mensaje'))+
 panel(`<select aria-label="Mode" onchange="openMedia(+this.value)">${modes().map((m,i)=>`<option value="${i}" ${mediaMode===i?'selected':''}>${m}</option>`).join('')}</select>
 <p>${T('Park first. Photograph printed text or enter it below. The photo stays on this device. Check every character before continuing.','Estaciónate primero. Fotografía el texto o escríbelo abajo. La foto queda en este dispositivo. Revisa cada carácter.')}</p>
 <label>${T('Choose a photo or use the camera','Elige una foto o usa la cámara')}<input type="file" accept="image/*" onchange="readLabel(this.files[0])"></label>
 <div id="preview"></div><small id="read-status" role="status"></small>
 <label>${T('Review or enter text','Revisa o escribe el texto')}<input id="reading" maxlength="160"></label>
 ${btn(actions[mediaMode],'useClue()','primary wide')}<div id="photo-match"></div>`)+sourceBox('lights'));
}
let readerLoad;
async function readLabel(file){
 if(!file)return;
 const box=el('preview'),field=el('reading'),status=el('read-status'),mode=mediaMode,token=String(++lookupTicket);
 box.dataset.read=token;field.value='';status.textContent=T('Reading text on this device…','Leyendo texto en este dispositivo…');
 let worker;
 try{
   const src=await photoData(file,1500,.9);
   if(!box.isConnected||box.dataset.read!==token)return;
   const image=new Image();image.src=src;image.alt=T('Selected photo','Foto seleccionada');box.replaceChildren(image);
   if(!window.Tesseract)await (readerLoad??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload=resolve;script.onerror=()=>{readerLoad=null;reject(Error())};document.head.append(script)
   }));
   worker=await window.Tesseract.createWorker('eng');
   const result=await worker.recognize(src);
   if(!field.isConnected||box.dataset.read!==token||field.value)return;
   const text=result.data.text.trim().toUpperCase().replace(/\s+/g,' ');
   field.value=(mode===3?text.replace(/\s/g,'').match(/[A-HJ-NPR-Z0-9]{17}/)?.[0]||'':mode===2?parseCodesFromText(text).join(' '):text).slice(0,160);
   status.textContent=field.value?T('Check the text against the photo.','Verifica el texto con la foto.'):T('Enter the text manually.','Escribe el texto manualmente.');
 }catch{if(box.dataset.read===token)status.textContent=T('Could not read this photo. Enter the text below.','No se pudo leer la foto. Escribe el texto abajo.')}
 finally{if(worker)await worker.terminate()}
}

async function photoData(file,side=1280,quality=.76){
 const img=new Image(),url=URL.createObjectURL(file);
 try{img.src=url;await img.decode();const scale=Math.min(1,side/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,img.width*scale);c.height=Math.max(1,img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',quality)}finally{URL.revokeObjectURL(url)}
}

function useClue(){
 const raw=el('reading')?.value.trim().toUpperCase();
 if(mediaMode===3){if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(raw))return showToast(T('Check all 17 characters','Revisa los 17 caracteres'));openVehicleModal();if(state.vehicle&&state.vehicle.vin!==raw)startAddingNewVehicle();el('vin-input').value=raw;handleVinInput(el('vin-input'));return}
 if(mediaMode===2){if(!parseCodesFromText(raw).length)return showToast(T('Check code','Verifica código'));switchTab('code');el('obd-input').value=raw;addCodeFromInput();return}
 if(mediaMode===4){if(raw){records().items.push({name:raw});if(!persist())return;go('kit')}return}
 if(mediaMode===1){switchTab('lights');if(raw)el('light-tools').insertAdjacentHTML('afterbegin',note(esc(raw)));return}
 const dest=el('photo-match');if(!raw)return showToast(T('Enter a label first','Escribe la etiqueta'));
 showLiterature(dest,state.vehicle).then(()=>dest.insertAdjacentHTML('afterbegin',note(T('Search the document for ','Busca en el documento ')+esc(raw))));
}

const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function field(label,id,type="text",def=''){return `<label>${label}<input type="${type}" id="${id}" value="${esc(def)}" maxlength="160" ${type==='number'?'min="0" step="any"':''}></label>`}
const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'});
function garagePage(){
 const b=records();

 mount(pageTitle(T("My garage","Mi garaje"))+
 btn(T('Family vehicles','Vehículos familiares'),'openVehicleModal()')+' '+btn(T('Share & back up','Compartir y guardar'),"go('backup')")+
 (!state.vehicle?note(T('Choose a vehicle first to keep histories separate.','Selecciona un vehículo para separar historiales.')):`
 ${panel(`<h3>${T('Service reminders','Recordatorios')}</h3>
 ${btn(T('Download vehicle history','Descargar historial'),'downloadHistory()','wide')}
 ${b.reminders.map((r,i)=>`<div class="row between"><b>${esc(r.name)}</b>${btn('×','dropRow("reminders",'+i+')')}</div><p>${esc(r.date)} ${r.miles?' / '+Number(r.miles)+' mi':''} ${r.date<=today()||r.miles&&Number(state.vehicle?.mileage)>=r.miles?' • '+T('Due now','Pendiente'):''}</p>${btn(T('Add to calendar','Agregar al calendario'),'calendarItem('+i+')')}<hr>`).join('')}
 <small>${T('Due items appear on Home. Import the calendar file for a one-day alert on your phone.','Los avisos aparecen en Inicio. Importa el calendario para un aviso un día antes.')}</small>
 ${field(T('Service','Tarea'),'rem-task')}${field(T('Due date','Fecha'),'rem-date','date')}${field(T('Or sooner at mileage (optional)','O antes en millas (opcional)'),'rem-mile','number') }${btn(T('Add reminder','Agregar aviso'),'addReminder()','primary')}`)}
 ${panel(`<h3>${T('Expenses','Gastos')} · ${money(b.expenses.reduce((a,e)=>a+Number(e.cost),0))}</h3>${b.expenses.map((e,i)=>`<div class="row between"><div>${esc(e.name)} · ${money(e.cost)}<small>${esc(e.date)}</small></div>${btn('×','dropRow("expenses",'+i+')')}</div>`).join('')}
 ${field(T('What did you pay for?','¿Qué pagaste?'),'expense') }${field(T('Amount paid (USD)','Importe (USD)'),'cost','number') }${field(T('Paid on','Fecha'),'paid','date',today())}${btn(T('Log expense','Guardar gasto'),'addExpense()','primary')}`)}
 ${panel(`<h3>${T("Receipts","Recibos")}</h3><small>${T("Stored on this device. Select images when backing up to include them. Amounts here do not duplicate expenses.","Selecciona imágenes al hacer una copia para incluir los recibos.")}</small>
 ${receiptFields()}
 <label for="receipt-file">${T("Add a receipt","Agregar recibo")}</label>
 <input id="pic-note" placeholder="${T('Optional note','Nota opcional')}"><input id="receipt-file" type="file" accept="image/*" onchange="storePic(this.files[0])"><label>Search receipts<input type="search" id="receipt-filter" oninput="gallery()" placeholder="Shop, service, YYYY-MM or note"></label><div id="gallery"></div>`)}

 `));if(state.vehicle)gallery()
}
function dropRow(k,i){if(confirm(T('Remove this entry?','¿Eliminar registro?'))){records()[k].splice(i,1);if(!persist())return;garagePage()}}
function addReminder(){const name=el('rem-task').value.trim(),date=el('rem-date').value,miles=Number(el('rem-mile').value);if(!name||!date||miles<0)return showToast(T('Add a task and date','Agrega tarea y fecha'));records().reminders.push({name,date,miles});if(!persist())return;garagePage()}
function addExpense(){const name=el('expense').value.trim(),cost=Number(el('cost').value),date=el('paid').value;if(!name||!date||!(cost>0))return showToast(T('Check amount, name and date','Verifica importe, nombre y fecha'));records().expenses.unshift({name,date,cost:Math.round(cost*100)/100});if(!persist())return;garagePage()}

function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function calendarItem(i){
 const r=records().reminders[i];const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 const name=r.name.replace(/[\\,;\r\n]/g,' ').slice(0,75);
 const file=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CarSense//Service//EN','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@carsense','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'SUMMARY:CarSense - '+name,'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+name,'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
 download(new Blob([file],{type:'text/calendar'}),'CarSense.ics')
}
function pictureDB(){
 return new Promise((ok,fail)=>{const r=indexedDB.open('carsense-photos',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos',{keyPath:'id'}).createIndex('car','car');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
}
async function picAction(action){
 const db=await pictureDB();
 return new Promise((ok,fail)=>{const tx=db.transaction('photos','readwrite'),req=action(tx.objectStore('photos'));tx.oncomplete=()=>{db.close();ok(req.result)};tx.onabort=()=>fail(tx.error)})
}

function glossary(){
 const list=[
 ['VIN','The 17-character ID for a specific modern vehicle. Look at the base of the windshield or on the driver’s door frame.','Identificador de 17 caracteres del vehículo. Busca en la base del parabrisas o en el marco de la puerta del conductor.'],
 ['OBD-II / DTC','Your car’s computer can store trouble codes. A scanner reads them. A code describes a condition, not which part to buy.','La computadora guarda códigos que lee un escáner. Describen una condición, sin confirmar qué pieza comprar.'],
 ['RPM','Engine speed in revolutions per minute. Idle means the engine is running without your foot on the gas.','Revoluciones por minuto del motor. Al ralentí, el motor gira sin pisar el acelerador.'],
 ['Crank / Arranque','The sound of the starter turning the engine before it runs on its own. Different from a click or silence.','Sonido del motor de arranque que hace girar el motor antes de encender. Distinto de un clic o silencio.'],
 ['Misfire / Falla de encendido','One or more cylinders didn’t produce power as expected. A flashing check engine light needs urgent attention.','Uno o más cilindros no generaron la potencia esperada. Una luz de motor intermitente requiere atención urgente.'],
 ['PSI / TPMS','PSI measures air pressure. TPMS monitors tire pressure. For the recommended cold pressure, check the vehicle label by the driver’s door.','PSI mide la presión. TPMS la vigila en las llantas. Busca la presión en frío en la etiqueta de la puerta del conductor.'],
 ['Coolant / Refrigerante','Fluid that carries heat away from the engine. Never open a hot cooling system.','Líquido que retira calor del motor. Nunca abras el sistema de enfriamiento caliente.'],
 ['Torque / Par de apriete','How tightly a fastener is turned. Check the exact procedure and value in your vehicle’s service information.','Fuerza de giro al apretar. Verifica el valor y procedimiento exactos en el manual de servicio.'],
 ['OEM','Original equipment manufacturer. Check fit by VIN before buying a part.','Fabricante del equipo original. Verifica la compatibilidad por VIN antes de comprar.'],
 ['TSB / Recall','A service bulletin shares guidance with technicians. A safety recall is a separate action. Check recalls by VIN.','Un boletín orienta al técnico. Una campaña de seguridad es distinta. Consulta el VIN para verificar.']
 ];
 mount(pageTitle(T('Car lingo explained','Diccionario del auto'))+'<input type="search" aria-label="Search" placeholder="'+T('Search for a term','Busca una palabra')+'" oninput="for(const d of this.nextElementSibling.children)d.hidden=!d.textContent.toLowerCase().includes(this.value.toLowerCase())"><div>'+list.map(([k,a,b])=>panel('<h3>'+k+'</h3><p>'+T(a,b)+'</p>')).join('')+'</div>')
}
function toggleLanguage(){prefs.lang=es()?'en':'es';if(persist())location.reload()}
function localize(){
 if(!es())return;
 const luces=[
 ['Presión de aceite','La baja presión de aceite puede dañar el motor.','Detente en un lugar seguro, apaga el motor y pide ayuda antes de arrancar.'],
 ['Temperatura','El motor podría estar sobrecalentado.','Detente en un lugar seguro, apaga el motor y pide ayuda. Nunca abras el sistema caliente.'],
 ['Frenos','El freno de estacionamiento puede estar activado o podría haber una falla.','Detente con seguridad. Si sigue encendida con el freno de estacionamiento suelto, pide una grúa.'],
 ['Carga','Puede haber un problema con la carga eléctrica.','Detente en un lugar seguro, apaga el motor y pide asistencia.'],
 ['Motor','Una luz fija indica una falla registrada.','Consulta los códigos. Si la luz parpadea o el motor tiembla, detente en un lugar seguro y pide ayuda.'],
 ['Motor intermitente','Una luz intermitente puede indicar una falla de encendido grave.','Detente con seguridad, apaga el motor y pide asistencia.'],
 ['ABS','Los frenos antibloqueo podrían no funcionar.','Pide una revisión pronto. Si cambia el frenado o ves la luz roja de frenos, detente con seguridad y pide una grúa.'],
 ['Presión de llantas','La presión podría estar baja o el sistema de monitoreo podría fallar.','Detente con seguridad y compara la presión con la etiqueta de la puerta. No conduzcas con una llanta dañada o desinflada.'],
 ['Bolsa de aire','Una falla puede reducir la protección en un choque.','Busca una revisión profesional pronto. Evita tocar los conectores.'],
 ['Tracción','El control de tracción podría estar apagado o no disponible.','Revisa el manual. Si parpadea, el sistema puede estar actuando en una superficie resbaladiza.'],
 ['Filtro diésel','La advertencia del filtro requiere consultar el manual específico.','Lee el mensaje, sigue el manual y pide servicio si persiste.'],
 ['Escape diésel','Un nivel bajo de DEF o una falla del sistema puede limitar el funcionamiento.','Consulta el mensaje exacto y sigue las instrucciones del fabricante.']
 ];
 DASHBOARD_LIGHTS.forEach((l,i)=>{let [short,meaning,action]=luces[i];Object.assign(l,{short,meaning,name:'Aviso de '+short,actions:[action],symptomPrompt:'Veo el aviso de '+short+'. ¿Qué debo revisar?'})});
 const fluidos=[
 ['Transparente','Agua u otro líquido claro','Podría ser condensación. Si sospechas combustible o líquido de frenos, evita conducir y pide ayuda.'],
 ['Marrón o negro','Aceite o líquido usado','Si ves pérdida de aceite o la luz de presión, detente en un lugar seguro y apaga el motor.'],
 ['Rojo o rosa','Líquido de transmisión o refrigerante','Varios líquidos comparten color. Pide una revisión antes de conducir.'],
 ['Verde o amarillo','Posible refrigerante','Detente si se sobrecalienta. Nunca abras el sistema caliente.'],
 ['Ámbar','Aceite o líquido de frenos','Si está cerca de una rueda o cambia el frenado, no conduzcas. Pide una grúa.'],
 ['Otro','Líquido desconocido','No lo toques ni lo huelas de cerca. Pide una revisión antes de conducir.']
 ];
 FLUID_LEAK_COLORS.forEach((f,i)=>{[f.label,f.likelyFluid,f.note]=fluidos[i]});
 renderDashLights();el('symptom-notes').placeholder='Por ejemplo, escucho un chirrido al frenar.';
 
 document.documentElement.lang='es';
 const dict=new Map(`Home|Inicio
Triage This Light|Revisar esta luz
Find a Shop →|Buscar taller →
Pull Over / Tow Recommended|Detente y pide una grúa
Lower urgency · Verify before driving|Menor urgencia · Verifica antes de conducir
Schedule Service Soon|Solicita servicio pronto
Use while safely parked. CarSense helps you prepare questions for a certified technician. It cannot diagnose your vehicle or verify driving safety.|Usa la aplicación al estacionarte con seguridad. CarSense te ayuda a preparar preguntas para el técnico. No diagnostica ni confirma si es seguro conducir.
Shops|Talleres
Codes|Códigos
Symptoms|Síntomas
Lights|Luces
Service|Servicio
Saved|Guardado
No vehicle set (optional)|Sin vehículo (opcional)
Garage|Garaje
Tap to decode VIN or pick Year, Make, Model & Engine|Introduce el VIN o elige año, marca, modelo y motor
Set Up|Configurar
Clear|Quitar
Car care, one step at a time|Cuida tu auto paso a paso
CarSense offers possible next checks. It is not a certified technician and cannot diagnose your vehicle or certify it is safe to drive.|CarSense sugiere qué revisar. No es un técnico certificado y no puede diagnosticar ni garantizar que sea seguro conducir.
Explain a scanner code|Explicar un código
Enter one or more codes from a scan tool (e.g. P0420, or P0171 + P0174).|Introduce uno o más códigos del escáner (ej. P0420 o P0171 + P0174).
+ Add|+ Agregar
Translate Code|Explicar código
Try common single or multi-code examples|Prueba estos ejemplos
Organizing your clues.|Organizando tus pistas.
Describe a problem|Describe el problema
Tell us what you're noticing—no car jargon needed.|Cuéntanos qué notas con tus propias palabras.
1. What are you noticing?|1. ¿Qué notas?
What color is the fluid?|¿De qué color es el líquido?
Tap a swatch|Elige un color
2. When does it happen?|2. ¿Cuándo sucede?
(select all that apply)|(elige todas las opciones que correspondan)
3. Describe it in your own words|3. Descríbelo con tus palabras
(optional)|(opcional)
Check My Symptom|Revisar el síntoma
Organizing your observations|Organizando tus observaciones
Dashboard Light Decoder|Luces del tablero
Tap the symbol lit up on your dashboard for instant safety guidance.|Elige el símbolo que aparece en el tablero para ver recomendaciones.
All Lights|Todas
Red (Urgent)|Rojo (urgente)
Yellow / Amber|Amarillo
Maintenance & recalls|Servicio y campañas
Set Up My Vehicle|Agregar mi vehículo
Log Book|Registro
Manuals & specs|Manuales
NHTSA Recalls|Campañas
Service bulletins|Boletines
Maintenance Log Book|Registro de mantenimiento
Current Odometer (mi)|Millas actuales
Update|Actualizar
Log Completed Maintenance|Registrar mantenimiento
Maintenance Service|Servicio
Date Completed|Fecha
Mileage When Done|Millas al terminar
Interval (Miles)|Intervalo (millas)
Or Time (Months)|O tiempo (meses)
Notes / Shop / Fluid Used|Notas / taller / líquido
(Optional)|(opcional)
Save to Log Book|Guardar
Saved Reports|Informes guardados
Keep these handy when talking to your repair shop.|Tenlos a mano para hablar con tu taller.
Shop Sheet|Hoja para el taller
My Garage & Vehicle|Mi garaje
Save multiple household vehicles & switch anytime|Guarda varios vehículos y cambia cuando quieras
Saved in My Garage|En mi garaje
+ Add Another Vehicle|+ Agregar vehículo
VIN Decoder|Usar VIN
Scan a VIN photo|Escanear VIN
Manual Entry|Entrada manual
17-Character VIN|VIN de 17 caracteres
Decode VIN|Consultar VIN
Try Sample VIN|Probar ejemplo
Where do I find my VIN?|¿Dónde encuentro el VIN?
Year|Año
Make|Marca
Model|Modelo
Trim|Versión
Drivetrain|Tracción
Engine|Motor
Current Mileage|Millas actuales
Save as My Vehicle|Guardar como mi vehículo
Quick Presets|Ejemplos
Find the vehicle manual|Buscar el manual del vehículo
Not Sure / Skip|No sé / Omitir
Save Vehicle|Guardar vehículo
Driver Shop Handoff Sheet|Hoja para el taller
Copy Summary|Copiar resumen
Print|Imprimir
No Start|No arranca
Strange Noise|Ruido extraño
Vibration|Vibración
Power Loss|Pérdida de potencia
Warning Light|Luz de alerta
Fluid Leak|Fuga
Smoke or Smell|Humo u olor
Brakes|Frenos
Steering|Dirección
Shifting|Cambios
Overheating|Sobrecalentamiento
Electrical|Sistema eléctrico
Cold start|Motor frío
At idle|Al ralentí
Accelerating|Al acelerar
Cruising|En marcha
Braking|Al frenar
Turning|Al girar
Over bumps|En baches
When warm|En caliente
After parking|Al estacionar
Intermittent|Intermitente
Constant|Constante
Possibilities to explore|Posibilidades a explorar
Save Report|Guardar informe
What to observe while parked|Qué observar al estacionar
Find service notices|Buscar boletines
Find my maintenance schedule|Buscar mi programa de mantenimiento
Check model recalls|Ver campañas del modelo
Copy VIN|Copiar VIN
Find a Repair Shop|Buscar un taller
Shop Type|Tipo de taller
Best Match|Mejor opción
Dealership|Concesionario
Find Repair Shops Near Me|Buscar talleres cerca`.split('\n').map(s=>s.split('|')));
 function apply(n){
 if(n.nodeType===3){const t=n.data.trim();if(dict.has(t)&&!n.parentElement?.closest('script,style,input,option,textarea,.cs,.preserve'))n.data=n.data.replace(t,dict.get(t));return}
 if(n.nodeType===1)for(const child of n.childNodes)apply(child)
 }
 el('scope').textContent=dict.get(el('scope').textContent)||el('scope').textContent;
 apply(document.body);
 new MutationObserver(items=>{for(const i of items)for(const n of i.addedNodes)apply(n)}).observe(document.body,{subtree:true,childList:true})
}