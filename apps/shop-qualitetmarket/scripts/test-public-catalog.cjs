const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {ObjectId} = require('mongodb');
const source = fs.readFileSync(path.join(__dirname,'../src/pages/api/public/catalog.ts'),'utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const storeId='0123456789abcdef01234567', productId='abcdef0123456789abcdef01';
let mode='ok', calls=0, filter, storeFilter;
const db={
  collection(name){
    if(name==='stores') return {findOne:async f=>{storeFilter=f;return mode==='inactive'?null:{_id:new ObjectId(storeId)};}};
    assert.equal(name,'products');
    return {find(f){filter=f;return {project(p){assert.deepEqual(p,{name:1,description:1,price:1});return this;},sort(){return this;},limit(n){assert.equal(n,100);return this;},async toArray(){return mode==='empty'?[]:[
      {_id:new ObjectId(productId),name:'Isolated test',description:'',price:12.34,privateField:'not public'},
      {_id:new ObjectId(),name:'Invalid',price:-1},
      {_id:new ObjectId(),name:'Invalid',price:Infinity}
    ];}};}};
  }
};
const mod={exports:{}};
new Function('require','module','exports',code)(name=>{
  if(name==='mongodb')return {ObjectId};
  if(name==='../../../server/mongodb')return {getShopDatabase:async()=>{calls++;if(mode==='offline')throw Error('offline');return db;}};
  throw Error('Unexpected import: '+name);
},mod,mod.exports);
const handler=mod.exports.default;
async function request(method='GET',query={}){
  const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;return this;},end(){return this;}};
  await handler({method,query},res);return res;
}
(async()=>{
  delete process.env.PUBLIC_STORE_ID;
  assert.equal((await request()).code,503);assert.equal(calls,0);
  assert.equal((await request('POST')).code,405);assert.equal(calls,0);
  assert.equal((await request('GET',{product:'invalid'})).code,400);assert.equal(calls,0);
  assert.equal((await request('GET',{q:['a','b']})).code,400);assert.equal(calls,0);
  process.env.PUBLIC_STORE_ID=' '+storeId+' ';
  mode='offline';assert.equal((await request()).code,503);
  mode='inactive';assert.equal((await request()).code,503);
  mode='empty';assert.deepEqual((await request()).body,{products:[]});
  mode='ok';const r=await request('GET',{q:'a.* b'});
  assert.equal(r.code,200);assert.deepEqual(r.body.products,[{id:productId,name:'Isolated test',description:'',priceGrosze:1234}]);
  assert.equal(storeFilter.status,'active');assert.equal(storeFilter.domain,'shop-qualitetmarket.org');
  assert.equal(filter.storeId,storeId);assert.equal(filter.status,'active');assert.equal(filter.currency,'PLN');
  assert.equal(filter.$and.length,2);assert.equal(filter.$and[0].$or[0].name.test('a.*'),true);assert.equal(filter.$and[0].$or[0].name.test('abc'),false);
  await request('GET',{product:productId});assert.equal(filter._id.toHexString(),productId);assert.equal(filter.storeId,storeId);
  assert.equal(r.headers['Cache-Control'],'no-store');
  console.log('PASS: missing config, method, invalid params, offline, inactive store, empty catalog, search escaping, store isolation, public projection, price, product ID');
  console.log('NO DATABASE CONNECTION: stub only');
})().catch(e=>{console.error(e);process.exitCode=1;});
