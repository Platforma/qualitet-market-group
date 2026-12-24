import {MongoClient,ObjectId} from "mongodb";
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export function monthEnd(start){
  const end=new Date(start);
  end.setUTCMonth(end.getUTCMonth()+1,1);
  const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
  end.setUTCDate(Math.min(last,start.getUTCDate()));
  return end;
}
const id=s=>typeof s==="string"&&/^[a-f0-9]{24}$/.test(s);
export function tv(db,clock=()=>new Date()){
  if(db.databaseName!=="shop_lab")throw Error("Test DB only");
  const ads=db.collection("tv_demo"),shops=db.collection("partner_demo_stores"),
    products=db.collection("partner_demo_products"),views=db.collection("tv_demo_views");
  const root="/"+randomBytes(24).toString("hex")+"/";
  const logo=readFileSync(new URL("./public/branding/icon-512.png",import.meta.url));
  const html=readFileSync(new URL("./tv.html",import.meta.url));
  const active=()=>({approved:true,start:{$lte:clock()},end:{$gt:clock()}});
  const server=createServer(async(req,res)=>{
    const host="127.0.0.1:"+server.address().port;
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const fail=n=>res.writeHead(n).end();
    const send=(type,data)=>res.writeHead(200,{"Content-Type":type}).end(data);
    const json=d=>send("application/json",JSON.stringify(d));
    if(req.headers.host!==host||!req.url.startsWith(root))return fail(404);
    const path=req.url.slice(root.length);
    try{
      if(req.method==="GET"){
        if(!path)return send("text/html; charset=utf-8",html);
        if(path==="logo")return send("image/png",logo);
        if(path==="dashboard"){
          const campaigns=await ads.find({},{projection:{media:0}}).sort({start:-1}).toArray();
          const counts=await views.aggregate([{$group:{_id:"$spot",count:{$sum:1}}}]).toArray();
          const partners=await shops.find({role:{$in:["Producent","Sprzedawca"]}},
            {projection:{name:1,role:1}}).toArray();
          for(const shop of partners)shop.items=await products.find({storeId:String(shop._id)},
            {projection:{sku:1,name:1}}).toArray();
          return json({campaigns,counts,partners,now:clock()});
        }
        if(path==="api/public/tv-ads"){
          const items=(await ads.find(active(),{projection:{title:1,product:1,advertiser:1}}).sort({start:1}).toArray())
            .map(({_id,...row})=>({...row,id:String(_id)}));
          return json({items:items.length?items:[{id:"house",title:"QUALITET • Poznaj ofertę producentów i sprzedawców"}]});
        }
        const productMatch=path.match(/^product\/([a-f0-9]{24})$/);
        if(productMatch){
          const ad=await ads.findOne({...active(),_id:new ObjectId(productMatch[1])},{projection:{media:0}});
          if(!ad?.productId)return fail(404);
          const item=await products.findOne({_id:ad.productId,storeId:ad.partner},
            {projection:{_id:0,name:1,sku:1,price:1,stock:1}});
          return item?json(item):fail(404);
        }
        const match=path.match(/^api\/public\/tv-ads\/([a-f0-9]{24})$/);
        if(match){
          const ad=await ads.findOne({...active(),_id:new ObjectId(match[1])});
          if(!ad)return fail(404);
          const data=Buffer.from(ad.media.value());
          res.setHeader("Accept-Ranges","bytes");
          if(!req.headers.range)return send("video/mp4",data);
          const range=req.headers.range.match(/^bytes=(\d+)-(\d*)$/);
          if(!range)return fail(416);
          const start=Number(range[1]),end=Math.min(data.length-1,Number(range[2]||data.length-1));
          if(start>end)return fail(416);
          return res.writeHead(206,{"Content-Type":"video/mp4","Content-Length":end-start+1,
            "Content-Range":"bytes "+start+"-"+end+"/"+data.length}).end(data.subarray(start,end+1));
        }
        return fail(404);
      }
      if(req.method!=="POST"||req.headers.origin!=="http://"+host)return fail(403);
      const chunks=[];let size=0;
      for await(const c of req){if((size+=c.length)>12000000)return fail(413);chunks.push(c)}
      const body=JSON.parse(Buffer.concat(chunks).toString());
      if(path==="campaign"){
        const {title,partner,product,amount,clip}=body;
        if(!id(partner)||!id(product)||typeof title!=="string"||!title.trim()||title.length>100||
          !Number.isSafeInteger(amount)||amount<0||amount>100000000||typeof clip!=="string")return fail(400);
        const shop=await shops.findOne({_id:new ObjectId(partner),role:{$in:["Sprzedawca","Producent"]}});
        const item=shop&&await products.findOne({_id:new ObjectId(product),storeId:partner,ownerUserId:shop.ownerUserId});
        const media=Buffer.from(clip,"base64");
        if(!item||media.length>8388608||media.toString("ascii",4,8)!=="ftyp")return fail(400);
        const start=clock();
        const saved=await ads.insertOne({title:title.trim(),advertiser:shop.name,partner,productId:item._id,product:item.name,
          sku:item.sku,amount,media,start,end:monthEnd(start),approved:false});
        return json({id:saved.insertedId});
      }
      if(path==="approval"&&id(body.id)&&typeof body.approved==="boolean"){
        const r=await ads.updateOne({_id:new ObjectId(body.id),end:{$gt:clock()}},{$set:{approved:body.approved}});
        return r.matchedCount?json({ok:true}):fail(404);
      }
      if(path==="view"&&id(body.id)&&typeof body.play==="string"&&/^[a-f0-9-]{36}$/.test(body.play)){
        if(!await ads.findOne({...active(),_id:new ObjectId(body.id)},{projection:{_id:1}}))return fail(404);
        await views.updateOne({_id:body.id+":"+body.play},{$setOnInsert:{spot:body.id,at:clock()}},{upsert:true});
        return json({ok:true});
      }
      return fail(400);
    }catch{if(!res.headersSent)fail(400)}
  });
  return {server,root};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))throw Error("Local shop_lab required");
  const client=await new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000}).connect();
  const {server,root}=tv(client.db("shop_lab"));
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+root));
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>server.close(()=>client.close()));
}
