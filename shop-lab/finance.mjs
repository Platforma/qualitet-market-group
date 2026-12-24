import {plan} from "./plans.mjs";
import {MongoClient} from "mongodb";
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Warsaw",dateStyle:"short",timeStyle:"medium"});
export async function finance(db){
  if(db.databaseName!=="shop_lab")throw Error("Local test database required");
  const rows=[], seen=new Set();
  for await(const o of db.collection("test_orders").find({
    "payment.mode":"test","payment.status":"paid","payment.currency":"pln"
  }).sort({"payment.confirmedAt":-1})){
    const p=o.payment, gross=o.totalGrosze, tax=p.taxGrosze, fee=p.preview?.commission??null;
    if(!Number.isSafeInteger(gross)||gross<=0||!Number.isSafeInteger(tax)||tax<0||tax>gross||
       (fee!==null&&(!Number.isSafeInteger(fee)||fee<0||fee>gross))||
       typeof p.intent!=="string"||!p.intent.startsWith("pi_")||seen.has(p.intent)||
       !(p.confirmedAt instanceof Date)||typeof o.sellerId!=="string"||typeof o.number!=="string")
      throw Error("Inconsistent payment");
    seen.add(p.intent);
    rows.push({date:clock.format(p.confirmedAt),seller:o.sellerId,number:o.number,gross,tax,fee});
  }
  return rows;
}
export async function revenue(db,now=new Date()){
  if(db.databaseName!=="shop_lab")throw Error("Test DB only");
  const counts={free:0,reduced:0,regular:0,factories:0,featured:0,spots:0,ads:0,fees:0,unknown:0};
  const factories=[];
  for await(const shop of db.collection("partner_demo_stores").find({createdAt:{$lte:now},status:{$ne:"suspended"}})){
    if(shop.role==="Producent"){counts.factories++;factories.push(String(shop._id))}
    if(shop.role==="Sprzedawca"){
      if(!Number.isSafeInteger(shop.rank)||shop.rank<1)throw Error("Invalid seller rank");
      const {discount}=plan(shop.rank,shop.createdAt,now);
      counts[discount===100?"free":discount===60?"reduced":"regular"]++;
    }
  }
  counts.featured=await db.collection("partner_demo_products").countDocuments({
    storeId:{$in:factories},source:null,"factory.promoted":true,status:{$ne:"archived"}
  });
  for await(const spot of db.collection("tv_demo").find({approved:true,start:{$lte:now},end:{$gt:now}},
    {projection:{amount:1}})){
    if(!Number.isSafeInteger(spot.amount)||spot.amount<0)throw Error("Invalid campaign");
    counts.spots++;counts.ads+=spot.amount;
  }
  const month=clock.format(now).slice(0,7);
  for(const row of await finance(db)){
    if(!row.date.startsWith(month)||row.date>clock.format(now))continue;
    if(row.fee===null)counts.unknown++;
    else counts.fees+=row.fee;
  }
  return {...counts,month};
}
export function panel(db){
  const key="/"+randomBytes(24).toString("hex");
  const logo=readFileSync(new URL("../apps/shop-qualitetmarket/public/branding/icon-512.png",import.meta.url)).toString("base64");
  const html=readFileSync(new URL("./finance.html",import.meta.url),"utf8").replace("LOGO_BASE64",logo);
  const server=createServer(async(req,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'");
    if(req.headers.host!=="127.0.0.1:"+server.address().port||req.method!=="GET")return res.writeHead(403).end();
    if(req.url===key+"/")return res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(html);
    if(req.url!==key+"/data"&&req.url!==key+"/revenue")return res.writeHead(404).end();
    try{
      const data=req.url===key+"/revenue"?await revenue(db):await finance(db);
      res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify(data));
    }catch{res.writeHead(503).end()}
  });
  return {server,key};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))throw Error("Local shop_lab URI required");
  const client=await new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000}).connect();
  const {server,key}=panel(client.db("shop_lab"));
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+key+"/"));
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>client.close()));
}
