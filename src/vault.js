// Data is usable in guest mode. Only a user action can start a cloud session.
let generation=0, syncJob=null, frozen=false;
const notifyChange=()=>{generation++;scheduleSync()};
function writeRecords(pairs){
  const old=[];
  try{
    if(frozen||localStorage.getItem('carsense.locked'))throw Error('Locked');
    for(const [key,raw] of pairs){
      const prior=localStorage.getItem(key);
      if(prior===raw)continue;
      old.push([key,prior]);
      if(raw===null)localStorage.removeItem(key);else localStorage.setItem(key,raw);
      if(localStorage.getItem(key)!==raw)throw Error('Save failed');
    }
    if(old.length)notifyChange();
    return true;
  }catch{
    for(const [key,value] of old.reverse())try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)}catch{}
    const banner=el('write-error');
    if(banner)banner.hidden=false;
    showToast(T('Not saved. Keep this page open.','No guardado. Mantén la página abierta.'));
    return false;
  }
}
function garageRow(){return [STORAGE_KEYS.GARAGE,JSON.stringify({garage:state.garage,activeVehicleId:state.activeVehicleId})]}
function logRow(){return [STORAGE_KEYS.MAINT_LOGS,JSON.stringify(state.maintLogs)]}
function saveGarageState(){
  if(writeRecords([garageRow()]))return true;
  loadGarageState();return false;
}
function saveMaintenanceData(){return writeRecords([logRow()])}
function saveReportsToStorage(){
  if(!writeRecords([[STORAGE_KEYS.SAVED,JSON.stringify(state.savedReports)]])){loadSavedReports();return false}
  updateSavedCountBadge();
  if(state.activeTab==='saved')renderSavedList();
  return true;
}
function persist(){
  if(writeRecords([['carsense.book',JSON.stringify(book)],['carsense.prefs',JSON.stringify(prefs)]]))return true;
  book=readLocal('carsense.book',{});
  return false;
}
function downloadHistory(){
 const key=getVehicleMaintKey();
 const lines=[getVehicleString(),formatMileage(state.vehicle.mileage),'',
 ...(state.maintLogs[key]||[]).map(x=>[x.date,x.service,x.mileage+' mi',x.notes].join(' · ')),
 ...records().expenses.map(x=>[x.date,x.name,money(x.cost)].join(' · '))];
 download(new Blob([lines.join('\n')],{type:'text/plain'}),'Service-'+today()+'.txt');
}
function receiptFields(){
  return `<label>${T('Link to a service','Vincular al servicio')}<select id="receipt-log"><option value="">—</option>${(state.maintLogs[getVehicleMaintKey()]||[]).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.date+' · '+x.service)+'</option>').join('')}</select></label>
  <label>${T('Shop','Taller')}<input id="receipt-shop" maxlength="100"></label>
  <div class="row"><label>${T('Paid ($)','Pago ($)')}<input type="number" inputmode="decimal" min="0" step=".01" id="receipt-cost"></label>
  <label>${T('Date','Fecha')}<input id="receipt-day" type="date" value="${today()}"></label></div>`;
}
async function storePic(file){
  if(!file||!state.vehicle||frozen)return;
  const car=scopeKey(),service=el('receipt-log'),log=service.value;
  const cost=el('receipt-cost').value,shop=el('receipt-shop').value.trim(),date=el('receipt-day').value;
  if(!date||!el('receipt-cost').checkValidity())return showToast('Check the amount and date');
  const label=[date,shop,log&&service.selectedOptions[0].text,cost&&money(+cost),el('pic-note').value.trim()].filter(Boolean).join(' · ');
  try{
    const data=await photoData(file,1500,.84);
    if(car!==scopeKey()||frozen||localStorage.getItem('carsense.locked'))return;
    await picAction(s=>s.add({id:crypto.randomUUID(),car,log,shop,date,cost,label,data,kind:'receipt'}));
    notifyChange();if(car===scopeKey())garagePage();showToast(T('Receipt saved on this device','Recibo guardado en este dispositivo'));
  }catch{showToast(T('Could not save receipt. Keep the original.','No se guardó. Conserva el original.'))}
}
async function gallery(){
 const dest=el('gallery');if(!dest)return;
 const query=(el('receipt-filter')?.value||'').toLowerCase();
 const ticket=dest.dataset.filter=query;
 try{
  const pics=await picAction(s=>s.index('car').getAll(scopeKey()));
  if(dest.dataset.filter!==ticket)return;
  dest.replaceChildren();
  for(const pic of pics){
   if(!receiptOnly(pic)||!pic.label.toLowerCase().includes(query))continue;
   const block=document.createElement('details');
   block.innerHTML=`<summary>${esc(pic.label)}</summary><img alt="Receipt" loading="lazy"><a download="CarSense-receipt.jpg" class="btn">${T('Download','Descargar')}</a><button class="btn red">${T('Remove','Eliminar')}</button>`;
   block.querySelector('img').src=block.querySelector('a').href=pic.data;
   block.querySelector('button').onclick=async()=>{
     if(confirm(T('Delete this local image?','¿Eliminar la foto?')))try{await picAction(s=>s.delete(pic.id));notifyChange();gallery()}catch{showToast('Removal failed')}
   };dest.append(block);
  }
  if(!dest.children.length)dest.textContent=T('No matching receipts','No hay recibos');
 }catch{dest.textContent=T('Browser receipt storage unavailable','No hay almacenamiento para recibos')}
}
async function removeGarageVehicle(id){
  if(!confirm(T('Remove this vehicle and permanently erase its local service history, reports, expenses, reminders and receipts? Back up first. A cloud copy remains until replaced or deleted.','¿Eliminar este vehículo, historial, informes, gastos, avisos y recibos locales? Guarda una copia primero. La nube se gestiona por separado.')))return;
  const before=snapshot(), old=state.activeVehicleId;
  state.garage=state.garage.filter(x=>x.id!==id);
  if(old===id)state.activeVehicleId=state.garage[0]?.id??null;
  state.vehicle=state.garage.find(x=>x.id===state.activeVehicleId)||null;
  delete book[id];delete state.maintLogs[id];delete state.maintSchedules[id];
  state.savedReports=state.savedReports.filter(x=>x.vehicleId!==id);
  const ok=writeRecords([garageRow(),logRow(),[STORAGE_KEYS.SAVED,JSON.stringify(state.savedReports)],
    [STORAGE_KEYS.MAINT_SCHEDULES,JSON.stringify(state.maintSchedules)],['carsense.book',JSON.stringify(book)],[STORAGE_KEYS.VEHICLE,null]]);
  if(!ok){loadGarageState();loadMaintenanceData();loadSavedReports();book=readLocal('carsense.book',{});return}
  try{
    await picAction(s=>{const r=s.index('car').openKeyCursor(IDBKeyRange.only(id));r.onsuccess=()=>{const c=r.result;if(c){s.delete(c.primaryKey);c.continue()}};return r});
  }catch{
    writeRecords(before.values.map((v,i)=>[storageNames[i],v]));alert('Receipt removal failed. Check local records before trying again.');location.reload();return
  }
  updateVehicleUI();renderGarageList();prefillVehicleModalFields(state.vehicle);showToast('Removed from this device');
}
function to64(bytes){
 let out='';const b=new Uint8Array(bytes);
 for(let n=0;n<b.length;n+=16384)out+=String.fromCharCode(...b.subarray(n,n+16384));
 return btoa(out);
}
const un64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function passKey(secret,salt){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(payload,secret){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new TextEncoder().encode(JSON.stringify(payload));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await passKey(secret,salt),bytes);
 return {format:'carsense-sealed-1',iv:to64(iv),salt:to64(salt),data:to64(data)};
}
async function unseal(box,secret){
 if(box?.format!=='carsense-sealed-1')throw Error('Unknown encrypted file');
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(box.iv)},await passKey(secret,un64(box.salt)),un64(box.data));
 return JSON.parse(new TextDecoder().decode(data));
}

