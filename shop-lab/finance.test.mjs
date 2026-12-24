import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoMemoryServer} from "mongodb-memory-server-core";
import {MongoClient} from "mongodb";
import {JSDOM} from "jsdom";
import {panel,finance} from "./finance.mjs";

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
  const dom=new JSDOM(await (await fetch(url)).text(),{url,runScripts:"dangerously",beforeParse(w){
    w.fetch=async()=>Response.json(data)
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
  dom.window.close();
  await orders.insertOne(make("A","22:59",123));
  assert.equal((await fetch(url+"data")).status,503);
});
