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
    if(req.url!==key+"/data")return res.writeHead(404).end();
    try{
      const data=await finance(db);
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
