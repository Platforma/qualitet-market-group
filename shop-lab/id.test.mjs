import {master} from "./master.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoMemoryServer} from "mongodb-memory-server-core";
import {MongoClient} from "mongodb";
import {identity,passwordRecord} from "./id.mjs";
import {TOTP,Secret} from "otpauth";
import {randomUUID} from "node:crypto";
test("QUALITET ID lab",async t=>{
  assert.ok(process.env.MONGOMS_SYSTEM_BINARY);
  const mongo=await MongoMemoryServer.create({binary:{version:"7.0.24"},instance:{ip:"127.0.0.1",args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
  const client=await new MongoClient(mongo.getUri()).connect();
  const db=client.db("shop_lab"),orders=db.collection("test_orders");
  t.after(async()=>{await client.close();await mongo.stop()});
  let now=Date.now();
  const accounts=[],password=randomUUID();
  for(const role of ["owner","admin","partner"]){
    accounts.push({role,login:role,ownerUserId:"first",secret:new Secret({size:20}).base32,...await passwordRecord(password)});
  }
  const {server,financePath,tvPath,partnerPath}=await identity(db,accounts,()=>now);
  t.after(()=>server.close());
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  const get=(path,cookie="")=>fetch(origin+path,{headers:{cookie}});
  const post=(path,cookie="",body="",source=origin)=>fetch(origin+path,{method:"POST",body,redirect:"manual",
    headers:{origin:source,cookie,"Content-Type":"application/x-www-form-urlencoded"}});
  const code=i=>new TOTP({secret:Secret.fromBase32(accounts[i].secret)}).generate({timestamp:now});
  const login=(i,otp=code(i),pw=password)=>post("/login","",new URLSearchParams({login:accounts[i].login,password:pw,otp}));
  async function session(i){
    const r=await login(i);assert.equal(r.status,303);
    const cookie=r.headers.get("set-cookie");assert.match(cookie,/HttpOnly; SameSite=Strict/);return cookie.split(";")[0]
  }
  await t.test("no anonymous panel access",async()=>{
    for(const url of [financePath,financePath+"data",financePath+"revenue",tvPath,partnerPath])
      assert.equal((await get(url)).status,401);
  });
  assert.equal((await login(0,"invalid")).status,401);
  assert.equal((await login(0,code(0),randomUUID())).status,401);
  const own=await session(0);
  assert.equal((await login(0)).status,401);
  const admin=await session(1),partner=await session(2);
  await t.test("owner dashboard and failure states",async()=>{
    assert.equal((await get("/master")).status,401);
    for(const c of [admin,partner])assert.equal((await get("/master",c)).status,403);
    const html=await (await get("/",own)).text();
    assert.match(html,/MASTER CONTROL 360/);
    assert.ok(html.includes(financePath)&&!html.includes("DEMO_DATA"));
    const snapshot=await (await get("/master",own)).json();
    assert.equal(snapshot.daily.length,30);
    assert.equal(snapshot.partners,0);
    const failed=await master({databaseName:"shop_lab"},new Date(),async()=>{throw Error()});
    assert.equal(failed.daily,null);assert.equal(failed.spots,null);assert.ok(failed.alert);
    await orders.insertOne({sellerId:"a",number:"1",totalGrosze:2468,payment:{mode:"test",currency:"pln",status:"paid",taxGrosze:461,confirmedAt:new Date(now),intent:"pi_demo"}});
    const report=await master(db,new Date(now),async()=>1);
    assert.equal(report.daily.at(-1).gross,2468);
    assert.equal(report.daily.at(-1).fee,null);
  });
  await t.test("roles and shop isolation",async()=>{
    assert.equal((await get(financePath+"data",own)).status,200);
    assert.equal((await get(tvPath,admin)).status,200);
    for(const cookie of [admin,partner]){
      assert.equal((await get(financePath+"revenue",cookie)).status,403);
      assert.equal((await get(partnerPath+"data",cookie)).status,403);
    }
    assert.equal((await get(tvPath,partner)).status,403);
    for(const ownerUserId of ["first","second"])await db.collection("partner_demo_stores").insertOne({
      slug:ownerUserId,ownerUserId,role:"Producent",name:ownerUserId,status:"draft",createdAt:new Date()
    });
    const {shops}=await (await get(partnerPath+"data",own)).json();
    for(const s of shops)assert.equal((await get(s.url+"data",partner)).status,s.name==="first"?200:403);
  });
  await t.test("logout, inactivity and revoke all",async()=>{
    assert.equal((await post("/logout",admin,"","https://example.invalid")).status,403);
    assert.equal((await post("/logout",admin)).status,303);
    assert.equal((await get(tvPath,admin)).status,401);
    now+=30000;
    const second=await session(0);
    await post("/logout-all",own);
    for(const cookie of [own,second])assert.equal((await get(financePath,cookie)).status,401);
    assert.equal((await get("/",partner)).status,200);
    now+=900001;
    assert.equal((await get(tvPath,partner)).status,401);
  });
  await t.test("temporary login cooldown",async()=>{
    for(let i=0;i<5;i++)assert.equal((await login(0,"invalid")).status,401);
    assert.equal((await login(0)).status,429);
    now+=61000;await session(0);
  });
});
