import {terms,quote} from "./factory.mjs";
import {MongoClient} from "mongodb";
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {normalizeCreateStoreInput} from "./src/models/store.ts";
import {normalizeShopProductInput} from "./src/models/product.ts";

export function plan(rank,created,now=new Date()){
  if(rank<=10)return {label:"Bezterminowo bez abonamentu",discount:100};
  const end=new Date(created);
  end.setUTCMonth(end.getUTCMonth()+3,1);
  const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
  end.setUTCDate(Math.min(created.getUTCDate(),last));
  if(rank<=20&&now<end)return {label:"−60% do "+end.toISOString().slice(0,10),discount:60};
  return {label:"Standard",discount:0};
}

export async function partners(db){
  if(db.databaseName!=="shop_lab")throw Error("Test DB only");
  const stores=db.collection("partner_demo_stores"),products=db.collection("partner_demo_products");
  await stores.createIndex({slug:1},{unique:true});
  await stores.createIndex({rank:1},{unique:true,sparse:true});
  await products.createIndex({storeId:1,sku:1},{unique:true});
  async function register({name,slug,role}){
    if(!["Producent","Hurtownia","Sprzedawca"].includes(role))throw Error("role");
    const model=normalizeCreateStoreInput({name,slug,ownerUserId:crypto.randomUUID(),
      settings:{locale:"pl-PL",currency:"PLN",timeZone:"Europe/Warsaw"}});
    for(let i=0;i<30;i++){
      const rank=role==="Sprzedawca"?((await stores.findOne({role},{sort:{rank:-1}}))?.rank??0)+1:null;
      const record={...model,...(rank?{rank}:{}),role,createdAt:new Date(),status:"draft"};
      try {await stores.insertOne(record);return record}
      catch(e){if(e.code!==11000||!e.keyPattern?.rank)throw e}
    }
    throw Error("retry");
  }
  async function save(store,raw,source){
    const sku=raw.sku?.trim().toUpperCase();
    if(!sku||sku.length>70||!Number.isSafeInteger(raw.priceGrosze)||raw.priceGrosze<0||raw.priceGrosze>100000000)
      throw Error("product");
    if(!source&&raw.factory!==undefined&&store.role!=="Producent")throw Error("role");
    const factory=source?raw.factory??null:store.role==="Producent"?terms(raw.factory,raw.priceGrosze):null;
    const item=normalizeShopProductInput({sku:source?source.slug+":"+sku:sku,name:raw.name,
      price:raw.priceGrosze/100,currency:"PLN",status:"draft"});
    if(!source&&(sku.includes(":")||(store.slug==="dmr-demo"&&sku.startsWith("DMR-"))))throw Error("reserved");
    const storeId=String(store._id),ownerUserId=store.ownerUserId;
    await products.updateOne({storeId,ownerUserId,sku:item.sku},{$set:{...item,factory,source:source?.slug??null,...(source&&raw.simulation?{stock:raw.stock,simulation:raw.simulation}:{}),
      updatedAt:new Date()},$setOnInsert:{createdAt:new Date()}},{upsert:true});
  }
  const list=async store=>products.find({storeId:String(store._id),ownerUserId:store.ownerUserId},
    {projection:{_id:0,name:1,sku:1,price:1,source:1,stock:1,simulation:1,factory:1}}).sort({sku:1}).toArray();
  const key=()=>randomBytes(24).toString("hex");
  const owner=key(),tokens=new Map(),links=new Map();
  function link(store){
    if(!links.has(store.slug)){
      const token=key();links.set(store.slug,token);tokens.set(token,store);
    }
    return "/"+links.get(store.slug)+"/";
  }
  const logo=readFileSync(new URL("./public/branding/icon-512.png",import.meta.url)).toString("base64");
  const html=readFileSync(new URL("./partner.html",import.meta.url),"utf8").replace("LOGO_BASE64",logo);
  const server=createServer(async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const host="127.0.0.1:"+server.address().port;
    const [,token,route,...extra]=req.url.split("/");
    const store=tokens.get(token),admin=token===owner;
    const fail=n=>res.writeHead(n).end();
    const json=data=>res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify(data));
    if(req.headers.host!==host||extra.length||(!store&&!admin))return fail(404);
    try{
      if(req.method==="GET"&&route==="")return res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(html);
      const info=s=>({name:s.name,role:s.role,slug:s.slug,rank:s.rank,plan:s.rank?plan(s.rank,s.createdAt):{label:"Profil dostawcy"}});
      if(req.method==="GET"&&route==="data"){
        if(admin)return json({shops:(await stores.find().sort({rank:1}).toArray()).map(s=>({...info(s),url:link(s)}))});
        return json({...info(store),items:await list(store),suppliers:store.role==="Sprzedawca"?
          (await stores.find({role:{$in:["Hurtownia","Producent"]}}).toArray()).map(s=>({name:s.name,slug:s.slug})):[]});
      }
      if(req.method!=="POST"||req.headers.origin!=="http://"+host||req.headers["content-type"]!=="application/json")return fail(403);
      const chunks=[];let size=0;
      for await(const c of req){if((size+=c.length)>8192)return fail(413);chunks.push(c)}
      const body=JSON.parse(Buffer.concat(chunks).toString());
      if(store&&route==="quote"&&typeof body.sku==="string"){
        const row=await products.findOne({storeId:String(store._id),ownerUserId:store.ownerUserId,sku:body.sku});
        if(!row?.factory)return fail(404);
        let offer=row.factory;
        if(row.source){
          const supplier=await stores.findOne({role:"Producent",slug:row.source});
          if(!supplier)return fail(404);
          const fresh=await products.findOne({storeId:String(supplier._id),ownerUserId:supplier.ownerUserId,
            sku:row.sku.slice(row.source.length+1)});
          if(!fresh?.factory)return fail(409);
          offer=fresh.factory;
        }
        return json(quote(offer,body.quantity,body.brand,body.bps));
      }
      if(admin&&route==="register")return json({url:link(await register(body))});
      if(store&&route==="product"){await save(store,body);return json({saved:true})}
      if(store?.role==="Sprzedawca"&&route==="import"&&typeof body.slug==="string"){
        const supplier=await stores.findOne({slug:body.slug,role:{$in:["Hurtownia","Producent"]}});
        if(!supplier)return fail(404);
        const items=await list(supplier);
        for(const p of items)await save(store,{...p,priceGrosze:Math.round(p.price*100)},supplier);
        return json({processed:items.length});
      }
      return fail(403);
    }catch(e){return fail(e.code===11000?409:400)}
  });
  return {server,owner:"/"+owner+"/"};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))throw Error("Local shop_lab required");
  const client=await new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000}).connect();
  const {server,owner}=await partners(client.db("shop_lab"));
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+owner));
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>client.close()));
}
