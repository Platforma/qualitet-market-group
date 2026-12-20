const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const {ObjectId}=require('mongodb');
const dbName='qualitet_catalog_test_360';
function validate(uri){
  const u=new URL(uri);
  assert.equal(u.protocol,'mongodb:');
  assert.equal(u.hostname,'127.0.0.1');
  assert.equal(u.port,'27028');
  assert.equal(u.pathname,'/'+dbName);
  assert.ok(u.username&&u.password,'Dedicated test credentials required');
  assert.ok([...u.searchParams.keys()].every(k=>k==='authSource'),'Unexpected connection options');
  assert.equal(u.searchParams.get('authSource')||dbName,dbName);
  return uri;
}
if(process.argv.includes('--check')){
  assert.throws(()=>validate('mongodb://example.com:27028/'+dbName));
  assert.throws(()=>validate('mongodb://127.0.0.1:27017/'+dbName));
  assert.throws(()=>validate('mongodb://127.0.0.1:27028/production'));
  assert.throws(()=>validate('mongodb://127.0.0.1:27028/'+dbName));
  console.log('PASS configuration guards; no database connection');
  process.exit(0);
}
function load(file,resolve=require){
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('require','module','exports',code)(resolve,mod,mod.exports);
  return mod.exports;
}
async function run(){
  process.env.MONGODB_URI=validate(process.env.QUALITET_TEST_MONGO_URI||'');
  process.env.MONGODB_DATABASE=dbName;
  const store=new ObjectId(),other=new ObjectId(),id=new ObjectId();
  const ids=[id,new ObjectId(),new ObjectId(),new ObjectId()];
  process.env.PUBLIC_STORE_ID=store.toHexString();
  const mongo=load('server/mongodb.ts');
  const handler=load('pages/api/public/catalog.ts',n=>n==='../../../server/mongodb'?mongo:require(n)).default;
  const db=await mongo.getShopDatabase();
  assert.equal(db.databaseName,dbName);
  async function req(query={}){
    const res={code:200,setHeader(){},status(n){this.code=n;return this;},json(v){this.body=v;return this;},end(){return this;}};
    await handler({method:'GET',query},res);return res;
  }
  try{
    await db.collection('stores').insertOne({_id:store,status:'active',domain:'shop-qualitetmarket.org'});
    assert.deepEqual((await req()).body,{products:[]});
    const base={name:'TEST ONLY',description:'test',price:12.34,currency:'PLN',status:'active',storeId:String(store)};
    await db.collection('products').insertMany([
      {...base,_id:ids[0],privateField:'not public'},
      {...base,_id:ids[1],status:'draft'},
      {...base,_id:ids[2],storeId:String(other)},
      {...base,_id:ids[3],currency:'USD'}
    ]);
    const result=await req();
    assert.equal(result.code,200);
    assert.deepEqual(result.body.products,[{id:String(id),name:'TEST ONLY',description:'test',priceGrosze:1234}]);
    assert.equal((await req({q:'TEST ONLY'})).body.products.length,1);
    assert.equal((await req({product:String(ids[2])})).body.products.length,0);
    assert.equal((await req({product:String(id)})).body.products.length,1);
    console.log('PASS actual MongoDB catalog integration');
  }finally{
    await db.collection('products').deleteMany({_id:{$in:ids}});
    await db.collection('stores').deleteOne({_id:store});
  }
}
run().catch(e=>{console.error('Test failed:',e.name);process.exitCode=1;}).finally(async()=>{await globalThis.__shopQualitetMongoClient?.close();});
