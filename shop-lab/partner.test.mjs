import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoMemoryServer} from "mongodb-memory-server-core";
import {MongoClient} from "mongodb";
import {partners,plan} from "./partner.mjs";
test("promotion thresholds and calendar months",()=>{
 const date=new Date("2026-01-31T12:00Z");
 for(const [rank,discount] of [[1,100],[10,100],[11,60],[20,60],[21,0]])
   assert.equal(plan(rank,date,date).discount,discount);
 assert.equal(plan(11,date,new Date("2026-04-30T12:00Z")).discount,0);
});
test("private partner catalogs and repeat imports",async t=>{
  assert.ok(process.env.MONGOMS_SYSTEM_BINARY);
  const mongo=await MongoMemoryServer.create({binary:{version:"7.0.24"},instance:{ip:"127.0.0.1",args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
  const client=await new MongoClient(mongo.getUri()).connect();
 const db=client.db("shop_lab");
 const {server,owner}=await partners(db);
 t.after(async()=>{server.close();await client.close();await mongo.stop()});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const post=(path,data)=>fetch(origin+path,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(data)});
 const list=async url=>(await (await fetch(origin+url+"data")).json()).items;
 async function make(role,slug){
   const r=await post(owner+"register",{name:"Demo "+slug,slug,role});
   assert.equal(r.status,200);return (await r.json()).url
 }
 const a=await make("Hurtownia","hurt"),b=await make("Sprzedawca","sklep"),c=await make("Producent","fabryka");
 assert.equal((await (await fetch(origin+b+"data")).json()).rank,1);
 assert.equal((await post(owner+"register",{name:"Duplikat",slug:"hurt",role:"Producent"})).status,409);
 assert.equal((await post(b+"register",{})).status,403);
 assert.equal((await post(c+"import",{slug:"hurt"})).status,403);
 assert.equal((await fetch(origin+"/data")).status,404);
 for(const priceGrosze of [1234,2567]){
  assert.equal((await post(a+"product",{name:"Test",sku:"AA",priceGrosze,storeId:c})).status,200);
  assert.equal((await post(b+"import",{slug:"hurt"})).status,200);
  const items=await list(b);assert.equal(items.length,1);assert.equal(items[0].price,priceGrosze/100);
 }
 assert.deepEqual(await list(c),[]);
 assert.equal((await post(b+"product",{name:"Test",sku:"AA",priceGrosze:-1})).status,400);
 assert.match(await (await fetch(origin+b)).text(),/data:image\/png;base64,iVBOR/);
});
