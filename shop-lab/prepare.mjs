import {copyFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
for(const path of ["src/models/store.ts","src/models/product.ts","src/server/test-orders.ts","src/pages/api/public/test-orders.ts","src/pages/index.tsx","src/components/storefront-ads.tsx","src/components/public-catalog.tsx","src/server/mongodb.ts","src/pages/api/public/catalog.ts","src/pages/api/public/company.ts","src/pages/api/public/contact.ts","src/pages/_app.tsx","src/styles/shop.css","public/branding/icon-512.png"]) {
  mkdirSync(dirname(path),{recursive:true});
  copyFileSync("../apps/shop-qualitetmarket/"+path,path);
}
