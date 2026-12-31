import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Miniflare} from "miniflare";
import {prepareSync} from "../scripts/d1-catalog-sync.mjs";
const id="000000000000000000000360",other="000000000000000000000361";
const product=(n)=>({id:String(n).padStart(24,"0"),storeId:id,name:"ŻÓŁTA TEST",description:"TEST",status:"active",currency:"PLN",price:49.9});
const snapshot=(products)=>({version:1,complete:true,store:{id,domain:"shop-qualitetmarket.org",status:"active"},products});
test("D1 transactional batch refresh, isolation and rollback",async()=>{
 const mf=new Miniflare({workers:[{name:"sync-test",modules:true,script:"export default { fetch() { return new Response('local test') } }",compatibilityDate:"2026-12-31",d1Databases:{DB:"00000000-0000-4000-8000-000000000360"}}]});
 try{
  const db=await mf.getD1Database("DB","sync-test");
  for(const name of ["../migrations/0001_public_catalog.sql","./d1-fixture.sql"]){
    const statements=readFileSync(new URL(name,import.meta.url),"utf8").replace(/^--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean);
    await db.batch(statements.map(s=>db.prepare(s)));
  }
  const apply=async p=>db.batch(p.statements.map(s=>db.prepare(s.sql).bind(...s.params)));
  const plan=prepareSync(snapshot([product(1),product(6)]));await apply(plan);await apply(plan);
  let rows=await db.prepare("SELECT id,price_grosze FROM products WHERE store_id=? AND status='active' ORDER BY id").bind(id).all();
  assert.deepEqual(rows.results.map(r=>r.id),[product(1).id,product(6).id]);
  await assert.rejects(apply(prepareSync(snapshot([product(5)]))));
  rows=await db.prepare("SELECT id FROM products WHERE store_id=? AND status='active' ORDER BY id").bind(id).all();
  assert.deepEqual(rows.results.map(r=>r.id),[product(1).id,product(6).id]);
  assert.equal((await db.prepare("SELECT status FROM products WHERE store_id=?").bind(other).first()).status,"active");
 }finally{await mf.dispose()}
});
