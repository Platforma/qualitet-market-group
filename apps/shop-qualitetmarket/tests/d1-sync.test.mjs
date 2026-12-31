import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {prepareSync} from "../scripts/d1-catalog-sync.mjs";
const id="000000000000000000000360", other="000000000000000000000361";
const p=(n, options={})=>({id:String(n).padStart(24,"0"),storeId:id,name:"ŻÓŁTA ' TEST "+n,description:"TEST",status:"active",currency:"PLN",price:49.9,...options});
const snap=(products)=>({version:1,complete:true,store:{id,domain:"shop-qualitetmarket.org",status:"active"},products});
const schema=readFileSync(new URL("../migrations/0001_public_catalog.sql",import.meta.url),"utf8");
const fixture=readFileSync(new URL("./d1-fixture.sql",import.meta.url),"utf8");
function db(){const d=new DatabaseSync(":memory:");d.exec(schema);d.exec(fixture);return d;}
function apply(d, plan){d.exec("BEGIN");try {for(const s of plan.statements)d.prepare(s.sql).run(...s.params);d.exec("COMMIT");}catch(e){d.exec("ROLLBACK");throw e;}}
test("snapshot refresh is atomic, tenant-scoped, literal and idempotent",()=>{
  const d=db(), plan=prepareSync(snap([p(1),p(6),p(3,{status:"draft"}),p(4,{currency:"EUR"})]));
  assert.equal(plan.eligible,2);assert.equal(plan.excluded,2);
  apply(d,plan);apply(d,plan);
  const rows=d.prepare("SELECT id,name_search,price_grosze FROM products WHERE store_id=? AND status='active' ORDER BY id").all(id);
  assert.deepEqual(rows.map(x=>x.id),[p(1).id,p(6).id]);
  assert.equal(rows[0].name_search,"żółta ' test 1");assert.equal(rows[0].price_grosze,4990);
  assert.equal(d.prepare("SELECT status FROM products WHERE id=?").get(p(2).id).status,"archived");
  assert.equal(d.prepare("SELECT status FROM products WHERE store_id=?").get(other).status,"active");d.close();
});
test("empty, incomplete, duplicate, foreign and invalid snapshots fail closed",()=>{
  for(const s of [snap([]),{...snap([p(1)]),complete:false},snap([p(1),p(1)]),snap([p(1,{storeId:other})]),snap([p(1,{price:1.234})]),snap([p(1,{status:"draft"})])]) assert.throws(()=>prepareSync(s));
});
test("cross-store product collision aborts and rolls back previous changes",()=>{
  const d=db();
  assert.throws(()=>apply(d,prepareSync(snap([p(5)]))));
  assert.equal(d.prepare("SELECT status FROM products WHERE id=?").get(p(1).id).status,"active");
  assert.equal(d.prepare("SELECT store_id FROM products WHERE id=?").get(p(5).id).store_id,other);d.close();
});
test("no extra source fields or credentials in plan",()=>{
  const plan=prepareSync(snap([p(1,{ownerUserId:"PRIVATE_SENTINEL",password:"PRIVATE_SENTINEL"})]));
  assert.equal(JSON.stringify(plan).includes("PRIVATE_SENTINEL"),false);
});
