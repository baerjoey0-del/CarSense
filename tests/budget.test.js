const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/gemini');
test('search is blocked before spending when the shared or provider allowance runs out',async()=>{
 const old=global.fetch;process.env.TAVILY_API_KEY='test';
 try{
  let reserved=0,credits=0,spent=0;
  global.fetch=async url=>({ok:true,json:async()=>{
   if(url.endsWith('/reserve_carsense_lookup'))return reserved;
   if(url.endsWith('/usage'))return {account:{plan_usage:credits,plan_limit:1000}};
   spent++;return {results:[{url:'https://www.ford.com/2024-f-250-manual',title:'2024 Ford F-250 manual'}]};
  }});
  const req={method:'POST',headers:{'content-type':'application/json'},body:{task:'references',prompt:'2024 Ford F-250 manual',car:{year:'2024',make:'Ford',model:'F-250'}}};
  const res={setHeader(){},status(n){this.code=n;return this},json(){}};
  await handler(req,res);assert.equal(res.code,429);
  reserved=2;credits=990;await handler(req,res);assert.equal(res.code,429);assert.equal(spent,0);
  credits=25;await handler(req,res);assert.equal(res.code,200);assert.equal(spent,1);
 }finally{global.fetch=old}
});