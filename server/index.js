import "./env.js";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { seed } from "./seed.js";
import * as mongo from "./mongo.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");
const DIST = path.join(__dirname, "..", "dist");

/* The local file is the working copy (the POS keeps running without internet).
  When MONGODB_URI is set, every change is also mirrored to MongoDB in the background. */
const readLocal = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null);
const writeLocal = () => { fs.writeFileSync(FILE + ".tmp", JSON.stringify(db)); fs.renameSync(FILE + ".tmp", FILE); };
const fix = (x) => {
  x.offers = x.offers || []; x.oid = x.oid || 1; x.token = x.token || 0; x.tokenDay = x.tokenDay || "";
  const s = x.settings;
  if (s.name === "Dezerto Cafe" && s.addr === "Mansarovar, Jaipur" && !s.ph && !s.fssai)
    Object.assign(s, { name: "Dézzerto - Jaipur", addr: "72/24 Patel Marg\nMansarover, Jaipur (Raj.)", ph: "+91 98870-20952", fssai: "22225113000495" });
  s.cashier = s.cashier || "biller";
  return x;
};

let db, online = false, flushing = false;
const dirty = new Set(), billOps = [];
const local = readLocal();
if (mongo.enabled) {
  try {
    await mongo.connect();
    online = true;
    if (local) { db = fix(local); await mongo.pushAll(db); console.log("MongoDB: connected, local data synced"); }
    else { const r = await mongo.pull(); db = fix(r || seed()); if (!r) await mongo.pushAll(db); console.log("MongoDB: connected" + (r ? ", data restored from the database" : ", new database created")); }
  } catch (e) {
    if (!local) { console.error("Cannot reach MongoDB and there is no local data yet: " + e.message); process.exit(1); }
    console.warn("MongoDB not reachable, working offline and will retry: " + e.message);
    db = fix(local); dirty.add("all");
  }
} else db = fix(local || seed());
writeLocal();

async function flush() {
  if (!mongo.enabled || flushing || (!dirty.size && !billOps.length)) return;
  flushing = true;
  const d = [...dirty], ops = billOps.splice(0);
  dirty.clear();
  try {
    await mongo.connect();
    if (d.includes("all")) await mongo.pushAll(db);
    else {
      if (d.includes("meta")) await mongo.pushMeta(db);
      for (const n of ["menu", "offers", "held"]) if (d.includes(n)) await mongo.pushList(n, db);
      for (const o of ops) { if (o.put) await mongo.putBill(o.put); else await mongo.delBill(o.del); }
    }
    online = true;
  } catch (e) {
    online = false;
    d.forEach((x) => dirty.add(x));
    billOps.unshift(...ops);
    await mongo.drop();
    console.warn("MongoDB sync pending: " + e.message);
  }
  flushing = false;
}
setInterval(flush, 3000);
process.on("SIGINT", async () => { await flush(); process.exit(0); });

