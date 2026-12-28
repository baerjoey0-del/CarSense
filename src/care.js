// Pure rules shared by the maintenance dashboard and reminders.
function dueDate(iso,months){
  if(!iso||!months)return '';
  const [year,month,day]=iso.split('-').map(Number);
  const last=new Date(Date.UTC(year,month-1+Number(months)+1,0));
  last.setUTCDate(Math.min(day,last.getUTCDate()));
  return last.toISOString().slice(0,10);
}
function serviceStatus(entry,odo,now){
  const miles=Number(entry.intervalMiles)>0?+entry.mileage + +entry.intervalMiles:0;
  const date=dueDate(entry.date,entry.intervalMonths);
  const days=date?Math.round((Date.parse(date)-Date.parse(now))/86400000):Infinity;
  const remaining=miles&&odo>0?miles-odo:Infinity;
  const rank=days<0||remaining<0?0:days===0||remaining===0?1:
    days<=30||remaining<=Math.min(1000,entry.intervalMiles*.2)?2:
    date||Number.isFinite(remaining)?3:4;
  return {miles,date,days,remaining,rank};
}
function latestServices(logs,odo,now){
  const seen=new Map();
  for(const row of [...logs].sort((a,b)=>b.date.localeCompare(a.date)||b.mileage-a.mileage)){
    const key=row.service.trim().toLowerCase();
    if(!seen.has(key))seen.set(key,{row,...serviceStatus(row,odo,now)});
  }
  return [...seen.values()].sort((a,b)=>a.rank-b.rank||a.days-b.days||a.remaining-b.remaining);
}
function serviceCard(entry,odo){
  const {date,miles,days,remaining,rank}=serviceStatus(entry,odo,today());
  const label=[T('Overdue','Vencido'),T('Due now','Pendiente'),T('Due soon','Próximo'),T('On track','Al día'),
    miles?T('Enter mileage','Ingresa millas'):T('Set interval','Sin intervalo')][rank];
  const tone=['#b91c1c','#b91c1c','#92400e','#116048','#475569'][rank];
  function distance(n,unit){
    return n===0?label:Math.abs(n).toLocaleString()+' '+unit+' '+(n<0?T('overdue','de retraso'):T('left','restantes'));
  }
  const lines=[];
  if(date)lines.push(formatDisplayDate(date)+' · '+distance(days,T('days','días')));
  if(miles)lines.push(miles.toLocaleString()+' mi · '+(odo>0?distance(remaining,'mi'):T('Update odometer','Actualiza las millas')));
  if(!lines.length)lines.push(T('Check your manual for the interval.','Consulta el intervalo en el manual.'));
  if(miles&&!odo&&date)lines.push(T('Date only until you enter mileage.','Solo fecha hasta ingresar las millas.'));
  return {statusBadge:'<span class="rounded-lg px-2 py-1 text-white text-xs font-bold shrink-0" style="background:'+tone+'">'+label+'</span>',
    remainingLine:lines.join('  /  '),progressPct:miles&&odo?Math.min(100,Math.max(0,(odo-entry.mileage)*100/entry.intervalMiles)):0,
    barColor:rank<2?'bg-rose-500':rank===2?'bg-amber-500':'bg-emerald-500'};
}
// Never infer permission to drive. Fire advice takes priority over all other answers.
function riskLevel(input,category,answer,flashing=false){
  const words=input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ');
  if(answer==='fire'||/\b(fire|flames?|flamas?|llamas?|fuego|incendio|ablaze|burning up)\b/.test(words))return 'fire';
  if(answer==='danger'||answer==='unsure'||flashing||['Brakes','Steering','Overheating','Smoke or Smell'].includes(category))return 'stop';
  if(/\b(gas|gasol\w*|gazoline|gasline|gass|petrol|dies[ea]l|fuel|feul|combustible|nafta|gasoleo|gasoil|humo|smok\w*|smokey|smell\w*|burn\w*|quemad\w*|olor|brak\w*|breaks|steer\w*|overheat\w*|over heat\w*|steam|flash\w*|blink\w*|oil pressure|oil light|red light|hot gauge|temp light|fren\w*|direccion|sobrecal\w*|parpad\w*|presion de aceite|luz de aceite|luz roja|vapor|flat|blow ?out|blew|blown|shredded|burst|revent\w*|pinch\w*|ponch\w*|sin aire|won t stop|cannot stop|can t stop|no para|wheel wobble|lost control|stall\w*|se apaga)\b/.test(words))return 'stop';
  return 'unknown';
}
function emergencyText(level){
  if(level==='fire')return T('Possible fire. If moving, pull over safely and turn off the engine. Get everyone out and at least 100 feet away from the vehicle and traffic. Call 911 in the U.S. Do not open the hood or go back.','Posible incendio. Detente en un lugar seguro y apaga el motor. Salgan todos y aléjense al menos 30 metros del vehículo y del tráfico. Llama al 911 en EE. UU. No abras el capó ni regreses.');
  return T('If moving, pull over safely. Switch off and do not restart. Stay away from traffic, fumes, flames and sparks. Do not try to recreate the problem. Call roadside assistance or a tow. For immediate danger, move away and call emergency services.','Si estás en marcha, detente en un lugar seguro. Apaga el motor y no lo vuelvas a arrancar. Aléjate del tráfico, vapores y chispas. No repitas la falla. Pide asistencia o grúa. En peligro inmediato, aléjate y llama a emergencias.');
}
function safetyQuestion(id){
  return '<fieldset class="cs panel"><legend class="font-bold">'+T('Before you continue','Antes de continuar')+'</legend><p>'+
    T('While parked, check for fire, smoke, a fuel smell or leak, brake or steering changes, a damaged tire, overheating, a red or flashing warning or loss of control.','Con el auto estacionado, ¿hay fuego, humo, olor o fuga de combustible, problemas de frenos o dirección, llanta dañada, sobrecalentamiento, aviso rojo o intermitente o pérdida de control?')+
    '</p><label>'+T('Any of these signs?','¿Alguna de estas señales?')+'<select id="'+id+'-risk" onchange="riskNotice(this)">'+
    [['',T('Choose one…','Elige…')],['fire',T('Fire or flames','Fuego o llamas')],['danger',T('Yes','Sí')],['unsure',T('I’m unsure','No sé')],['none',T('None noticed','Ninguna')]].map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')+
    '</select></label><div role="alert"></div></fieldset>';
}
function riskNotice(field){
  const level=field.value;
  field.parentElement.nextElementSibling.innerHTML=!level||level==='none'?'':note(emergencyText(level),true);
}
function requireSafety(id,description=''){
  const field=el(id+'-risk');
  const level=riskLevel(description,id==='symptom'?state.selectedCategory:'',field.value,id==='symptom'&&state.selectedCategory==='Warning Light'&&interview[0]?.i===1);
  if(level!=='unknown')return level;
  if(field.value==='none')return level;
  field.focus();field.scrollIntoView({block:'center'});
  showToast(T('Answer the safety question first.','Contesta la pregunta de seguridad.'));
  return '';
}
