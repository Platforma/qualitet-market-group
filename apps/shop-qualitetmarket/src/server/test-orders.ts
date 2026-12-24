import { ObjectId, type Db } from "mongodb";

type Line = { productId: string; quantity: number; unitGrosze: number };
type State = "pending" | "confirmed" | "fulfilled" | "cancelled";
type Order = {
  _id: string; number: string; storeId: string; sellerId: string;
  items: (Line & { name: string })[]; totalGrosze: number;
  status: State; createdAt: Date; updatedAt: Date; fingerprint: string;
  payment: { mode: "test"; currency: "pln"; status: "unpaid" | "paid"; sessionId?: string };
};

function collection(db: Db) {
  if (db.databaseName !== "shop_lab") throw Error("Test database required");
  return db.collection<Order>("test_orders");
}

const validId = (id: unknown): id is string =>
  typeof id === "string" && /^[a-f0-9]{24}$/.test(id);

function parseLines(raw: unknown): Line[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) return null;
  const lines: Line[] = [];
  for (const item of raw) {
    if (!item || !validId(item.productId) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        !Number.isSafeInteger(item.unitGrosze) || item.unitGrosze < 0 ||
        lines.some(line => line.productId === item.productId)) return null;
    lines.push({productId:item.productId, quantity:item.quantity, unitGrosze:item.unitGrosze});
  }
  return lines.sort((a,b) => a.productId.localeCompare(b.productId));
}

export async function createTestOrder(db: Db, storeId: string, key: unknown, raw: unknown) {
  const lines = parseLines(raw);
  if (!validId(storeId) || !lines || typeof key !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key))
    return {code:400, error:"Nieprawidłowy koszyk."};
  const orders = collection(db);
  const _id = storeId + ":" + key;
  const fingerprint = JSON.stringify(lines);
  const conflict = {code:409, error:"Koszyk lub oferta uległy zmianie. Odśwież katalog."};
  const receipt = (order: Order, code: number) => order.fingerprint === fingerprint
    ? {code, number:order.number, totalGrosze:order.totalGrosze, status:order.status} : conflict;
  const existing = await orders.findOne({_id});
  if (existing) return receipt(existing,200);
  const store = await db.collection("stores").findOne({
    _id:new ObjectId(storeId), status:"active", domain:"shop-qualitetmarket.org"
  });
  if (typeof store?.ownerUserId !== "string" || !store.ownerUserId.trim()) return conflict;
  const products = await db.collection("products").find({
    _id:{$in:lines.map(l=>new ObjectId(l.productId))}, storeId, status:"active", currency:"PLN"
  }).toArray();
  const items: Order["items"] = [];
  for (const line of lines) {
    const product = products.find(p=>String(p._id)===line.productId);
    if (!product || typeof product.name !== "string" || typeof product.price !== "number" ||
        !Number.isFinite(product.price) || product.price < 0 || product.price > 1000000) return conflict;
    const unitGrosze = Math.round(product.price * 100);
    if (line.unitGrosze !== unitGrosze) return conflict;
    items.push({...line, name:product.name, unitGrosze});
  }
  const totalGrosze = items.reduce((sum,l)=>sum+l.quantity*l.unitGrosze,0);
  const now = new Date();
  const order: Order = {
    _id, number:"QM-TEST-"+new ObjectId().toHexString().toUpperCase(), storeId,
    sellerId:store.ownerUserId, items, totalGrosze, status:"pending", fingerprint,
    createdAt:now, updatedAt:now, payment:{mode:"test",currency:"pln",status:"unpaid"}
  };
  try {
    await orders.insertOne(order);
    return receipt(order,201);
  } catch (err) {
    if (!(err instanceof Error && "code" in err && err.code === 11000)) throw err;
    const saved = await orders.findOne({_id});
    if (!saved) throw err;
    return receipt(saved,200);
  }
}

// Only trusted server code may supply the authenticated seller identity.
export async function advanceTestOrder(db: Db, sellerId: string, number: string, next: State) {
  const previous: Record<State,State[]> = {
    pending:[], confirmed:["pending"], fulfilled:["confirmed"], cancelled:["pending","confirmed"]
  };
  const result = await collection(db).updateOne(
    {sellerId, number, status:{$in:previous[next]},
     ...(next === "fulfilled" ? {} : {"payment.sessionId":{$exists:false}})},
    {$set:{status:next, updatedAt:new Date()}}
  );
  return result.modifiedCount === 1;
}

// Data for a future Stripe Sandbox request. This function performs no network calls.
export async function sandboxAmount(db: Db, sellerId: string, number: string) {
  const order = await collection(db).findOne({
    sellerId, number, status:"pending", "payment.mode":"test", "payment.status":"unpaid"
  });
  if (!order || order.totalGrosze <= 0) return null;
  return {amount:order.totalGrosze, currency:order.payment.currency, metadata:{orderNumber:number}};
}
