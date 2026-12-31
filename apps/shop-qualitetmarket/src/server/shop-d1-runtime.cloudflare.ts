import { env } from "cloudflare:workers";
import type { CatalogD1, D1CatalogContext } from "./shop-d1-catalog";
export function getD1CatalogContext(): D1CatalogContext | null {
  const bindings = env as { SHOP_CATALOG_BACKEND?: string; SHOP_D1_STORE_ID?: string; SHOP_CATALOG_DB?: CatalogD1 };
  if (bindings.SHOP_CATALOG_BACKEND !== "d1") return null;
  if (!bindings.SHOP_CATALOG_DB || !bindings.SHOP_D1_STORE_ID) throw new Error("D1 catalog binding missing");
  return { db: bindings.SHOP_CATALOG_DB, storeId: bindings.SHOP_D1_STORE_ID };
}
