import type { NextApiRequest, NextApiResponse } from "next";
import { getShopDatabase } from "../../../server/mongodb";
import { createTestOrder } from "../../../server/test-orders";

export const config = {api:{bodyParser:{sizeLimit:"16kb"}}};
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control","no-store");
  if (process.env.SHOP_TEST_ORDERS !== "true" || process.env.MONGODB_DATABASE !== "shop_lab" ||
      !process.env.MONGODB_URI?.startsWith("mongodb://127.0.0.1:")) return res.status(404).end();
  if (req.method !== "POST") {
    res.setHeader("Allow","POST");
    return res.status(405).end();
  }
  const host = req.headers.host;
  if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      req.headers.origin !== "http://"+host) return res.status(403).end();
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") return res.status(415).end();
  try {
    const result = await createTestOrder(await getShopDatabase(),process.env.PUBLIC_STORE_ID ?? "",
      req.body?.key,req.body?.items);
    return res.status(result.code).json(result);
  } catch {
    return res.status(503).json({error:"Nie potwierdzono zapisu. Ponów próbę."});
  }
}
