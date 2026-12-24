import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import worker from "./.cloudflare/output/v1/workers/default/bundle/index.js";

const market = "https://qualitet-market.com";
test("www keeps product and query on canonical Market", async () => {
  const r = await worker.fetch(new Request("https://www.qualitet-market.com/a?q=1&b=2"));
  assert.equal(r.status, 308);
  assert.equal(r.headers.get("location"), market + "/a?q=1&b=2");
});
test("Market rejects writes", async () => {
  assert.equal((await worker.fetch(new Request(market, {method:"POST"}))).status, 405);
});
for (const path of ["index.html","css/style.css","js/catalog.js","js/contact.js","assets/icon-512.png"]) {
  test("built asset " + path, async () => {
    const bytes = readFileSync(".cloudflare/output/v1/workers/default/assets/" + path);
    const r = await worker.fetch(new Request(market + "/" + path), {
      ASSETS: {fetch: async () => new Response(bytes)}
    });
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), readFileSync("../apps/qualitet-market/" + path));
  });
}

// Run the actual public handlers in isolation. No DB, credentials or network.
async function invoke(name, method, origin = market) {
  const src = readFileSync("../apps/shop-qualitetmarket/src/pages/api/public/" + name + ".ts","utf8");
  const code = stripTypeScriptTypes(src)
    .replace(/^import .* from ["'](?:mongodb|\.\.\/\.\.\/\.\.\/server\/mongodb)["'];?$/gm,"");
  const prefix = 'const process={env:{}}; const getShopDatabase=()=>{throw Error("offline")};';
  const handler = (await import("data:text/javascript," + encodeURIComponent(prefix + code))).default;
  const res = {code:200, headers:{}, setHeader(k,v){this.headers[k]=v}, status(n){this.code=n;return this}, end(){}, json(v){this.body=v}};
  await handler({method,headers:{origin},query:{}},res);
  return res;
}
test("Shop company allows Market", async () => {
  const r = await invoke("company","GET");
  assert.equal(r.code,200);
  assert.equal(r.headers["Access-Control-Allow-Origin"],market);
});
test("catalog with no store stays offline",async () => {
  const r = await invoke("catalog","GET");
  assert.equal(r.code,503);
  assert.equal(r.headers["Access-Control-Allow-Origin"],market);
});
test("contact preflight allows Market",async () => {
  assert.equal((await invoke("contact","OPTIONS")).code,204);
});
test("contact disabled by default",async () => {
  assert.equal((await invoke("contact","POST")).code,503);
});
test("contact blocks unrelated origins",async () => {
  assert.equal((await invoke("contact","OPTIONS","https://example.org")).code,403);
});
