import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export const MAX_PRODUCTS = 1000;
const oid = /^[a-f0-9]{24}$/;
const norm = text => text.normalize("NFC").toLocaleLowerCase("pl-PL");
const domain = "shop-qualitetmarket.org";

export function prepareSync(snapshot) {
  if (!snapshot || snapshot.version !== 1 || snapshot.complete !== true) throw new Error("Complete versioned snapshot required");
  const { store, products } = snapshot;
  if (!store || !oid.test(store.id) || store.domain !== domain || store.status !== "active") throw new Error("Expected an active Shop source store");
  if (!Array.isArray(products) || !products.length || products.length > MAX_PRODUCTS) throw new Error("Empty or oversized snapshot; abort");
  const ids = new Set(), publicRows = [];
  for (const p of products) {
    if (!p || !oid.test(p.id) || p.storeId !== store.id || ids.has(p.id)) throw new Error("Invalid, foreign or duplicate product");
    ids.add(p.id);
    if (!["draft", "active", "archived"].includes(p.status) || !/^[A-Z]{3}$/.test(p.currency)) throw new Error("Invalid product status or currency");
    if (p.status !== "active" || p.currency !== "PLN") continue;
    if (typeof p.name !== "string" || !p.name.trim() || p.name.length > 200 ||
        typeof p.description !== "string" || p.description.length > 5000 ||
        typeof p.price !== "number" || !Number.isFinite(p.price) || p.price < 0 || p.price > 1000000) throw new Error("Invalid public product");
    const cents = Math.round(p.price * 100);
    // Reject prices with fractional pennies rather than silently changing the source.
    if (Math.abs(p.price * 100 - cents) > 0.000001) throw new Error("Fractional grosze");
    publicRows.push([p.id, store.id, p.name, p.description, norm(p.name), norm(p.description), "active", "PLN", cents]);
  }
  if (!publicRows.length) throw new Error("No eligible public products; abort instead of clearing D1");
  const statements = [
    {sql:"INSERT INTO stores(id,domain,status) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET domain=CASE WHEN stores.domain=excluded.domain THEN stores.domain ELSE NULL END,status=excluded.status", params:[store.id,domain,"active"]},
    {sql:"UPDATE products SET status='archived' WHERE store_id=? AND status='active'", params:[store.id]},
    ...publicRows.map(params=>({
      sql:"INSERT INTO products(id,store_id,name,description,name_search,description_search,status,currency,price_grosze) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET store_id=CASE WHEN products.store_id=excluded.store_id THEN products.store_id ELSE NULL END,name=excluded.name,description=excluded.description,name_search=excluded.name_search,description_search=excluded.description_search,status=excluded.status,currency=excluded.currency,price_grosze=excluded.price_grosze",params
    }))
  ];
  return {version:1, storeId:store.id, total:products.length, eligible:publicRows.length, excluded:products.length-publicRows.length, statements};
}
export function summarize(plan) {
  return {storeId:plan.storeId,total:plan.total,eligible:plan.eligible,excluded:plan.excluded,statements:plan.statements.length};
}
// No cloud API calls. Only emit a reviewable batch when explicitly asked.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [snapshotPath, outputPath] = process.argv.slice(2);
    if (!snapshotPath || process.argv.length > 4) throw new Error("Usage: node scripts/d1-catalog-sync.mjs snapshot.json [plan.json]");
    const plan = prepareSync(JSON.parse(readFileSync(snapshotPath, "utf8")));
    if (outputPath) writeFileSync(outputPath, JSON.stringify(plan,null,2)+"\n", {flag:"wx",mode:0o600});
    console.log(JSON.stringify(summarize(plan),null,2));
  } catch (e) { console.error(e instanceof Error ? e.message : "Sync plan failed"); process.exitCode = 1; }
}
