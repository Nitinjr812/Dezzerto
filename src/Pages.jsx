import { useState } from "react";
import { api } from "./api";
import { fmtD, money, offerText } from "./util";

export function TwoTap({ onConfirm, children, className = "sec", style, label }) {
  const [armed, setArmed] = useState(false);
  return <button className={className} style={style} aria-label={label} onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? "Sure?" : children}</button>;
}

const run = (fn, load, toast) => async (...a) => { try { await fn(...a); await load(); } catch (e) { toast(e.message); } };

/* ---------- Dashboard ---------- */
export function Dashboard({ d, setView }) {
  const today = new Date().toDateString();
  const tb = d.bills.filter((b) => new Date(b.ts).toDateString() === today);
  const sum = (a) => a.reduce((s, b) => s + b.tot, 0), sales = sum(tb);
  const pm = { Cash: 0, Card: 0, UPI: 0, Wallet: 0, Other: 0, Due: 0 }, top = {};
  let items = 0;
  tb.forEach((b) => {
    if (b.split) { pm.Cash += b.split.cash; pm.Card += b.split.card; } else if (b.pay in pm) pm[b.pay] += b.tot;
    if (!b.paid && b.pay !== "Due") pm.Due += b.tot;
    b.items.forEach((i) => { items += i.q; top[i.n] = (top[i.n] || 0) + i.q; });
  });
  const tl = Object.keys(top).sort((a, b) => top[b] - top[a]).slice(0, 5);
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const dt = new Date(); dt.setDate(dt.getDate() - k);
    days.push({ l: dt.toLocaleDateString("en-IN", { weekday: "short" }), v: sum(d.bills.filter((b) => new Date(b.ts).toDateString() === dt.toDateString())) });
  }
  const mx = Math.max(1, ...days.map((x) => x.v)), due = sum(d.bills.filter((b) => !b.paid));
  const stats = [["Today’s sales", money(sales)], ["Bills today", tb.length], ["Average bill", money(tb.length ? sales / tb.length : 0)], ["Items sold", items], ["Pending due", money(due)], ["On hold", d.held.length]];
  return (
    <div className="page">
      <div className="top"><h1>Dashboard</h1><button className="pri" onClick={() => setView("pos")}>New Bill</button></div>
      <div className="stats">{stats.map((a) => <div className="card" key={a[0]}><span>{a[0]}</span><b>{a[1]}</b></div>)}</div>
      <div className="two">
        <div className="card"><b>Last 7 days</b>
          <div className="bars">{days.map((x, i) => <div key={i}><span>{x.v ? "₹" + x.v : ""}</span><i style={{ height: Math.round((x.v / mx) * 100) + "%" }} /><span>{x.l}</span></div>)}</div>
        </div>
        <div className="card"><b>Payment modes (today)</b>
          <table><tbody>{Object.keys(pm).map((p) => <tr key={p}><td>{p}</td><td style={{ textAlign: "right" }}>{money(pm[p])}</td></tr>)}</tbody></table>
          <b style={{ display: "block", marginTop: 10 }}>Top items (today)</b>
          {tl.length ? <table><tbody>{tl.map((n) => <tr key={n}><td>{n}</td><td style={{ textAlign: "right" }}>{top[n]}</td></tr>)}</tbody></table> : <div className="empty">No sales yet today.</div>}
        </div>
      </div>
      <div className="card"><b>Recent bills</b><BillTable l={d.bills.slice(-6).reverse()} /></div>
    </div>
  );
}

