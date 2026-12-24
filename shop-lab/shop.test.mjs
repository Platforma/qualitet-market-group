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
    for(const f of ["catalog.test-api.ts","contact.test-api.ts","catalog.test-ui.mjs","test-orders.test-api.ts"]) rmSync(f,{force:true});
  });
  const store = new ObjectId();
  Object.assign(process.env,{MONGODB_URI:server.getUri(),MONGODB_DATABASE:"shop_lab",PUBLIC_STORE_ID:String(store),PUBLIC_CONTACT_ENABLED:"true"});
  const {getShopDatabase} = await import("./src/server/mongodb.ts");
  const db = await getShopDatabase();
  await db.collection("stores").insertOne({_id:store,ownerUserId:"seller1",status:"active",domain:"shop-qualitetmarket.org"});
  const product = {storeId:String(store),name:"Test A",price:12.34,currency:"PLN",status:"active"};
  const id = new ObjectId();
  await db.collection("products").insertMany([{...product,_id:id},{...product,status:"draft"},{...product,storeId:String(new ObjectId())},{...product,name:"Test B",price:1.05}]);
  for(const name of ["catalog","contact","test-orders"]){
    const src = readFileSync("src/pages/api/public/"+name+".ts","utf8");
    writeFileSync(name+".test-api.ts",src.replace("../../../server/mongodb","./src/server/mongodb.ts").replace("../../../server/test-orders","./src/server/test-orders.ts"));
  }
  async function request(name,query={},body){
    const handler=(await import("./"+name+".test-api.ts")).default;
    const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data},end(){}};
    await handler({method:body?"POST":"GET",headers:{origin:name==="contact"?"https://qualitet-market.com":"http://localhost:3000",host:"localhost:3000","content-type":"application/json"},query,body},res);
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
  const {advanceTestOrder,sandboxAmount}=await import("./src/server/test-orders.ts");
  const item={productId:String(id),unitGrosze:1234,quantity:2};
  const submit=(items,key=crypto.randomUUID())=>request("test-orders",{},{
    key,items,sellerId:"ignored",totalGrosze:1,status:"fulfilled"
  });
  const orders=db.collection("test_orders");
  delete process.env.SHOP_TEST_ORDERS;
  await t.test("opt in required",async()=>assert.equal((await submit([item])).code,404));
  process.env.SHOP_TEST_ORDERS="true";
  await t.test("invalid carts, changed prices and other sellers",async()=>{
    for(const lines of [[],[item,item],[{...item,quantity:-1}],[{...item,quantity:100}],[{...item,quantity:1.5}]])
      assert.equal((await submit(lines)).code,400);
    assert.equal((await submit([{...item,unitGrosze:1}])).code,409);
    for(const row of await db.collection("products").find({$or:[{status:"draft"},{storeId:{$ne:String(store)}}]}).toArray())
      assert.equal((await submit([{...item,productId:String(row._id)}])).code,409);
    assert.equal(await orders.countDocuments(),0);
  });
  await t.test("parallel retries, totals, seller and sandbox amount",async()=>{
    const key=crypto.randomUUID();
    const results=await Promise.all(Array.from({length:6},()=>submit([item],key)));
    assert.deepEqual(results.map(r=>r.code).sort(),[200,200,200,200,200,201]);
    assert.equal(new Set(results.map(r=>r.data.number)).size,1);
    assert.equal((await submit([{...item,quantity:1}],key)).code,409);
    assert.equal(await orders.countDocuments(),1);
    const order=await orders.findOne();
    assert.equal(order.sellerId,"seller1");
    assert.equal(order.totalGrosze,2468);
    assert.equal(order.status,"pending");
    assert.equal(order.payment.status,"unpaid");
    assert.deepEqual(await sandboxAmount(db,"seller1",order.number),{amount:2468,currency:"pln",metadata:{orderNumber:order.number}});
    assert.equal(await sandboxAmount(db,"other",order.number),null);
  });
  await t.test("seller restrictions and terminal states",async()=>{
    const {number}=await orders.findOne();
    assert.equal(await advanceTestOrder(db,"other",number,"confirmed"),false);
    assert.equal(await advanceTestOrder(db,"seller1",number,"fulfilled"),false);
    assert.equal(await advanceTestOrder(db,"seller1",number,"confirmed"),true);
    assert.equal(await advanceTestOrder(db,"seller1",number,"fulfilled"),true);
    assert.equal(await advanceTestOrder(db,"seller1",number,"cancelled"),false);
    const second=(await submit([item])).data.number;
    assert.notEqual(second,number);
    assert.equal(await advanceTestOrder(db,"seller1",second,"cancelled"),true);
    assert.equal(await advanceTestOrder(db,"seller1",second,"confirmed"),false);
    assert.equal(await sandboxAmount(db,"seller1",second),null);
  });
  process.env.NEXT_PUBLIC_SHOP_TEST_ORDERS="true";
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
      assert.equal(document.querySelectorAll("button").length,2);
      await act(async()=>document.querySelector("button").click());
      let lost=true;
      const before=await orders.countDocuments();
      let done;
      globalThis.fetch=async (url,options)=>{
        assert.equal(url,"/api/public/test-orders");
        done=request("test-orders",{},JSON.parse(options.body));
        const result=await done;
        if(lost){lost=false;throw Error("lost response")}
        return Response.json(result.data,{status:result.code});
      };
      for(const expected of ["Brak potwierdzenia","Zapisano zamówienie testowe QM-TEST-"]){
        await act(async()=>{document.querySelectorAll("button")[2].click();await done});
        assert.ok(document.body.textContent.includes(expected),document.body.textContent);
      }
      assert.equal(await orders.countDocuments(),before+1);
      assert.ok(document.body.textContent.includes("Razem: 0,00"));
    } finally {await act(async()=>root.unmount());window.close()}
  });
});
