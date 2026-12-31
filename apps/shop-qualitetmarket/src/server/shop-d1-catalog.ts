export interface CatalogStatement {
  bind(...values: (string | number)[]): CatalogStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface CatalogD1 { prepare(sql: string): CatalogStatement; }
export interface D1CatalogContext { db: CatalogD1; storeId: string; }
type CatalogProduct = { id: string; name: string; description: string; priceGrosze: number };
export async function readD1Catalog(ctx: D1CatalogContext, productId: string, query: string): Promise<CatalogProduct[] | null> {
  const { db, storeId } = ctx;
  if (!/^[a-f0-9]{24}$/i.test(storeId)) throw new Error("Invalid D1 catalog configuration");
  const store = await db.prepare("SELECT id FROM stores WHERE id = ? AND status = 'active' AND domain = 'shop-qualitetmarket.org'").bind(storeId).first<{id:string}>();
  if (!store) return null;
  const clauses = ["store_id = ?", "status = 'active'", "currency = 'PLN'", "price_grosze BETWEEN 0 AND 100000000"];
  const values: string[] = [storeId];
  if (productId) {
    clauses.push("id = ?");
    values.push(productId.toLowerCase());
  } else {
    for (const token of query.trim().slice(0,100).split(/\s+/).filter(Boolean).slice(0,8)) {
      clauses.push("(instr(name_search, ?) > 0 OR instr(description_search, ?) > 0)");
      const normalized = token.normalize("NFC").toLocaleLowerCase("pl-PL");
      values.push(normalized, normalized);
    }
  }
  const sql = "SELECT id, name, description, price_grosze AS priceGrosze FROM products WHERE " + clauses.join(" AND ") + " ORDER BY id LIMIT 100";
  return (await db.prepare(sql).bind(...values).all<CatalogProduct>()).results;
}
