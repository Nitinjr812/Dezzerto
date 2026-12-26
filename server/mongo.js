import { MongoClient } from "mongodb";

export const enabled = !!process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || "dezerto_pos";
const KEYS = { menu: "id", offers: "id", held: "hid", bills: "no" };
let client = null, C = null;

export async function connect() {
  if (C) return;
  client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 6000 });
  try {
    await client.connect();
    const d = client.db(DB_NAME);
    C = { meta: d.collection("meta"), menu: d.collection("menu"), offers: d.collection("offers"), held: d.collection("held"), bills: d.collection("bills") };
  } catch (e) {
    await client.close().catch(() => {});
    client = null;
    throw e;
  }
}
export async function drop() {
  C = null;
  if (client) await client.close().catch(() => {});
  client = null;
}

async function replaceAll(name, arr) {
  const k = KEYS[name], col = C[name];
  if (arr.length) await col.bulkWrite(arr.map((x) => ({ replaceOne: { filter: { _id: x[k] }, replacement: { ...x, _id: x[k] }, upsert: true } })));
  await col.deleteMany({ _id: { $nin: arr.map((x) => x[k]) } });
}
export async function pushMeta(db) {
  const { settings, cats, kot, nid, oid, token, tokenDay } = db;
  await C.meta.replaceOne({ _id: "meta" }, { _id: "meta", settings, cats, kot, nid, oid, token, tokenDay }, { upsert: true });
}
export const pushList = (name, db) => replaceAll(name, db[name]);
export async function pushAll(db) {
  await pushMeta(db);
  for (const n of Object.keys(KEYS)) await replaceAll(n, db[n]);
}
export const putBill = (b) => C.bills.replaceOne({ _id: b.no }, { ...b, _id: b.no }, { upsert: true });
export const delBill = (no) => C.bills.deleteOne({ _id: no });
export async function pull() {
  const m = await C.meta.findOne({ _id: "meta" }, { projection: { _id: 0 } });
  if (!m) return null;
  const list = (n) => C[n].find({}, { projection: { _id: 0 } }).sort({ [KEYS[n]]: 1 }).toArray();
  return { ...m, menu: await list("menu"), offers: await list("offers"), held: await list("held"), bills: await list("bills") };
}