/* ---------- Orders ---------- */
export function BillTable({ l, actions, setModal, load, toast }) {
  if (!l.length) return <div className="empty">No bills yet. Save your first bill from Billing.</div>;
  const markPaid = run((no) => api.patch(`/bills/${no}/paid`), load, toast);
  const del = run((no) => api.del(`/bills/${no}`), load, toast);
  return (
    <div className="wrap">
      <table>
        <thead><tr><th>Bill</th><th>KOT</th><th>Date</th><th>Type</th><th>Customer</th><th>Pay</th><th style={{ textAlign: "right" }}>Total</th><th></th></tr></thead>
        <tbody>
          {l.map((b) => (
            <tr key={b.no}>
              <td>#{b.no}</td><td>{b.kot}</td><td>{fmtD(b.ts)}</td><td>{b.type}</td><td>{b.cust || "-"}</td>
              <td>{b.paid ? b.pay : <b style={{ color: "var(--acc)" }}>Due</b>}</td>
              <td style={{ textAlign: "right" }}>{money(b.tot)}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                {setModal && <button className="sec" onClick={() => setModal({ kind: "both", bill: b })}>View</button>}
                {actions && <> {!b.paid && <button className="sec" onClick={() => markPaid(b.no)}>Mark paid</button>} <TwoTap onConfirm={() => del(b.no)}>Delete</TwoTap></>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Orders({ d, load, toast, setModal }) {
  const l = d.bills.slice().reverse();
  return (
    <div className="page">
      <div className="top"><h1>Orders</h1><span style={{ color: "var(--mut)" }}>{l.length} bills · {money(l.reduce((s, b) => s + b.tot, 0))}</span></div>
      <div className="card"><BillTable l={l} actions setModal={setModal} load={load} toast={toast} /></div>
    </div>
  );
}

/* ---------- Menu & Categories ---------- */
export function MenuManager({ d, load, toast, cat }) {
  const [nc, setNc] = useState(""), [f, setF] = useState({ n: "", c: cat || d.cats[0] || "", p: "", v: "1" });
  const r = (fn) => run(fn, load, toast);
  const addCat = r(async () => { await api.post("/cats", { name: nc }); setNc(""); });
  const delCat = r((c) => api.del("/cats/" + encodeURIComponent(c)));
  const addItem = r(async () => {
    if (!f.n.trim() || f.p === "") throw new Error("Fill name and price");
    await api.post("/menu", { n: f.n, c: f.c || d.cats[0], p: +f.p, v: +f.v });
    setF({ ...f, n: "", p: "" });
  });
  const setP = r(async (id, v) => { await api.patch("/menu/" + id, { p: v }); toast("Price updated"); });
  const delItem = r((id) => api.del("/menu/" + id));
  return (
    <div className="page">
      <div className="top"><h1>Menu & Categories</h1></div>
      <div className="card"><b>Categories</b>
        <div className="chips">
          {d.cats.length ? d.cats.map((c) => (
            <span className="chip" key={c}>{c} <small>({d.menu.filter((m) => m.c === c).length})</small>{" "}
              <TwoTap style={{ padding: "0 7px", borderRadius: 10 }} label="Remove category" onConfirm={() => delCat(c)}>×</TwoTap></span>
          )) : <span className="empty">No categories yet.</span>}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <input placeholder="New category name" value={nc} onChange={(e) => setNc(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <button className="pri" onClick={addCat}>Add category</button>
        </div>
      </div>
      {d.cats.length > 0 && (
        <div className="card"><b>Add item</b>
          <div className="form" style={{ marginTop: 8 }}>
            <label>Item name<input value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></label>
            <label>Category<select value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })}>{d.cats.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Price ₹<input type="number" min="0" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} /></label>
            <label>Type<select value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}><option value="1">Veg</option><option value="0">Non-veg</option></select></label>
            <button className="pri" onClick={addItem}>Add item</button>
          </div>
        </div>
      )}
      {d.cats.map((c) => {
        const l = d.menu.filter((m) => m.c === c);
        return (
          <div className="card" key={c}><b>{c}</b> <small style={{ color: "var(--mut)" }}>{l.length} items</small>
            {l.length ? (
              <div className="wrap"><table><tbody>
                {l.map((m) => (
                  <tr key={m.id}>
                    <td>{m.n}</td><td>{m.v ? "Veg" : "Non-veg"}</td>
                    <td style={{ width: 120 }}>₹ <input type="number" min="0" defaultValue={m.p} style={{ width: 80, padding: "4px 6px" }} onBlur={(e) => +e.target.value !== m.p && setP(m.id, e.target.value)} /></td>
                    <td style={{ textAlign: "right" }}><button className="sec" onClick={() => delItem(m.id)}>Remove</button></td>
                  </tr>
                ))}
              </tbody></table></div>
            ) : <div className="empty">No items yet.</div>}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Item On/Off ---------- */
export function OnOff({ d, load, toast }) {
  const tog = run((id, off) => api.patch("/menu/" + id, { off }), load, toast);
  return (
    <div className="page">
      <div className="top"><h1>Item On/Off</h1><span style={{ color: "var(--mut)" }}>Switch off an item that is out of stock</span></div>
      {d.cats.map((c) => (
        <div className="card" key={c}><b>{c}</b>
          {d.menu.filter((m) => m.c === c).map((m) => (
            <div className="row2" key={m.id}><span>{m.n}</span>
              <label><input type="checkbox" checked={!m.off} onChange={(e) => tog(m.id, !e.target.checked)} /> Available</label>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- Settings ---------- */
export function Settings({ d, load, toast, setModal }) {
  const [s, setS] = useState(d.settings);
  const save = run(async () => { await api.put("/settings", s); toast("Settings saved"); }, load, toast);
  const fld = (k, label, type = "text") => (
    <label>{label}<input type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>
  );
  const test = () => setModal({
    kind: "both", print: true,
    bill: { no: d.settings.next, kot: 1, token: 1, ts: Date.now(), type: "Dine In", note: "Test print", cust: "", sub: 350, disc: 0, d: 0, od: 0, offer: null, tot: 350, pay: "Cash", paid: true,
      items: [{ n: "Test Item", c: "Test Category", p: 100, q: 2, note: "less sugar" }, { n: "Sample Shake", c: "Milk Shake", p: 150, q: 1, note: "" }] },
  });
  return (
    <div className="page">
      <div className="top"><h1>Store Settings</h1></div>
      <div className="card"><div className="form">
        {fld("name", "Restaurant name")}
        <label>Address (one line per row)<textarea rows={3} value={s.addr ?? ""} onChange={(e) => setS({ ...s, addr: e.target.value })} /></label>
        {fld("ph", "Phone")}{fld("fssai", "FSSAI Lic. No.")}{fld("cashier", "Cashier name")}{fld("next", "Next bill no.", "number")}
        <button className="pri" onClick={() => save()}>Save settings</button>
      </div></div>
      <div className="card"><b>Printing</b> <small style={{ color: "var(--mut)" }}>Save first, then press Test print.</small>
        <div className="form" style={{ marginTop: 8 }}>
          {fld("pw", "Paper width (mm)", "number")}{fld("pgh", "Page height (mm, 0 = printer default)", "number")}
          {fld("mt", "Margin top (mm)", "number")}{fld("mb", "Margin bottom (mm)", "number")}{fld("ml", "Margin left (mm)", "number")}{fld("mr", "Margin right (mm)", "number")}
          <button className="pri" onClick={() => save()}>Save</button><button className="sec" onClick={test}>Test print</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Offers ---------- */
export function Offers({ d, load, toast }) {
  const blank = { name: "", type: "flat", value: "", min: "", scope: "bill", cat: "", items: [] };
  const [f, setF] = useState(blank);
  const add = run(async () => { await api.post("/offers", { ...f, cat: f.cat || d.cats[0] }); setF(blank); }, load, toast);
  const tog = run((id, on) => api.patch("/offers/" + id, { on }), load, toast);
  const del = run((id) => api.del("/offers/" + id), load, toast);
  const pick = (id) => setF((x) => ({ ...x, items: x.items.includes(id) ? x.items.filter((i) => i !== id) : [...x.items, id] }));
  const scoped = f.scope !== "bill";
  return (
    <div className="page">
      <div className="top"><h1>Offers</h1><span style={{ color: "var(--mut)" }}>Active offers appear as an Offers category in Billing</span></div>
      <div className="card"><b>New offer</b>
        <div className="form" style={{ marginTop: 8 }}>
          <label>Offer name<input placeholder="e.g. Hot Chocolate Special" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Applies on<select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}><option value="bill">Whole bill</option><option value="cat">A category</option><option value="items">Specific items</option></select></label>
          {f.scope === "cat" && <label>Category<select value={f.cat || d.cats[0]} onChange={(e) => setF({ ...f, cat: e.target.value })}>{d.cats.map((c) => <option key={c}>{c}</option>)}</select></label>}
          <label>Type<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="flat">Flat ₹ off</option><option value="percent">Percent % off</option></select></label>
          <label>{f.type === "percent" ? "Percent %" : scoped ? "Amount ₹ off per item" : "Amount ₹"}<input type="number" min="1" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>
          <label>Min bill ₹ (optional)<input type="number" min="0" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></label>
          <button className="pri" onClick={() => add()}>Add offer</button>
        </div>
        {f.scope === "items" && (
          <div style={{ marginTop: 10, maxHeight: 230, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8, padding: 8 }}>
            {d.cats.map((c) => (
              <div key={c} style={{ marginBottom: 6 }}><b>{c}</b>
                {d.menu.filter((m) => m.c === c).map((m) => <label key={m.id} style={{ display: "block", padding: "2px 0" }}><input type="checkbox" checked={f.items.includes(m.id)} onChange={() => pick(m.id)} /> {m.n}</label>)}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card"><b>All offers</b>
        {d.offers.length ? d.offers.map((o) => (
          <div className="row2" key={o.id}>
            <span><b>{o.name}</b><br /><small style={{ color: "var(--mut)" }}>{offerText(o, d.menu)}</small></span>
            <span style={{ whiteSpace: "nowrap" }}><label><input type="checkbox" checked={!!o.on} onChange={(e) => tog(o.id, e.target.checked)} /> Active</label> <TwoTap onConfirm={() => del(o.id)}>Delete</TwoTap></span>
          </div>
        )) : <div className="empty">No offers yet.</div>}
      </div>
    </div>
  );
}
