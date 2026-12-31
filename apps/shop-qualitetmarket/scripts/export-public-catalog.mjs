import { MongoClient, ObjectId } from "mongodb";
import { writeFileSync } from "node:fs";
import { MAX_PRODUCTS, prepareSync, summarize } from "./d1-catalog-sync.mjs";

// Read-only snapshot. Never print the MongoDB URI or write to MongoDB.
const uri = process.env.MONGODB_URI;
const database = process.env.MONGODB_DATABASE;
const id = process.env.PUBLIC_STORE_ID;
const output = process.argv[2];
if (!uri || !database || !id || !/^[a-f0-9]{24}$/.test(id) || !output || process.argv.length !== 3) {
  console.error("Explicit MONGODB_URI, MONGODB_DATABASE, PUBLIC_STORE_ID and output path required.");
  process.exitCode = 1;
} else {
  const client = new MongoClient(uri, {serverSelectionTimeoutMS:5000});
  let session;
  try {
    await client.connect();
    session = client.startSession({snapshot:true});
    const db = client.db(database);
    const store = await db.collection("stores").findOne({_id:new ObjectId(id),domain:"shop-qualitetmarket.org",status:"active"},{session,projection:{_id:1,domain:1,status:1}});
    if (!store) throw new Error("No approved active store");
    const rows = await db.collection("products").find({storeId:id},{session,projection:{_id:1,storeId:1,name:1,description:1,status:1,currency:1,price:1}}).sort({_id:1}).limit(MAX_PRODUCTS+1).toArray();
    const snapshot = {version:1,complete:true,store:{id:String(store._id),domain:store.domain,status:store.status},products:rows.map(p=>({id:String(p._id),storeId:p.storeId,name:p.name,description:p.description??"",status:p.status,currency:p.currency,price:p.price}))};
    const plan = prepareSync(snapshot);
    writeFileSync(output,JSON.stringify(snapshot,null,2)+"\n",{flag:"wx",mode:0o600});
    console.log(JSON.stringify(summarize(plan),null,2));
  } catch {
    // Driver errors can include connection details. Keep diagnostics generic.
    console.error("Read-only export rejected: unavailable source, incomplete or invalid public catalog, or output exists.");
    process.exitCode=1;
  } finally { if(session) await session.endSession(); await client.close(); }
}
