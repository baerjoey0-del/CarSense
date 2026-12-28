const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({crypto:require('node:crypto').webcrypto,TextEncoder,TextDecoder,atob,btoa,window:{addEventListener(){}},console,localStorage:{getItem(){return null}},document:{getElementById(){return null}}});
for(const file of ['care','library','app','vault'])vm.runInContext(fs.readFileSync('src/'+file+'.js','utf8'),ctx,{filename:file});
test('emergencies in both languages override routine answers',()=>{
 for(const s of ['gasoline is leaking under my truck','gasoline dripping under the car','fuel leak','gas is pouring out','gasoline leaking','my tire blew out','there are flames','oil pressure light','brakes quit','feul leaking','huele a gasolina','no tengo frenos','se reventó una llanta','hay fuego'])assert.notEqual(ctx.riskLevel(s,'Fluid Leak','none'),'unknown',s);
 assert.equal(ctx.riskLevel('flames','Brakes','danger'),'fire');
 assert.equal(ctx.riskLevel('','Warning Light','none',true),'stop');
 assert.equal(ctx.riskLevel('clicking','Strange Noise','unsure'),'stop');
 assert.equal(ctx.riskLevel('clicking','Strange Noise','none'),'unknown');
});
test('calendar and mileage boundaries',()=>{
 assert.equal(ctx.dueDate('2025-01-31',1),'2025-02-28');
 assert.equal(ctx.dueDate('2024-01-31',1),'2024-02-29');
 assert.equal(ctx.dueDate('2024-02-29',12),'2025-02-28');
 const item={mileage:50000,intervalMiles:5000,intervalMonths:1,date:'2025-01-31'};
 for(const [date,odo,expect] of [['2025-03-03',51000,0],['2025-02-28',51000,1],['2025-02-01',55000,1],['2025-02-01',55001,0]])assert.equal(ctx.serviceStatus(item,odo,date).rank,expect);
 assert.equal(ctx.serviceStatus({...item,intervalMiles:0},0,'2025-03-01').rank,0);
});
test('monitor library leaves unknown codes unassigned',()=>{
 for(const c of ['P0300','P0107','P0112','P0201','P0234','P0354','P0507'])assert.ok(ctx.builtIn(c));
 assert.equal(ctx.builtIn('P1234'),null);
});
test('encrypted backup round trip and invalid passphrase',async()=>{
 const payload={test:'á',pictures:[{label:'Receipt'}]};
 const encrypted=await ctx.seal(payload,'test fixture phrase');
 assert.equal(JSON.stringify(await ctx.unseal(encrypted,'test fixture phrase')),JSON.stringify(payload));
 await assert.rejects(ctx.unseal(encrypted,'different test phrase'));
});
test('failed storage does not claim success and rolls back prior writes',()=>{
 const map=new Map([['a','old']]);
 ctx.localStorage={getItem:k=>map.get(k)??null,setItem(k,v){if(k==='b')throw Error('full');map.set(k,v)}};
 assert.equal(ctx.writeRecords([['a','new'],['b','x']]),false);
 assert.equal(map.get('a'),'old');
});

test('stale revision stops auto sync before it can overwrite remote edits', async()=>{
 ctx.setInterval=setInterval;ctx.clearInterval=clearInterval;ctx.clearTimeout=clearTimeout;
 ctx.showToast=()=>{};
 vm.runInContext(`account={id:'test'};rev='earlier';syncJob={};
 client={from(){return {select(){return this},eq(){return this},maybeSingle(){return {data:{revision:'newer'}}}}}}`,ctx);
 await ctx.refreshRemote();
 assert.equal(vm.runInContext('syncJob===null&&conflict&&rev==="earlier"',ctx),true);
 await assert.rejects(ctx.upload('test',false),/Review/);
});
test('encrypted payload includes only selected receipts and restores the original records', async()=>{
 const db=new Map([['carsense.garage.v1',JSON.stringify({garage:[{id:'veh_123',make:'Test',model:'Example'}]})]]);
 ctx.localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
 ctx.picAction=async()=>[{id:'r',car:'veh_123',kind:'receipt',label:'Sample',data:'data:image/jpeg;base64,AA=='}];
 const plain=await ctx.collect(false);assert.equal(plain.pictures,undefined);
 const file=await ctx.collect(true);assert.equal(file.pictures.length,1);
 const recovered=ctx.inspectBackup(await ctx.unseal(await ctx.seal(file,'test phrase only'),'test phrase only'));
 assert.equal(recovered.values[0],plain.values[0]);
 assert.equal(recovered.pictures[0].label,'Sample');
 assert.throws(()=>ctx.inspectBackup({...plain,format:'wrong'}));
});