const bad = (m, s = 400) => { const e = new Error(m); e.status = s; throw e; };
const wrap = (fn, tags) => (req, res) => {
  try {
    const r = fn(req);
    if (tags) { writeLocal(); tags.forEach((t) => dirty.add(t)); flush(); }
    res.json(r ?? { ok: true });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
};
const get = (fn) => wrap(fn);
const mut = (fn, ...tags) => wrap(fn, tags);
const str = (v) => String(v ?? "").trim();
/* Discount an offer gives. Whole-bill offers apply to the bill; category/item offers apply per matching line
  (a flat amount is taken off every unit). The manual discount % is applied first. */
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

const app = express();
app.use(express.json({ limit: "1mb" }));
if (process.env.APP_PASSWORD) {
  app.use("/api", (req, res, next) => {
    if (req.path === "/health" || req.headers["x-pos-key"] === process.env.APP_PASSWORD) return next();
    res.status(401).json({ error: "Password required" });
  });
}
app.get("/api/health", get(() => ({ mongo: !mongo.enabled ? "off" : !online ? "offline" : dirty.size || billOps.length ? "syncing" : "online" })));
app.get("/api/bootstrap", get(() => ({ settings: db.settings, cats: db.cats, menu: db.menu, bills: db.bills, held: db.held, offers: db.offers })));

app.put("/api/settings", mut((req) => {
  const b = req.body, s = db.settings;
  s.name = str(b.name) || s.name; s.addr = str(b.addr); s.ph = str(b.ph); s.fssai = str(b.fssai);
  s.next = Math.max(1, Math.floor(+b.next || 1));
  s.cashier = str(b.cashier) || "biller";
  const num = (v, def, lo, hi) => { const x = parseFloat(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : def; };
  s.pw = num(b.pw, 80, 40, 120); s.pgh = num(b.pgh, 0, 0, 1000);
  s.mt = num(b.mt, 2, 0, 30); s.mb = num(b.mb, 8, 0, 30); s.ml = num(b.ml, 3, 0, 30); s.mr = num(b.mr, 3, 0, 30);
}, "meta"));

app.post("/api/cats", mut((req) => {
  const n = str(req.body.name);
  if (!n) bad("Type a category name");
  if (db.cats.some((c) => c.toLowerCase() === n.toLowerCase())) bad("Category already exists");
  db.cats.push(n);
}, "meta"));
app.delete("/api/cats/:name", mut((req) => {
  const n = req.params.name;
  if (db.menu.some((m) => m.c === n)) bad("Remove the items in this category first");
  db.cats = db.cats.filter((c) => c !== n);
}, "meta"));

app.post("/api/menu", mut((req) => {
  const { n, c, p, v } = req.body;
  if (!str(n) || !db.cats.includes(c) || !(+p >= 0)) bad("Fill name and price");
  db.menu.push({ id: db.nid++, n: str(n), c, p: +p, v: +v ? 1 : 0, off: 0 });
}, "menu", "meta"));
app.patch("/api/menu/:id", mut((req) => {
  const m = db.menu.find((x) => x.id === +req.params.id);
  if (!m) bad("Item not found", 404);
  if ("p" in req.body) m.p = Math.max(0, +req.body.p || 0);
  if ("off" in req.body) m.off = req.body.off ? 1 : 0;
}, "menu"));
app.delete("/api/menu/:id", mut((req) => { db.menu = db.menu.filter((x) => x.id !== +req.params.id); }, "menu"));

app.post("/api/offers", mut((req) => {
  const { name, type, value, min, scope, cat, items } = req.body;
  if (!str(name) || !(+value > 0)) bad("Fill offer name and value");
  if (type === "percent" && +value > 100) bad("Percent cannot be more than 100");
  const o = { id: 0, name: str(name), type: type === "percent" ? "percent" : "flat", value: +value, min: Math.max(0, +min || 0), scope: "bill", on: 1 };
  if (scope === "cat") { if (!db.cats.includes(cat)) bad("Choose a category"); o.scope = "cat"; o.cat = cat; }
  if (scope === "items") {
    const ids = (Array.isArray(items) ? items : []).map(Number).filter((id) => db.menu.some((m) => m.id === id));
    if (!ids.length) bad("Choose at least one item");
    o.scope = "items"; o.items = ids;
  }
  o.id = db.oid++;
  db.offers.push(o);
}, "offers", "meta"));
app.patch("/api/offers/:id", mut((req) => {
  const o = db.offers.find((x) => x.id === +req.params.id);
  if (!o) bad("Offer not found", 404);
  if ("on" in req.body) o.on = req.body.on ? 1 : 0;
}, "offers"));
app.delete("/api/offers/:id", mut((req) => { db.offers = db.offers.filter((x) => x.id !== +req.params.id); }, "offers"));

app.post("/api/kot", mut(() => ({ kot: db.kot++ }), "meta"));

app.post("/api/bills", mut((req) => {
  const b = req.body;
  if (!Array.isArray(b.items) || !b.items.length) bad("No items");
  const items = b.items.map((i) => ({ n: str(i.n), p: Math.max(0, +i.p || 0), q: Math.max(1, Math.floor(+i.q || 1)), note: str(i.note), c: (db.menu.find((m) => m.id === +i.id) || {}).c || "" }));
  const sub = items.reduce((s, i) => s + i.p * i.q, 0);
  const disc = Math.min(100, Math.max(0, +b.disc || 0));
  const d = (sub * disc) / 100;
  const ofr = b.comp ? null : db.offers.find((o) => o.id === +b.offerId && o.on && sub >= o.min);
  const lines = b.items.map((i, k) => ({ id: +i.id, c: (db.menu.find((m) => m.id === +i.id) || {}).c, p: items[k].p, q: items[k].q }));
  const od = ofr ? offerAmt(ofr, lines, disc) : 0;
  const tot = b.comp ? 0 : Math.max(0, Math.round(sub - d - od));
  const today = new Date().toDateString();
  if (db.tokenDay !== today) { db.tokenDay = today; db.token = 0; }
  const bill = {
    no: db.settings.next++, kot: +b.kot || db.kot++, token: ++db.token, ts: Date.now(),
    type: ["Dine In", "Delivery", "Pick Up"].includes(b.type) ? b.type : "Dine In",
    items, note: str(b.note), cust: str(b.cust), phone: str(b.phone),
    sub, disc, d, od, offer: ofr ? { name: ofr.name, type: ofr.type, value: ofr.value } : null, tot,
    pay: b.comp ? "Complimentary" : b.split ? "Split" : str(b.pay) || "Cash",
    paid: !!b.comp || (!!b.paid && b.pay !== "Due"),
  };
  if (b.split && !b.comp) {
    const cash = Math.min(Math.max(0, +b.cash || 0), tot);
    bill.split = { cash, card: tot - cash };
  }
  db.bills.push(bill);
  billOps.push({ put: bill });
  return bill;
}, "meta"));
app.patch("/api/bills/:no/paid", mut((req) => {
  const b = db.bills.find((x) => x.no === +req.params.no);
  if (!b) bad("Bill not found", 404);
  b.paid = true;
  if (b.pay === "Due") b.pay = "Cash";
  billOps.push({ put: b });
}));
app.delete("/api/bills/:no", mut((req) => {
  db.bills = db.bills.filter((x) => x.no !== +req.params.no);
  billOps.push({ del: +req.params.no });
}));

app.post("/api/held", mut((req) => {
  if (!Array.isArray(req.body.items) || !req.body.items.length) bad("Nothing to hold");
  db.held.push({ ...req.body, hid: Date.now() + Math.floor(Math.random() * 1000) });
}, "held"));
app.delete("/api/held/:id", mut((req) => { db.held = db.held.filter((h) => h.hid !== +req.params.id); }, "held"));

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.use((req, res) => res.sendFile(path.join(DIST, "index.html")));
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Dezerto POS running:  http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal)
    .forEach((i) => console.log(`On the same Wi-Fi:    http://${i.address}:${PORT}`));
});
