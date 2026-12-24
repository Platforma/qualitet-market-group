import {MongoClient} from "mongodb";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";

// Demonstration contract from ETAP 10. Only complete, validated batches reach MongoDB.
export function normalize(feed,{vatBps,marginBps,commissionBps}){
  for(const n of [vatBps,marginBps,commissionBps])
    if(!Number.isInteger(n)||n<0||n>10000)throw Error("Invalid basis points");
  if(marginBps===10000||!Array.isArray(feed?.items)||!feed.items.length||feed.items.length>5000)
    throw Error("Invalid batch");
  const seen=new Set();
  return feed.items.map(p=>{
    if(typeof p?.kod!=="string"||!p.kod.trim()||p.kod.length>60||p.kod.includes(":")||
      typeof p.nazwa!=="string"||!p.nazwa.trim()||p.nazwa.length>200||
      p.waluta!=="PLN"||p.rodzaj!=="netto"||typeof p.cena!=="string"||
      !/^\d{1,7}[.,]\d{2}$/.test(p.cena)||!Number.isSafeInteger(p.stan)||p.stan<0)
      throw Error("Invalid supplier item");
    const sku="DMR-"+p.kod.trim().toUpperCase();
    if(seen.has(sku))throw Error("Duplicate supplier SKU");
    seen.add(sku);
    const cost=Number(p.cena.replace(/[.,]/,""));
    const net=Math.ceil(cost*10000/(10000-marginBps));
    const gross=Math.round(net*(10000+vatBps)/10000);
    if(!cost||gross>100000000)throw Error("Price outside catalog limits");
    const fee=Math.round(gross*commissionBps/10000);
    return {sku,name:p.nazwa.trim(),stock:p.stan,price:gross/100,
      simulation:{cost,net,gross,fee,afterFee:net-cost-fee,vatBps,marginBps,commissionBps}};
  });
}

export async function sync(db,feed,rates){
  if(db.databaseName!=="shop_lab")throw Error("Local test DB only");
  const rows=normalize(feed,rates);
  const stores=db.collection("partner_demo_stores"),products=db.collection("partner_demo_products");
  const supplier=await stores.findOne({slug:"dmr-demo",role:"Hurtownia"});
  if(!supplier)throw Error("Create the dmr-demo wholesale test profile first");
  const storeId=String(supplier._id),ownerUserId=supplier.ownerUserId;
  await products.createIndex({storeId:1,sku:1},{unique:true});
  const targets=[supplier,...await stores.find({role:"Sprzedawca"}).toArray()];
  let updated=0;
  for(const target of targets){
    const original=target===supplier;
    const ops=rows.map(({sku,...row})=>({updateOne:{
      filter:{storeId:String(target._id),ownerUserId:original?ownerUserId:target.ownerUserId,
        sku:original?sku:supplier.slug+":"+sku,...(original?{}:{source:supplier.slug})},
      update:{$set:{...row,status:"draft",currency:"PLN",feed:"dmr-demo",updatedAt:new Date()},
        $setOnInsert:{createdAt:new Date(),source:null}},
      upsert:original
    }}));
    const result=await products.bulkWrite(ops);
    if(!original)updated+=result.matchedCount;
  }
  return {received:rows.length,available:rows.filter(r=>r.stock>0).length,updated};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const uri=process.env.MONGODB_URI;
  if(!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/shop_lab$/.test(uri??""))throw Error("Local shop_lab required");
  const [file,...args]=process.argv.slice(2);
  const [vatBps,marginBps,commissionBps]=args.map(Number);
  const client=await new MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:3000}).connect();
  try{
    let last;
    do{
      const data=await readFile(file,"utf8");
      if(data!==last){
        console.log(await sync(client.db("shop_lab"),JSON.parse(data),{vatBps,marginBps,commissionBps}));
        last=data;
      }
      if(!args.includes("--watch"))break;
      await new Promise(resolve=>setTimeout(resolve,60000));
    }while(true);
  }finally{await client.close()}
}
