import {createServer} from "node:http";
import {MongoClient} from "mongodb";
import {pathToFileURL} from "node:url";
import {sandboxClient,signedEvent} from "./stripe-sandbox.mjs";

export function receiver(db,stripe,secret) {
  if(db.databaseName!=="shop_lab" || !secret?.startsWith("whsec_") || secret.length<16)
    throw Error("Missing sandbox configuration");
  return createServer(async(req,res)=>{
    const end=code=>{res.writeHead(code,{"Cache-Control":"no-store"});res.end()};
    if(req.url!=="/api/stripe/webhook")return end(404);
    if(req.method!=="POST")return end(405);
    if(req.headers["content-type"]?.split(";")[0]!=="application/json")return end(415);
    const signature=req.headers["stripe-signature"];
    if(typeof signature!=="string")return end(400);
    const chunks=[];
    let size=0;
    try {
      for await(const chunk of req){
        size+=chunk.length;
        if(size>524288)return end(413);
        chunks.push(chunk);
      }
      const result=await signedEvent(db,stripe,Buffer.concat(chunks),signature,secret);
      end(result==="unpaid"?503:200);
    } catch(error) {
      end(error?.type==="StripeSignatureVerificationError" || error instanceof SyntaxError ? 400 : 503);
    }
  });
}

// Server only. Caller supplies an authenticated seller ID. Gross sales are not platform income.
export async function sales(db,sellerId) {
  if(db.databaseName!=="shop_lab" || typeof sellerId!=="string" || !sellerId.trim())
    throw Error("Invalid scope");
  const [row]=await db.collection("test_orders").aggregate([
    {$match:{sellerId,"payment.mode":"test","payment.status":"paid","payment.currency":"pln",
      "payment.intent":{$type:"string"},"payment.taxGrosze":{$type:"number"}}},
    {$group:{_id:null,count:{$sum:1},gross:{$sum:"$totalGrosze"},tax:{$sum:"$payment.taxGrosze"}}},
    {$project:{_id:0,count:1,gross:1,tax:1,net:{$subtract:["$gross","$tax"]}}}
  ]).toArray();
  return row??{count:0,gross:0,tax:0,net:0};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))
    throw Error("Local shop_lab URI required");
  const client=new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000});
  const db=client.db("shop_lab");
  const server=receiver(db,sandboxClient(process.env.STRIPE_TEST_KEY),process.env.STRIPE_TEST_WEBHOOK_SECRET);
  await client.connect();
  server.listen(8789,"127.0.0.1",()=>console.log("Sandbox webhook ready on 127.0.0.1:8789"));
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>client.close()));
}
