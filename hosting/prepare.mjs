import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = new URL("../apps/qualitet-market/", import.meta.url);
const out = new URL("./.market-assets/", import.meta.url);
rmSync(out, { recursive: true, force: true });
for (const path of ["index.html","css/style.css","js/catalog.js","js/contact.js","assets/icon-512.png"]) {
  const target = fileURLToPath(new URL(path, out));
  mkdirSync(dirname(target), {recursive: true});
  copyFileSync(new URL(path, root), target);
}
