import {sync} from "./supplier.mjs";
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

 const dmr=await make("Hurtownia","dmr-demo");
 const feed={items:Array.from({length:10},(_,i)=>({kod:String(i).padStart(3,"0"),
   nazwa:"Produkt testowy "+i,cena:"10,0"+i,stan:i,waluta:"PLN",rodzaj:"netto"}))};
 const rates={vatBps:2300,marginBps:2000,commissionBps:500};
 assert.deepEqual(await sync(db,feed,rates),{received:10,available:9,updated:0});
 assert.equal((await list(dmr))[0].simulation.afterFee,173);
 assert.equal((await post(b+"import",{slug:"dmr-demo"})).status,200);
 assert.equal((await list(b)).length,11);
 feed.items[0].stan=44;
 feed.items[0].cena="20,00";
 await assert.rejects(sync(db,{items:[...feed.items,feed.items[0]]},rates));
 await assert.rejects(sync(db,{items:[...feed.items,{...feed.items[0],stan:-1}]},rates));
 assert.equal((await list(dmr))[0].stock,0);
 assert.equal((await sync(db,feed,rates)).updated,10);
 const imported=(await list(b)).find(p=>p.sku==="dmr-demo:DMR-000");
 assert.equal(imported.price,30.75);
 assert.equal(imported.stock,44);
 assert.equal((await list(b)).length,11);
 assert.deepEqual(await list(c),[]);
 assert.equal((await db.collection("partner_demo_products").countDocuments({status:{$ne:"draft"}})),0);
 await t.test("factory terms, isolation and live repricing",async()=>{
   const factory={minimum:10,ownBrand:true,promoted:true,tiers:[{from:50,price:1850},{from:100,price:1600}]};
   const item={sku:"TOOL",name:"Test",priceGrosze:2000,factory};
   assert.equal((await post(b+"product",item)).status,400);
   assert.equal((await post(c+"product",{...item,factory:{...factory,tiers:[{from:9,price:500}]}})).status,400);
   assert.equal((await post(c+"product",item)).status,200);
   assert.equal((await post(b+"import",{slug:"fabryka"})).status,200);
   const request=(quantity,brand="",bps=null)=>post(b+"quote",{sku:"fabryka:TOOL",quantity,brand,bps,unit:1});
   assert.equal((await post(a+"quote",{sku:"fabryka:TOOL",quantity:20})).status,404);
   for(const q of [9,10.5,1000001])assert.equal((await request(q)).status,400);
   for(const [q,unit] of [[10,2000],[49,2000],[50,1850],[99,1850],[100,1600]]){
     const result=await (await request(q)).json();
     assert.equal(result.unit,unit);assert.equal(result.gross,q*unit);assert.equal(result.fee,null);
   }
   const result=await (await request(100,"Demo",500)).json();
   assert.equal(result.fee,8000);assert.equal(result.brand,"Demo");assert.equal(result.platform,"QUALITET");
   assert.equal((await request(100,"Demo",10001)).status,400);
   assert.equal((await post(c+"product",{...item,priceGrosze:2500,factory:{minimum:10}})).status,200);
   assert.equal((await request(100,"Demo")).status,400);
   assert.equal((await (await request(100)).json()).unit,2500);
 });
});