const cloudURL='https://rwmeqkeshqrxgfmjwzqr.supabase.co',publicKey='sb_publishable_uYIGX_-8XSBaD5mvKWmO4A_H_AicrDM';
const storageNames=[STORAGE_KEYS.GARAGE,STORAGE_KEYS.MAINT_LOGS,STORAGE_KEYS.MAINT_SCHEDULES,STORAGE_KEYS.SAVED,'carsense.book','carsense.prefs'];
function snapshot(){return {format:'carsense-v2',time:new Date().toISOString(),values:storageNames.map(k=>localStorage.getItem(k))}}
function inspectBackup(s){
 if(s?.format!=='carsense-v2'||!Array.isArray(s.values)||s.values.length!==6||JSON.stringify(s).length>65000000)throw Error();
 const data=s.values.map(v=>{if(v!==null&&typeof v!=='string')throw Error();return JSON.parse(v,(k,o)=>{if(['__proto__','prototype','constructor'].includes(k))throw Error();return o})});
 let [g,l,m,r,b,p]=data;
 if(g&&(!Array.isArray(g.garage)||g.garage.some(x=>!/^veh_\d+$/.test(x?.id)||typeof x.model!=='string'||typeof x.make!=='string'))||p&&(!Array.isArray(p.tools)||p.tools.some(i=>!Number.isInteger(i)))||r&&(!Array.isArray(r)||r.some(x=>!x?.data||typeof x.title!=='string'||!['code','symptom'].includes(x.type)))||[l,m].some(v=>v&&Object.values(v).some(a=>!Array.isArray(a)||a.some(x=>typeof x?.service!=='string')))||b&&Object.values(b).some(x=>!x?.jobs||!x.checks||![x.items,x.reminders,x.expenses].every(Array.isArray)||Object.values(x.jobs).some(j=>!Number.isInteger(j?.step)||j.step<0||j.step>5)))throw Error();
 if(s.pictures&&(!Array.isArray(s.pictures)||s.pictures.some(x=>!x||typeof x.id!=='string'||x.id==='locked'||typeof x.car!=='string'||typeof x.label!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(x.data))))throw Error('Invalid receipt');
 if(l&&Object.values(l).some(rows=>rows.some(x=>!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isFinite(+x.mileage))))throw Error('Invalid service');
 return s;
}
async function shareFamily(){
 if(!state.vehicle)return openVehicleModal();
 const v=state.vehicle;
 const text=[getVehicleString(),formatMileage(v.mileage),...records().reminders.map(r=>r.date+' '+r.name),...(state.maintLogs[v.id]||[]).map(r=>r.date+' '+r.service+' '+r.mileage+' mi')].join('\n');
 if(navigator.share){try{await navigator.share({title:'CarSense',text});return}catch(e){if(e.name==='AbortError')return}}
 download(new Blob([text],{type:'text/plain'}),'CarSense-family.txt')
}

