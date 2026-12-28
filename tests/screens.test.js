const fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom'),test=require('node:test'),assert=require('node:assert/strict');
test('screen flow with a guest garage and no network',async()=>{
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.org',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,ctx=dom.getInternalVMContext();
 w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
 const id=x=>w.document.getElementById(x);
 try{
  for(const n of ['care','library','app','vault','start'])vm.runInContext(fs.readFileSync('src/'+n+'.js','utf8'),ctx,{filename:n});
  w.persistVehicle({year:'2024',make:'Ford',model:'F-250',mileage:'50000'});
  for(const k of ['home','code','service','lights','symptom','saved'])w.switchTab(k);
  w.switchTab('service');w.switchServiceSubTab('recalls');
  assert.equal(id('vin-copy-row').hidden,true);
  w.switchServiceSubTab('log');id('log-date').value='2020-01-31';id('log-interval-months').value='1';
  w.addMaintenanceLogEntry({preventDefault(){}});
  assert.match(id('log-upcoming-section').textContent,/Overdue/);
  w.switchTab('symptom');w.selectCategory('Fluid Leak');id('symptom-notes').value='Gasoline is leaking under my truck';
  await w.handleSymptomTriage();assert.match(id('symptom-result').textContent,/Stop safely/);
  w.switchTab('code');id('code-risk').value='none';id('obd-input').value='P0420 + P1234';
  await w.handleCodeLookup({preventDefault(){}});
  assert.match(id('code-result').textContent,/Outside the built-in list/);
  for(const page of ['guide','backup','privacy','garage','terms','kit','usage'])w.go(page);
  assert.ok(w.inspectBackup(w.snapshot()));
 }finally{w.close()}
});
