/* Serverless version of the backend for Vercel. Nothing is kept in memory: every request reads and writes MongoDB. */
import express from "express";
import { seed } from "./seed.js";

const NO_ID = { projection: { _id: 0 } };
const DEF = { cashier: "biller", pw: 80, pgh: 0, mt: 2, mb: 8, ml: 3, mr: 3 };
const bad = (m, s = 400) => { const e = new Error(m); e.status = s; throw e; };
const str = (v) => String(v ?? "").trim();
const numIn = (v, def, lo, hi) => { const x = parseFloat(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : def; };

/* Discount an offer gives (same maths as the laptop server). */
function offerAmt(o, lines, disc) {
  const f = 1 - disc / 100;
  if (!o.scope || o.scope === "bill") {
    const base = lines.reduce((s, l) => s + l.p * l.q, 0) * f;
    return o.type === "percent" ? (base * o.value) / 100 : Math.min(o.value, base);
  }
  const ok = (l) => (o.scope === "items" ? (o.items || []).includes(l.id) : l.c === o.cat);
  return lines.filter(ok).reduce((s, l) => {
    const base = l.p * l.q * f;
    return s + (o.type === "percent" ? (base * o.value) / 100 : Math.min(o.value * l.q, base));
  }, 0);
}

export function createApp(getDb) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  if (process.env.APP_PASSWORD) {
    app.use("/api", (req, res, next) => {
      if (req.path === "/health" || req.headers["x-pos-key"] === process.env.APP_PASSWORD) return next();
      res.status(401).json({ error: "Password required" });
    });
  }

  const collections = async () => {
    const db = await getDb();
    return { db, meta: db.collection("meta"), menu: db.collection("menu"), offers: db.collection("offers"), held: db.collection("held"), bills: db.collection("bills"), counters: db.collection("counters") };
  };
  /* First run: create the settings document and the starter menu. */
  async function ensure(C) {
    const m = await C.meta.findOne({ _id: "meta" });
    if (m) return m;
    const s = seed();
    try {
      await C.meta.insertOne({ _id: "meta", settings: s.settings, cats: s.cats, kot: 1, nid: s.nid, oid: 1 });
      await C.menu.insertMany(s.menu.map((x) => ({ ...x, _id: x.id })));
    } catch (e) { /* another request created it first */ }
    return C.meta.findOne({ _id: "meta" });
  }
  const h = (fn) => async (req, res) => {
    try {
      const C = await collections();
      const m = await ensure(C);
      res.json((await fn(req, C, m)) ?? { ok: true });
    } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  };
  const bump = (C, field) => C.meta.findOneAndUpdate({ _id: "meta" }, { $inc: { [field]: 1 } }, { returnDocument: "before" });

  app.get("/api/health", async (req, res) => {
    try { const C = await collections(); await C.db.command({ ping: 1 }); res.json({ mongo: "online" }); }
    catch (e) { res.json({ mongo: "offline", error: e.message }); }
  });

  app.get("/api/bootstrap", h(async (req, C, m) => {
    const since = Date.now() - 90 * 864e5; // the app shows the last 90 days of bills
    const [menu, offers, held, bills] = await Promise.all([
      C.menu.find({}, NO_ID).sort({ id: 1 }).toArray(),
      C.offers.find({}, NO_ID).sort({ id: 1 }).toArray(),
      C.held.find({}, NO_ID).sort({ hid: 1 }).toArray(),
      C.bills.find({ ts: { $gte: since } }, NO_ID).sort({ no: 1 }).toArray(),
    ]);
    return { settings: { ...DEF, ...m.settings }, cats: m.cats, menu, bills, held, offers };
  }));

  app.put("/api/settings", h(async (req, C, m) => {
    const b = req.body;
    await C.meta.updateOne({ _id: "meta" }, { $set: {
      "settings.name": str(b.name) || m.settings.name, "settings.addr": str(b.addr), "settings.ph": str(b.ph), "settings.fssai": str(b.fssai),
      "settings.next": Math.max(1, Math.floor(+b.next || 1)), "settings.cashier": str(b.cashier) || "biller",
      "settings.pw": numIn(b.pw, 80, 40, 120), "settings.pgh": numIn(b.pgh, 0, 0, 1000),
      "settings.mt": numIn(b.mt, 2, 0, 30), "settings.mb": numIn(b.mb, 8, 0, 30), "settings.ml": numIn(b.ml, 3, 0, 30), "settings.mr": numIn(b.mr, 3, 0, 30),
    } });
  }));

  app.post("/api/cats", h(async (req, C, m) => {
    const n = str(req.body.name);
    if (!n) bad("Type a category name");
    if (m.cats.some((c) => c.toLowerCase() === n.toLowerCase())) bad("Category already exists");
    await C.meta.updateOne({ _id: "meta" }, { $push: { cats: n } });
  }));
  app.delete("/api/cats/:name", h(async (req, C) => {
    if (await C.menu.countDocuments({ c: req.params.name })) bad("Remove the items in this category first");
    await C.meta.updateOne({ _id: "meta" }, { $pull: { cats: req.params.name } });
  }));

  app.post("/api/menu", h(async (req, C, m) => {
    const { n, c, p, v } = req.body;
    if (!str(n) || !m.cats.includes(c) || !(+p >= 0)) bad("Fill name and price");
    const id = (await bump(C, "nid")).nid;
    await C.menu.insertOne({ _id: id, id, n: str(n), c, p: +p, v: +v ? 1 : 0, off: 0 });
  }));
  app.patch("/api/menu/:id", h(async (req, C) => {
    const set = {};
    if ("p" in req.body) set.p = Math.max(0, +req.body.p || 0);
    if ("off" in req.body) set.off = req.body.off ? 1 : 0;
    if (!Object.keys(set).length) return;
    const r = await C.menu.updateOne({ _id: +req.params.id }, { $set: set });
    if (!r.matchedCount) bad("Item not found", 404);
  }));
  app.delete("/api/menu/:id", h(async (req, C) => { await C.menu.deleteOne({ _id: +req.params.id }); }));

  app.post("/api/offers", h(async (req, C, m) => {
    const { name, type, value, min, scope, cat, items } = req.body;
    if (!str(name) || !(+value > 0)) bad("Fill offer name and value");
    if (type === "percent" && +value > 100) bad("Percent cannot be more than 100");
    const o = { name: str(name), type: type === "percent" ? "percent" : "flat", value: +value, min: Math.max(0, +min || 0), scope: "bill", on: 1 };
    if (scope === "cat") { if (!m.cats.includes(cat)) bad("Choose a category"); o.scope = "cat"; o.cat = cat; }
    if (scope === "items") {
      const want = (Array.isArray(items) ? items : []).map(Number);
      const found = await C.menu.find({ _id: { $in: want } }, { projection: { _id: 1 } }).toArray();
      if (!found.length) bad("Choose at least one item");
      o.scope = "items"; o.items = found.map((x) => x._id);
    }
    o.id = (await bump(C, "oid")).oid || 1;
    await C.offers.insertOne({ ...o, _id: o.id });
  }));
  app.patch("/api/offers/:id", h(async (req, C) => {
    if (!("on" in req.body)) return;
    const r = await C.offers.updateOne({ _id: +req.params.id }, { $set: { on: req.body.on ? 1 : 0 } });
    if (!r.matchedCount) bad("Offer not found", 404);
  }));
  app.delete("/api/offers/:id", h(async (req, C) => { await C.offers.deleteOne({ _id: +req.params.id }); }));

  app.post("/api/kot", h(async (req, C) => ({ kot: (await bump(C, "kot")).kot || 1 })));

  app.post("/api/bills", h(async (req, C) => {
    const b = req.body;
    if (!Array.isArray(b.items) || !b.items.length) bad("No items");
    const ids = b.items.map((i) => +i.id);
    const docs = await C.menu.find({ _id: { $in: ids } }, { projection: { _id: 1, c: 1 } }).toArray();
    const catOf = Object.fromEntries(docs.map((x) => [x._id, x.c]));
    const items = b.items.map((i) => ({ n: str(i.n), p: Math.max(0, +i.p || 0), q: Math.max(1, Math.floor(+i.q || 1)), note: str(i.note), c: catOf[+i.id] || "" }));
    const sub = items.reduce((s, i) => s + i.p * i.q, 0);
    const disc = Math.min(100, Math.max(0, +b.disc || 0));
    const d = (sub * disc) / 100;
    let ofr = null;
    if (!b.comp && b.offerId) { const o = await C.offers.findOne({ _id: +b.offerId }); if (o && o.on && sub >= o.min) ofr = o; }
    const lines = b.items.map((i, k) => ({ id: +i.id, c: catOf[+i.id], p: items[k].p, q: items[k].q }));
    const od = ofr ? offerAmt(ofr, lines, disc) : 0;
    const tot = b.comp ? 0 : Math.max(0, Math.round(sub - d - od));
    const no = (await bump(C, "settings.next")).settings.next;
    const kot = +b.kot || (await bump(C, "kot")).kot || 1;
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // token restarts at 1 every day (IST)
    const token = (await C.counters.findOneAndUpdate({ _id: "token:" + day }, { $inc: { n: 1 } }, { upsert: true, returnDocument: "after" })).n;
    const bill = {
      no, kot, token, ts: Date.now(),
      type: ["Dine In", "Delivery", "Pick Up"].includes(b.type) ? b.type : "Dine In",
      items, note: str(b.note), cust: str(b.cust), phone: str(b.phone),
      sub, disc, d, od, offer: ofr ? { name: ofr.name, type: ofr.type, value: ofr.value } : null, tot,
      pay: b.comp ? "Complimentary" : b.split ? "Split" : str(b.pay) || "Cash",
      paid: !!b.comp || (!!b.paid && b.pay !== "Due"),
    };
    if (b.split && !b.comp) { const cash = Math.min(Math.max(0, +b.cash || 0), tot); bill.split = { cash, card: tot - cash }; }
    await C.bills.insertOne({ ...bill, _id: no });
    return bill;
  }));
  app.patch("/api/bills/:no/paid", h(async (req, C) => {
    const b = await C.bills.findOne({ _id: +req.params.no });
    if (!b) bad("Bill not found", 404);
    await C.bills.updateOne({ _id: b._id }, { $set: { paid: true, pay: b.pay === "Due" ? "Cash" : b.pay } });
  }));
  app.delete("/api/bills/:no", h(async (req, C) => { await C.bills.deleteOne({ _id: +req.params.no }); }));

  app.post("/api/held", h(async (req, C) => {
    if (!Array.isArray(req.body.items) || !req.body.items.length) bad("Nothing to hold");
    const { _id, hid: _old, ...rest } = req.body;
    const hid = Date.now() + Math.floor(Math.random() * 1000);
    await C.held.insertOne({ ...rest, hid, _id: hid });
  }));
  app.delete("/api/held/:id", h(async (req, C) => { await C.held.deleteOne({ _id: +req.params.id }); }));

  return app;
}