import {bindings,defineConfig,defineWorker} from "cf/config";
export default defineConfig({worker:defineWorker({
  name:"qualitet-shop-local",
  entrypoint:"vinext/server/fetch-handler",
  compatibilityDate:"2026-12-16",
  assets:{notFoundHandling:"none"},
  env:{ASSETS:bindings.assets()}
})});
