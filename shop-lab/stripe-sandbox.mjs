import Stripe from "stripe";
const clients = new WeakSet();

// Server-side laboratory only. No listener, public URL or payout.
export function sandboxClient(key) {
  if (typeof key !== "string" || !/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key))
    throw Error("Stripe test key required");
  const client = new Stripe(key);
  clients.add(client);
  return client;
}

export function preview(gross, commissionBps = null) {
  if (!Number.isSafeInteger(gross) || gross < 1 || gross > 99999999)
    throw Error("Invalid test total");
  if (commissionBps !== null && (!Number.isInteger(commissionBps) ||
      commissionBps < 0 || commissionBps > 10000)) throw Error("Invalid commission");
  const net = Math.round(gross * 100 / 123);
  return {gross, net, vat:gross-net, vatPercent:23, commissionBps,
    commission:commissionBps === null ? null : Math.round(gross * commissionBps / 10000)};
}

function collection(db) {
  if (db.databaseName !== "shop_lab") throw Error("Test DB only");
  return db.collection("test_orders");
}

function validate(session, order) {
  if (session.livemode !== false || session.mode !== "payment" ||
      !session.id?.startsWith("cs_test_") || session.currency !== "pln" ||
      session.amount_total !== order.totalGrosze ||
      session.client_reference_id !== order.number ||
      session.metadata?.orderNumber !== order.number) throw Error("Unexpected Checkout session");
}

export async function begin(db, stripe, sellerId, number, commissionBps = null) {
  if (!clients.has(stripe)) throw Error("Use sandboxClient");
  if (typeof sellerId !== "string" || !sellerId || typeof number !== "string")
    throw Error("Invalid order reference");
  const orders = collection(db);
  const selector = {sellerId,number,status:"pending","payment.mode":"test","payment.status":"unpaid"};
  const order = await orders.findOne(selector);
  if (!order) throw Error("Order unavailable");
  const breakdown = preview(order.totalGrosze,commissionBps);
  const existing = order.payment.sessionId;
  const session = existing ? await stripe.checkout.sessions.retrieve(existing) :
    await stripe.checkout.sessions.create({
      mode:"payment",allowed_payment_method_types:["card"],automatic_tax:{enabled:true},client_reference_id:number,
      metadata:{orderNumber:number},payment_intent_data:{metadata:{orderNumber:number}},
      line_items:[{quantity:1,price_data:{tax_behavior:"inclusive",currency:"pln",unit_amount:order.totalGrosze,
        product_data:{name:"QUALITET Shop – test " + number}}}],
      success_url:"http://localhost:3000/?checkout=return",
      cancel_url:"http://localhost:3000/?checkout=cancel"
    },{idempotencyKey:"shop-lab-"+number});
  validate(session,order);
  if (session.status !== "open" || !session.url || (existing && existing !== session.id))
    throw Error("Checkout not open");
  if (!existing) {
    const saved = await orders.updateOne({...selector,_id:order._id,"payment.sessionId":{$exists:false}},
      {$set:{"payment.sessionId":session.id,"payment.preview":breakdown,updatedAt:new Date()}});
    if (!saved.modifiedCount && !await orders.findOne({...selector,"payment.sessionId":session.id}))
      throw Error("Order changed");
  }
  return session.url;
}

export async function confirm(db, stripe, sessionId) {
  if (!clients.has(stripe)) throw Error("Use sandboxClient");
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_test_")) throw Error("Test session required");
  const orders = collection(db);
  const selector = {"payment.mode":"test","payment.sessionId":sessionId};
  const order = await orders.findOne(selector);
  if (!order) throw Error("Unknown session");
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  validate(session,order);
  if (session.id !== sessionId) throw Error("Session mismatch");
  if (session.status !== "complete" || session.payment_status !== "paid") return "unpaid";
  if (typeof session.payment_intent !== "string" || !session.payment_intent.startsWith("pi_"))
    throw Error("Payment reference missing");
  const tax = session.total_details?.amount_tax;
  if (session.automatic_tax?.status !== "complete" || !Number.isSafeInteger(tax) ||
      tax < 0 || tax > order.totalGrosze) throw Error("Incomplete tax details");
  const now = new Date();
  const result = await orders.updateOne({...selector,_id:order._id,status:"pending",
    totalGrosze:session.amount_total,"payment.status":"unpaid"},
    {$set:{status:"confirmed","payment.status":"paid","payment.intent":session.payment_intent,
      "payment.taxGrosze":tax,"payment.confirmedAt":now,updatedAt:now}});
  if (result.modifiedCount) return "confirmed";
  if (await orders.findOne({...selector,_id:order._id,"payment.status":"paid",
    "payment.intent":session.payment_intent})) return "duplicate";
  throw Error("Manual reconciliation required");
}

export async function signedEvent(db, stripe, raw, signature, secret) {
  if (!clients.has(stripe)) throw Error("Use sandboxClient");
  if (!Buffer.isBuffer(raw) || !secret?.startsWith("whsec_")) throw Error("Raw webhook and secret required");
  const event = stripe.webhooks.constructEvent(raw,signature,secret);
  if (event.livemode !== false || !["checkout.session.completed",
    "checkout.session.async_payment_succeeded"].includes(event.type)) return "ignored";
  return confirm(db,stripe,event.data.object.id);
}
