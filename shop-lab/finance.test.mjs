import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoMemoryServer} from "mongodb-memory-server-core";
import {MongoClient} from "mongodb";
import {JSDOM} from "jsdom";
import {panel,finance,revenue} from "./finance.mjs";

test("OWNER finance HTTP and views",async t=>{
  assert.ok(process.env.MONGOMS_SYSTEM_BINARY);
  const mongo=await MongoMemoryServer.create({binary:{version:"7.0.24"},instance:{ip:"127.0.0.1",args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
  const client=await new MongoClient(mongo.getUri()).connect();
  const db=client.db("shop_lab"),orders=db.collection("test_orders");
  const {server,key}=panel(db);
  t.after(async()=>{server.close();await client.close();await mongo.stop()});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const host="http://127.0.0.1:"+server.address().port;
  const url=host+key+"/";
  assert.equal((await fetch(host+"/data")).status,404);
  assert.deepEqual(await finance(db),[]);
  const make=(sellerId,minute,commission,mode="test",status="paid")=>({
    sellerId,number:"QM-"+minute,totalGrosze:2468,payment:{intent:"pi_"+minute,
      mode,status,currency:"pln",taxGrosze:461,preview:{commission},
      confirmedAt:new Date("2026-11-30T"+minute+":00Z")}
  });
  await orders.insertMany([make("A","22:59",123),make("B","23:00",null),make("B","23:01",0),
    make("A","23:02",0,"live"),make("B","23:03",0,"test","unpaid")]);
  const data=await (await fetch(url+"data")).json();
  assert.equal(data.length,3);
  assert.equal(data[1].date.slice(0,10),"2026-12-01");
  const now=new Date("2026-11-30T22:59:30Z");
  const createdAt=new Date("2026-11-05T00:00Z");
  const profiles=await db.collection("partner_demo_stores").insertMany([
   ...[1,10,11,20,21].map(rank=>({rank,role:"Sprzedawca",createdAt})),{role:"Producent",createdAt}
  ]);
  await db.collection("partner_demo_products").insertMany([5,1].map(i=>({
   storeId:String(profiles.insertedIds[i]),source:i===5?null:"supplier",factory:{promoted:true}
  })));
  const campaign={amount:5000,approved:true,start:createdAt,end:new Date("2026-12-05T00:00Z")};
  await db.collection("tv_demo").insertMany([campaign,{...campaign,approved:false},{...campaign,end:now}]);
  const model=await revenue(db,now);
  assert.deepEqual(model,{month:"2026-11",free:2,reduced:2,regular:1,factories:1,featured:1,spots:1,ads:5000,fees:123,unknown:0});
  assert.equal((await revenue(db,new Date("2026-12-01T10:00Z"))).unknown,1);
  assert.equal((await fetch(url+"revenue")).status,200);
  const dom=new JSDOM(await (await fetch(url)).text(),{url,runScripts:"dangerously",beforeParse(w){
    w.fetch=async path=>Response.json(path==="./revenue"?model:data)
  }});
  await new Promise(resolve=>setImmediate(resolve));
  const el=s=>dom.window.document.querySelector(s);
  function set(s,v){el(s).value=v;el(s).onchange()}
  assert.equal(el("tbody").rows.length,2);
  assert.match(el("#cards").textContent,/74,04/);
  assert.equal(el("article:nth-child(4) strong").textContent,"—");
  set("#view","month");assert.equal(el("tbody").rows.length,2);
  set("#view","history");assert.equal(el("tbody").rows.length,3);
  set("#view","seller");assert.equal(el("tbody").rows.length,2);
  set("#seller","A");assert.match(el("#cards").textContent,/23,45/);
  set("#start","2026-12-01");assert.equal(el("tbody").rows.length,0);
  set("#end","2026-11-30");assert.match(el("#info").textContent,/Popraw/);
  await t.test("owner revenue includes discounts, one placement and no sales turnover",()=>{
    const total=()=>el("#projection article:last-child strong").textContent;
    assert.equal(total(),"—");
    for(const [id,value] of [["#sub",100],["#factory",50],["#promo",10]]){
      el(id).value=value;el(id).oninput()
    }
    assert.match(total(),/291,23/);
    el("#promo").value=-1;el("#promo").oninput();assert.equal(total(),"—");
    el("#promo").value=0;el("#promo").oninput();assert.match(total(),/281,23/);
  });
  dom.window.close();
  await orders.insertOne(make("A","22:59",123));
  assert.equal((await fetch(url+"data")).status,503);
  assert.equal((await fetch(url+"revenue")).status,503);
});