async function collect(include){
 const s=snapshot();
 if(include)s.pictures=(await picAction(x=>x.getAll())).filter(receiptOnly);
 return inspectBackup(s);
}
async function replaceLocal(s,unlock=false){
 inspectBackup(s);
 if(!unlock&&!confirm('Backup from '+new Date(s.time).toLocaleString()+' with '+(s.pictures?.length||0)+' images. Replace local records? Save current data first. Restored images merge with local receipts.'))return;
 stopAuto();
 const old=snapshot();
 if(unlock)localStorage.removeItem('carsense.locked');
 const put=a=>writeRecords(a.values.map((v,i)=>[storageNames[i],v]));
 try{
  if(!put(s))throw Error('Storage is full. Free space and try again.');
  if(s.pictures||unlock)await picAction(store=>{
   for(const x of s.pictures||[])store.put(x);
   return unlock?store.delete('locked'):store.count();
  });
  localStorage.removeItem(STORAGE_KEYS.VEHICLE);
  localStorage.removeItem(CACHE);
  location.reload();
 }catch(e){
  put(old);
  if(unlock)localStorage.setItem('carsense.locked','1');
  throw e;
 }
}
function eraseStrings(){
 for(const k of [...storageNames,STORAGE_KEYS.VEHICLE,CACHE,PAUSE,USE,'carsense.last','carsense.owner'])localStorage.removeItem(k);
}
async function protectDevice(){
 const pass=phrase(true);
 if(!confirm('Encrypt and lock all local records and images on this device? Keep the passphrase safe. Unlocking returns them to ordinary browser storage.'))return;
 stopAuto();
 frozen=true;
 try{
  const data=snapshot();
  data.pictures=await picAction(x=>x.getAll());
  inspectBackup(data);
  const box=await seal(data,pass);
  await unseal(box,pass);
  localStorage.setItem('carsense.locked','1');
  try{await picAction(s=>{s.clear();return s.put({id:'locked',box})})}
  catch(e){localStorage.removeItem('carsense.locked');throw e}
  eraseStrings();location.reload();
 }finally{frozen=false}
}
function lockedView(){
 document.getElementById('app-shell').innerHTML=`<main class="cs p-4 overflow-y-auto"><h2>CarSense · Locked</h2><p>Enter your device lock passphrase. Records will return to browser storage until you lock them again.</p><label>Passphrase<input type="password" id="unlock-secret"></label>${btn('Unlock','unlockDevice()','primary wide')}<p role="status" id="lock-msg"></p></main>`;
}
async function unlockDevice(){
 try{
  const row=await picAction(s=>s.get('locked'));
  if(!row){el('lock-msg').textContent='Lock incomplete. No encrypted copy found.';return}
  await replaceLocal(await unseal(row.box,el('unlock-secret').value),true);
 }catch{el('lock-msg').textContent='Check the passphrase and available space. Your encrypted copy is still here.'}
}
function privacyPage(){
 mount(pageTitle(T('Privacy & data','Privacidad y datos'))+
 panel(`<h3>Device & cloud</h3><p>Guest mode stores vehicles, VINs, notes, expenses, reports and receipts in this browser. Anyone using this browser profile may see them, even after sign-out. Clearing website data can erase them. Sign-out stops cloud access. Use Lock before sharing your phone.</p>
 <p>Choosing cloud backup sends an encrypted copy to Supabase. Email and account details are handled by Supabase Auth. Older backups may be unencrypted at the app level until replaced. Receipts are optional. Each account has one current copy. Device and cloud deletion are separate. Downloaded files remain wherever you save them.</p>
 ${btn('Backups, lock & account',"go('backup')",'wide primary')}`)+
 panel(`<h3>When you use online tools</h3><p>Vercel serves CarSense and processes searches. Hosting and search services can receive connection data including IP addresses. VIN decoding sends the VIN to NHTSA. Recall searches send vehicle details. Shop GPS sends coordinates to BigDataCloud for a city or ZIP. You can type a ZIP instead.</p>
 <p>Manual, bulletin and shop searches use Tavily and can include your vehicle, issue and area. Leave personal details out. Search results may be reused for 24 hours. Maps and external links open other providers. Label reading runs in your browser with downloaded OCR software. Dictation may use your browser’s voice service. Family sharing includes service and reminder text.</p>
 ${btn('Manage searches',"go('usage')")}`)+
 panel(`<h3>Terms of use · US beta</h3><p>Use only while safely parked. CarSense organizes observations, provides general education and points to references. It cannot diagnose a vehicle, authorize driving or replace professional inspection. Check the manufacturer’s current information for your vehicle. In immediate danger call emergency services.</p>
 <p>Use only records you have permission to manage. Check imported data before relying on it. Keep independent copies of important records. Online tools and free allowances may change. You control which records you share or delete.</p>`)+
 panel(`<h3>Remove local records</h3><p>This erases all CarSense records and receipt images in this browser. Cloud data is separate.</p>${btn('Erase this device',"act('erase')",'red')}`));
}
function phrase(check=false){
 const value=el('vault-pass')?.value||'';
 if(!value||check&&value.trim().length<12)throw Error('Use a separate passphrase of 12 or more characters.');
 if(check&&value!==el('vault-confirm').value)throw Error('Repeat the same passphrase to protect a new copy.');
 return value;
}
function backupPage(){
 const last=readLocal('carsense.last',null);
 mount(pageTitle(T('Backup & family','Copias y familia'))+
 panel(`<h3>${T('Device security','Seguridad del dispositivo')}</h3><p>New backups use a separate passphrase. Save it somewhere safe. A password reset cannot recover an encrypted copy.</p>
 <label>Backup or lock passphrase<input type="password" autocomplete="off" id="vault-pass"></label>
 <label>Repeat for new copies<input type="password" autocomplete="off" id="vault-confirm"></label>
 <label><input type="checkbox" id="with-images"> Include receipt images in backups</label>
 <small>All vehicles, VINs, reports, expenses, settings and notes are included. Lock always includes images. Unlocking returns records to browser storage.</small>
 ${btn('Download encrypted backup',"act('export')",'wide primary')}
 <label>Restore a trusted file<input type="file" accept=".json" onchange="act('import',this.files[0])"></label>
 ${btn('Lock this device',"act('lock')")} ${btn('Privacy & data',"go('privacy')")}
 <p role="status" id="file-result"></p>`)+
 panel(`<h3>${account?esc(account.email):'Optional cloud backup'}</h3>
 <small>${navigator.onLine?'Online':'Offline'} · ${last?'Last cloud save from here: '+esc(new Date(last).toLocaleString()):'No cloud save recorded here'}</small>
 ${account?`<div id="remote-date"></div>${conflict?btn('Review before replacing cloud copy',"act('review')"):''}<p>Back up all local records to this account. Each upload replaces the cloud copy, including its receipt selection. Restore replaces device records. Download a copy first.</p>
 <div class="row">${btn('Back up now',"act('save')",'primary')}${btn('Restore',"act('restore')")}</div>
 <small>Auto sync is optional during this signed-in session. It uploads changes and asks before loading another device’s changes. Keep this page open until saving finishes.</small>
 ${btn(syncJob?'Stop auto sync':'Start auto sync',syncJob?"act('pause')":"act('auto')",'wide')}
 ${btn('Sign out',"act('out')")} ${btn('Delete cloud copy',"act('remove')",'red')}`:
 `<p>Guest mode works without an account. Signing out leaves device records here.</p>
 <label>Email<input type="email" autocomplete="username" required id="auth-email"></label>
 <label>Password<input type="password" autocomplete="current-password" id="auth-pass"></label>
 ${btn('Sign in',"act('login')",'primary')} ${btn('Create account',"act('signup')")} ${btn('Forgot password?',"act('reset')")}`}
 <div id="factor"></div><p role="status" id="cloud-msg"></p>`)+
 (account?panel(`<h3>Account security</h3><label>New password<input id="new-password" type="password" autocomplete="new-password"></label>
 ${btn('Change password',"act('password')")} ${btn('Set up authenticator',"act('enroll')")}
 <div id="enroll-info"></div><p>Account deletion requires a fresh sign-in. Local records remain.</p>
 ${btn('Delete account',"act('close')",'red')}`):'')+
 panel(`<h3>Family summary</h3><p>Share this vehicle, mileage, service and reminder text. Check for private details before sharing.</p>${btn('Share with family','shareFamily()')}`));
 if(account)refreshRemote();
}

