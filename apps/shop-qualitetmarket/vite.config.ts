import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  resolve: {
    alias: [{
      find: "../../../server/shop-d1-runtime",
      replacement: fileURLToPath(new URL("./src/server/shop-d1-runtime.cloudflare.ts", import.meta.url)),
    }],
  },
  plugins: [
    vinext(),
    cloudflare({ viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] } }),
  ],
});
