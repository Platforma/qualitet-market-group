import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { readD1Catalog, type CatalogD1, type CatalogStatement } from "../src/server/shop-d1-catalog.ts";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../migrations/0001_public_catalog.sql", import.meta.url), "utf8"));
sqlite.exec(readFileSync(new URL("./d1-fixture.sql", import.meta.url), "utf8"));
const db: CatalogD1 = {prepare(sql) {
  const stmt = sqlite.prepare(sql);
  const statement: CatalogStatement = {
    bind(...values) {
      return {...statement, first: async <T>() => (stmt.get(...values) ?? null) as T | null, all: async <T>() => ({results: stmt.all(...values) as T[]})};
    }, first: async <T>() => (stmt.get() ?? null) as T | null, all: async <T>() => ({results: stmt.all() as T[]})
  };
  return statement;
}};
const ctx = { db, storeId: "000000000000000000000360" };
test("active PLN only and store isolation", async () => {
  const rows = await readD1Catalog(ctx,"","");
  assert.deepEqual(rows?.map(x=>x.priceGrosze),[4990,9999]);
});
test("Polish search and parameterized injection", async () => {
  assert.equal((await readD1Catalog(ctx,"","ŻÓŁTA"))?.length,1);
  assert.equal((await readD1Catalog(ctx,"","' OR 1=1 --"))?.length,0);
});
test("product detail, hidden item, absent store", async () => {
  assert.equal((await readD1Catalog(ctx,"000000000000000000000002",""))?.length,1);
  assert.equal((await readD1Catalog(ctx,"000000000000000000000003",""))?.length,0);
  assert.equal(await readD1Catalog({...ctx,storeId:"000000000000000000000999"},"",""),null);
});
test("synthetic order total, no charge", () => {
  const r = sqlite.prepare("SELECT total_grosze,payment_status FROM test_orders").get();
  assert.equal(r?.total_grosze,2*4990+9999); assert.equal(r?.payment_status,"NOT_CHARGED");
});