let client,account=null,rev,working=false,pendingFactor,conflict=false;
function flagConflict(){
 stopAuto();conflict=true;
 const warning=el('sync-alert');if(warning)warning.hidden=false;
}
function dbClient(){
 if(!client)client=CarAuth.createClient(cloudURL,publicKey,{auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:true}});
 return client;
}
function message(s,file=false){
 const node=el(file?'file-result':'cloud-msg');
 if(node){node.textContent=s;if(working)node.scrollIntoView({block:'nearest'})}
 else showToast(s);
}
function result({data,error}){if(error)throw error;return data}
async function finishLogin(){
 const auth=dbClient().auth;
 const factors=result(await auth.mfa.listFactors());
 if(factors.totp.length&&result(await auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel!=='aal2'){
  pendingFactor=factors.totp[0].id;
  el('factor').innerHTML=challengeMarkup();return;
 }
 account=result(await auth.getUser()).user;rev=undefined;pendingFactor=null;backupPage();
}
function challengeMarkup(){
 return '<label>Authenticator code<input id="totp" autocomplete="one-time-code" inputmode="numeric" maxlength="6"></label>'+btn('Verify',"act('verify')",'primary');
}
async function refreshRemote(){
 const user=account;
 try{
  const remote=result(await dbClient().from('garage_backups').select('revision,saved_at').eq('owner',user.id).maybeSingle());
  if(account!==user)return;
  if(rev===undefined)rev=remote?.revision||null;
  if(el('remote-date'))el('remote-date').textContent=remote?'Cloud copy: '+new Date(remote.saved_at).toLocaleString():'No cloud copy';
  if(rev!==(remote?.revision||null)){
   flagConflict();throw Error('Another device changed this backup. Download your local records, then restore or sign in again to review.')
  }
 }catch(e){message(e.message)}
}
function stopAuto(){if(syncJob){clearTimeout(syncJob.timer);clearInterval(syncJob.poll)}syncJob=null}
function scheduleSync(){
 if(!syncJob)return;
 clearTimeout(syncJob.timer);
 syncJob.timer=setTimeout(()=>{if(!syncJob||!navigator.onLine)return;if(working)return scheduleSync();act('push')},3000);
}
async function upload(secret,images,job){
 const owner=account.id,version=generation,expected=rev;
 if(conflict)throw Error('Review the cloud changes before uploading.');
 if(expected===undefined)throw Error('Check the cloud copy before saving.');
 const payload=await collect(images);
 const box=await seal(payload,secret);
 if(box.data.length>7800000)throw Error('Cloud copy too large. Download a file with images before saving a smaller backup.');
 if(job&&job!==syncJob)return;
 if(version!==generation)throw Error('Records changed while saving. Retry with the latest records.');
 const row={owner,snapshot:box,revision:crypto.randomUUID(),saved_at:new Date().toISOString()};
 const db=dbClient().from('garage_backups');
 const rows=result(await (expected?db.update(row).eq('owner',owner).eq('revision',expected):db.insert(row)).select('revision'));
 if(!rows.length){flagConflict();throw Error('Cloud copy changed. Review it before replacing it.')}
 rev=row.revision;putLocal('carsense.last',row.saved_at);
 message('Encrypted backup saved · '+(images?payload.pictures.length+' receipts':'records only'));
 if(el('remote-date'))el('remote-date').textContent='Cloud copy: '+new Date(row.saved_at).toLocaleString();
 return version;
}
async function act(op,file){
 if(working)return;
 working=true;
 const local=['export','import','lock','erase'].includes(op);
 try{
  const include=!!el('with-images')?.checked;
  if(op==='export'){
   const secret=phrase(true),box=await seal(await collect(include),secret);
   const blob=new Blob([JSON.stringify(box)],{type:'application/json'});
   if(blob.size>80000000)throw Error('File too large. Download receipts separately.');
   download(blob,'CarSense-'+today()+'.json');message('Download started. Verify the file before clearing this browser.',true);return
  }
  if(op==='import'){
   if(!file)return;
   if(file.size>80000000)throw Error('File exceeds 80 MB');
   const raw=JSON.parse(await file.text());
   await replaceLocal(raw.format==='carsense-v2'?raw:await unseal(raw,phrase()));return
  }
  if(op==='lock'){await protectDevice();return}
  if(op==='erase'){
   if(prompt('Type ERASE to permanently remove all local records, including receipts. Cloud copies will remain.')!=='ERASE')return;
   stopAuto();frozen=true;
   await picAction(s=>s.clear());eraseStrings();location.reload();return
  }
  const api=dbClient(),auth=api.auth;
  if(['login','signup','reset'].includes(op)){
   const email=el('auth-email').value.trim(),password=el('auth-pass').value;
   if(!el('auth-email').checkValidity())throw Error('Enter your email.');
   if(op==='reset'){
    result(await auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'}));message('Check your email for a reset link.');return
   }
   if(password.length<(op==='login'?8:12))throw Error('Use 12+ characters for a new account.');
   const data=result(await (op==='login'?auth.signInWithPassword({email,password}):auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/'}})));
   el('auth-pass').value='';
   if(!data.session){message('Check your email to confirm, then sign in.');return}
   await finishLogin();return
  }
  if(op==='verify'){
   const code=el('totp').value.trim();
   result(await auth.mfa.challengeAndVerify({factorId:pendingFactor,code}));
   await finishLogin();message('Authenticator verified. Keep access to your authenticator.');return
  }
  if(!account)throw Error('Sign in first.');
  if(op==='enroll'){
   const factors=result(await auth.mfa.listFactors());
   if(factors.totp.length)throw Error('An authenticator is already active.');
   for(const f of factors.all.filter(f=>f.factor_type==='totp'&&f.status==='unverified'))result(await auth.mfa.unenroll({factorId:f.id}));
   const factor=result(await auth.mfa.enroll({factorType:'totp',issuer:'CarSense'}));
   pendingFactor=factor.id;
   el('enroll-info').innerHTML='<p>Enter this setup key in your authenticator app. Keep a secure copy before verifying. Losing it can lock you out.</p><code>'+esc(factor.totp.secret)+'</code>'+challengeMarkup();
   return
  }
  if(op==='password'){
   const password=el('new-password').value;
   if(password.length<12)throw Error('Use at least 12 characters.');
   result(await auth.updateUser({password}));el('new-password').value='';message('Password changed.');return
  }
  if(op==='out'||op==='close'){
   if(op==='close'){
    if(prompt('Type DELETE to permanently delete your CarSense account and its cloud copy. Local data remains.')!=='DELETE')return;
    result(await api.rpc('close_carsense_account'));
   }
   stopAuto();account=null;rev=undefined;
   try{await auth.signOut({scope:'local'})}finally{location.reload()}return
  }
  if(op==='review'){
   if(confirm('After comparing both copies, use this device as the source? The next upload will replace the latest cloud copy.')){
    rev=undefined;conflict=false;el('sync-alert').hidden=true;await refreshRemote();
   }
   return
  }
  if(op==='pause'){stopAuto();backupPage();return}
  if(op==='push'){if(syncJob)await upload(syncJob.secret,syncJob.images,syncJob);return}
  if(op==='restore'){
   const row=result(await api.from('garage_backups').select('snapshot').eq('owner',account.id).single());
   await replaceLocal(row.snapshot.format==='carsense-v2'?row.snapshot:await unseal(row.snapshot,phrase()));return
  }
  if(op==='remove'){
   if(!rev||!confirm('Delete your cloud copy permanently? Local records remain.'))return;
   stopAuto();
   const rows=result(await api.from('garage_backups').delete().eq('owner',account.id).eq('revision',rev).select('revision'));
   if(!rows.length)throw Error('Backup changed. Review the latest copy.');
   rev=null;localStorage.removeItem('carsense.last');backupPage();message('Cloud copy removed');return
  }
  if(op==='save'||op==='auto'){
   const secret=phrase(true);
   if(conflict)throw Error('Review changes from another device first.');
   if(!confirm('Upload ALL records on this device including VINs '+(include?'and receipt images':'WITHOUT images')+' to '+account.email+'? This replaces any cloud copy.'+(op==='auto'?' Future edits upload during this session.':'')))return;
   stopAuto();
   const v=await upload(secret,include);
   if(op==='auto'){
    syncJob={secret,images:include,poll:setInterval(()=>{if(!working&&navigator.onLine)refreshRemote()},60000)};
    if(v!==generation)scheduleSync();
    backupPage();message('Auto sync active while signed in. Check here before closing.');
   }
  }
 }catch(e){
  frozen=false;
  if(op==='push'){flagConflict();}
  message((op==='push'?'Auto sync paused. ':'')+(e.name==='OperationError'?'Check your passphrase or file.':e.message||'Could not complete this action.'),local);
 }finally{working=false}
}
async function acceptLink(){
 const hash=new URLSearchParams(location.hash.slice(1));
 if(!hash.has('access_token')&&!hash.has('error_description'))return;
 history.replaceState(null,'',location.pathname);
 go('backup');
 try{
  if(hash.has('error_description'))throw Error('Link expired or invalid. Request another email.');
  result(await dbClient().auth.setSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')}));
  await finishLogin();
  if(hash.get('type')==='recovery'&&account){message('Choose a new account password under Account security.');el('new-password').focus()}
 }catch(e){message(e.message)}
}
window.addEventListener('storage',e=>{
 if(e.key==='carsense.locked'||e.key===null)location.reload();
 else if(storageNames.includes(e.key)){stopAuto();frozen=true;el('tab-conflict').hidden=false}
});

window.addEventListener('online',()=>{if(syncJob)scheduleSync()});
