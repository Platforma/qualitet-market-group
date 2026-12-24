import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,rmSync} from "node:fs";
import {MongoMemoryServer} from "mongodb-memory-server-core";
import {ObjectId} from "mongodb";
import {JSDOM} from "jsdom";
import {transformWithOxc} from "vite";

test("Shop with temporary loopback MongoDB", async t => {
  assert.ok(process.env.MONGOMS_SYSTEM_BINARY,"Set MONGOMS_SYSTEM_BINARY to a local mongod");
  const server = await MongoMemoryServer.create({binary:{version:"7.0.24"},instance:{ip:"127.0.0.1",args:["--nounixsocket","--setParameter","diagnosticDataCollectionEnabled=false"]}});
  t.after(async()=>{
    await globalThis.__shopQualitetMongoClient?.close();
    await server.stop();
    for(const f of ["catalog.test-api.ts","contact.test-api.ts","catalog.test-ui.mjs"]) rmSync(f,{force:true});
  });
  const store = new ObjectId();
  Object.assign(process.env,{MONGODB_URI:server.getUri(),MONGODB_DATABASE:"shop_lab",PUBLIC_STORE_ID:String(store),PUBLIC_CONTACT_ENABLED:"true"});
  const {getShopDatabase} = await import("./src/server/mongodb.ts");
  const db = await getShopDatabase();
  await db.collection("stores").insertOne({_id:store,status:"active",domain:"shop-qualitetmarket.org"});
  const product = {storeId:String(store),name:"Test A",price:12.34,currency:"PLN",status:"active"};
  const id = new ObjectId();
  await db.collection("products").insertMany([{...product,_id:id},{...product,status:"draft"},{...product,storeId:String(new ObjectId())},{...product,name:"Test B",price:1.05}]);
  for(const name of ["catalog","contact"]){
    const src = readFileSync("src/pages/api/public/"+name+".ts","utf8");
    writeFileSync(name+".test-api.ts",src.replace("../../../server/mongodb","./src/server/mongodb.ts"));
  }
  async function request(name,query={},body){
    const handler=(await import("./"+name+".test-api.ts")).default;
    const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data},end(){}};
    await handler({method:body?"POST":"GET",headers:{origin:"https://qualitet-market.com"},query,body},res);
    return res;
  }
  await t.test("only active products from the selected store",async()=>{
    const r=await request("catalog");
    assert.equal(r.code,200);
    assert.deepEqual(r.data.products.map(p=>p.priceGrosze),[1234,105]);
  });
  await t.test("invalid product ID",async()=>assert.equal((await request("catalog",{product:"invalid"})).code,400));
  await t.test("search",async()=>assert.equal((await request("catalog",{q:"test B"})).data.products.length,1));
  await t.test("contact writes only to the local database",async()=>{
    const body={name:"Test",email:"test@example.invalid",message:"test"};
    assert.equal((await request("contact",{},{...body,email:"bad"})).code,400);
    assert.equal((await request("contact",{},body)).code,201);
    assert.equal(await db.collection("contact_inquiries").countDocuments({marketingConsent:false}),1);
  });
  await t.test("product link, cart totals and removal",async()=>{
    const dom=new JSDOM("<div id='root'></div>",{url:"https://shop-qualitetmarket.org/?produkt="+id});
    const {window}=dom;
    Object.assign(globalThis,{window,document:window.document,location:window.location,IS_REACT_ACT_ENVIRONMENT:true});
    const {createElement,act}=await import("react");
    const {createRoot}=await import("react-dom/client");
    const path="src/components/public-catalog.tsx";
    const {code}=await transformWithOxc(readFileSync(path,"utf8"),path,{jsx:{runtime:"automatic"}});
    writeFileSync("catalog.test-ui.mjs",code);
    const Component=(await import("./catalog.test-ui.mjs")).default;
    const root=createRoot(document.querySelector("#root"));
    const data=(await request("catalog",{product:String(id)})).data;
    assert.equal(data.products.length,1);
    globalThis.fetch=async url=>{
      assert.equal(url,"/api/public/catalog?product="+id);
      return Response.json(data);
    };
    try {
      await act(async()=>root.render(createElement(Component)));
      for(const [index,total] of [[0,"12,34"],[0,"24,68"],[1,"12,34"],[1,"0,00"]]){
        await act(async()=>document.querySelectorAll("button")[index].click());
        assert.ok(document.body.textContent.includes("Razem: "+total),document.body.textContent);
      }
      assert.equal(document.querySelectorAll("button").length,1);
    } finally {await act(async()=>root.unmount());window.close()}
  });
});
