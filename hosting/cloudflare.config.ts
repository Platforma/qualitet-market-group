import { bindings, defineConfig, defineWorker } from "cf/config";
export default defineConfig({
  worker: defineWorker({
    name: "qualitet-market-local",
    compatibilityDate: "2026-12-16",
    entrypoint: "./market.mjs",
    env: { ASSETS: bindings.assets() },
    assets: { runWorkerFirst: true, notFoundHandling: "none" },
  }),
});
