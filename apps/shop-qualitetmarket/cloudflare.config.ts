import { bindings, defineConfig, defineWorker } from "cf/config";

const databaseId = process.env.SHOP_D1_DATABASE_ID;
const storeId = process.env.SHOP_D1_STORE_ID;
if (databaseId && !storeId) throw new Error('SHOP_D1_STORE_ID required');

export default defineConfig({
  worker: defineWorker({
    name: databaseId ? "qualitet-shop-d1-test" : "qualitet-shop",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-31",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      ...(databaseId && storeId ? {
        SHOP_CATALOG_DB: bindings.d1({ id: databaseId }),
        SHOP_CATALOG_BACKEND: bindings.text('d1'),
        SHOP_D1_STORE_ID: bindings.text(storeId),
      } : {}),
    },
  }),
});
