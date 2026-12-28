// Sources describe monitor families. No fitment is inferred from a code alone.
const monitorPDF='https://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM1300.pdf#page=';
const hybridPDF='https://www.fordservicecontent.com/Ford_Content/catalog/motorcraft/OBDSM1402_HEV.pdf#page=';
const monitors=[
 ['P0102 P0103','Airflow sensor signal','Señal de flujo de aire',hybridPDF+127],
 ['P0107 P0108','Intake pressure sensor signal','Señal de presión de admisión',monitorPDF+146],
 ['P0112 P0113','Intake air temperature signal','Señal de temperatura del aire','https://www.fordservicecontent.com/Ford_Content/Catalog/OBDII/OBD-Operations-Summary-Gasoline-2020-2023-Update.pdf#page=122'],
 ['P0506 P0507','Idle speed compared with target','Ralentí frente al objetivo',monitorPDF+200],
 ['P0299 P0234','Boost pressure compared with target','Presión de sobrealimentación',monitorPDF+157]
];
const extraMonitors=new Map();
for(const [codes,en,sp,url] of monitors)codes.split(' ').forEach((code,i)=>extraMonitors.set(code,[en+(i?' · high':' · low'),sp+(i?' · alta':' · baja'),url]));
for(let i=1;i<=10;i++)extraMonitors.set('P02'+String(i).padStart(2,'0'),['Injector circuit '+i,'Circuito de inyector '+i,monitorPDF+200]);
for(let i=1;i<=4;i++)extraMonitors.set('P035'+i,['Ignition coil circuit '+String.fromCharCode(64+i),'Circuito de bobina '+String.fromCharCode(64+i),hybridPDF+133]);
for(const [code,n] of [['P0135',1],['P0141',2]])extraMonitors.set(code,['Oxygen sensor heater · bank 1, sensor '+n,'Calentador de oxígeno · banco 1, sensor '+n,'https://www.fordservicecontent.com/ford_content/catalog/motorcraft/OBDSM500_HEV.pdf#page=32']);
function extraCode(code){
 const row=extraMonitors.get(code);
 if(!row)return null;
 return {meaning:T(row[0],row[1]),possible:T('Ask for the factory test for this system before selecting parts.','Pide la prueba del fabricante antes de elegir piezas.'),question:T('Which test confirmed the cause for this engine?','¿Qué prueba confirmó la causa para este motor?')};
}
// A licensed adapter can populate exact entries after fitment and rights review.
const licensedCatalog=[];
function licensedEntry(vehicle,code){
 if(!vehicle?.engine||!vehicle?.trim)return null;
 return licensedCatalog.find(x=>x.code===code&&x.edition&&x.market==='US'&&x.reviewed&&
  ['year','make','model','trim','engine'].every(k=>vehicle[k]&&vehicle[k]===x[k]));
}
function monitorReferences(codes){
 const urls=new Map();
 for(const code of codes||[]){
  const url=extraMonitors.get(code)?.[2];
  if(url)urls.set(url,[...(urls.get(url)||[]),code]);
 }
 return urls.size?'<div class="cs panel"><b>'+T('Monitor examples · Ford','Ejemplos de monitores · Ford')+'</b><small>'+T('General reference only. Editions and engines vary.','Referencia general. Varía por edición y motor.')+'</small>'+[...urls].map(([url,list])=>link(list.join(', '),url)).join('')+'</div>':'';
}
function offlineStatus(){
 const field=el('offline-state');if(!field)return;
 field.textContent=navigator.onLine?T('Online · search available within limits','En línea · búsquedas limitadas'):T('Offline · local tools only. Reconnect for uploads.','Sin conexión · solo herramientas locales.');
}
window.addEventListener('online',offlineStatus);
window.addEventListener('offline',offlineStatus);
