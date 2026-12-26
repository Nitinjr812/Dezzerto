import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { calc, money, newCur, offerText } from "./util";

export default function Pos({ d, load, toast, cur, setCur, cat, setCat, setModal }) {
  const [q, setQ] = useState("");
  const tsRef = useRef();
  const offers = d.offers.filter((o) => o.on), inOff = cat === "__offers" && !q && offers.length > 0;
  const qm = {};
  cur.items.forEach((i) => (qm[i.id] = i.q));
  const list = q ? d.menu.filter((m) => m.n.toLowerCase().includes(q.toLowerCase())) : d.menu.filter((m) => m.c === cat);
  const add = (m) => setCur((c) => {
    const e = c.items.find((i) => i.id === m.id);
    return { ...c, items: e ? c.items.map((i) => (i.id === m.id ? { ...i, q: i.q + 1 } : i)) : [...c.items, { id: m.id, n: m.n, p: m.p, q: 1, note: "" }] };
  });
  return (
    <div className="pos">
      <div className="cats">
        {offers.length > 0 && <button className={inOff ? "on" : ""} onClick={() => { setCat("__offers"); setQ(""); if (tsRef.current) tsRef.current.scrollTop = 0; }}>🏷️ Offers ({offers.length})</button>}
        {d.cats.map((c) => (
          <button key={c} className={c === cat && !q ? "on" : ""} onClick={() => { setCat(c); setQ(""); if (tsRef.current) tsRef.current.scrollTop = 0; }}>{c} [N]</button>
        ))}
      </div>
      <div className="mid">
        <div className="sbar"><input id="sq" className="big" placeholder="Search item" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="tscroll" ref={tsRef}>
          <div className="tiles">
            {inOff ? offers.map((o) => (
              <button key={"o" + o.id} className={"tile " + (cur.offerId === o.id ? "in" : "")} onClick={() => setCur((c) => ({ ...c, offerId: c.offerId === o.id ? null : o.id }))}>
                {o.name}<small>{offerText(o, d.menu)}</small>
                {cur.offerId === o.id && <i className="qb">✓</i>}
              </button>
            )) : list.length ? list.map((m) => (
              <button key={m.id} className={`tile ${m.v ? "" : "nv"} ${m.off ? "off" : ""} ${qm[m.id] ? "in" : ""}`} onClick={() => add(m)}>
                {m.n} [N]<small>{money(m.p)}</small>{qm[m.id] && <i className="qb">{qm[m.id]}</i>}
              </button>
            )) : <div className="empty">No items here. Add items from Menu &amp; Categories.</div>}
          </div>
        </div>
      </div>
      <Cart d={d} load={load} toast={toast} cur={cur} setCur={setCur} setModal={setModal} />
    </div>
  );
}

function Cart({ d, load, toast, cur, setCur, setModal }) {
  const [showC, setShowC] = useState(false), [showN, setShowN] = useState(false), [moreP, setMoreP] = useState(false);
  const offer = d.offers.find((o) => o.id === cur.offerId && o.on);
  const c = calc(cur, offer, d.menu), n = cur.items.reduce((s, i) => s + i.q, 0);
  const modes = ["Cash", "Card", "Due", "Other", "More"], more = ["UPI", "Wallet"];
  const set = (p) => setCur((x) => ({ ...x, ...p }));
  const qty = (id, dq) => setCur((x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, q: i.q + dq } : i)).filter((i) => i.q > 0) }));
  const setNote = (id, v) => setCur((x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, note: v.trim() } : i)) }));
  const setPay = (m) => { if (m === "More") setMoreP((v) => !v); else set({ pay: m, paid: m !== "Due" }); };

  const lines = useRef(), prev = useRef(0);
  useEffect(() => {
    if (cur.items.length > prev.current && lines.current) lines.current.scrollTop = lines.current.scrollHeight;
    prev.current = cur.items.length;
  }, [cur.items.length]);

  const noItems = () => { if (!cur.items.length) { toast("Add at least one item first"); return true; } return false; };
  const kotNo = async () => { if (cur.kot) return cur.kot; const { kot } = await api.post("/kot"); set({ kot }); return kot; };

  const doKot = async (print) => {
    if (noItems()) return;
    try {
      const k = await kotNo();
      if (print) setModal({ kind: "kot", print: true, bill: { kot: k, ts: Date.now(), type: cur.type, items: cur.items.map((i) => ({ ...i, c: (d.menu.find((m) => m.id === i.id) || {}).c })), note: cur.note } });
      else toast("KOT #" + k + " sent");
    } catch (e) { toast(e.message); }
  };
  const saveBill = async (mode) => {
    if (noItems()) return;
    try {
      const kot = await kotNo();
      const b = await api.post("/bills", { kot, type: cur.type, items: cur.items, note: cur.note, cust: cur.cust, phone: cur.phone, disc: cur.disc, offerId: cur.offerId, comp: cur.comp, pay: cur.pay, paid: cur.paid, split: cur.split, cash: cur.cash });
      setCur(newCur()); setShowC(false); setShowN(false);
      await load();
      if (mode === "save") toast("Bill #" + b.no + " saved");
      else setModal({ kind: mode, bill: b, print: mode === "both" });
    } catch (e) { toast(e.message); }
  };
  const hold = async () => {
    if (!cur.items.length) return toast("Nothing to hold");
    try { await api.post("/held", cur); setCur(newCur()); await load(); toast("Order on hold"); } catch (e) { toast(e.message); }
  };

  return (
    <div className="right">
      <div className="tabs">
        {["Dine In", "Delivery", "Pick Up"].map((t) => <button key={t} className={cur.type === t ? "on" : ""} onClick={() => set({ type: t })}>{t}</button>)}
      </div>
      <div className="cbar">
        <button className={showC ? "on" : ""} onClick={() => setShowC(!showC)} aria-label="Customer">👤</button>
        <button className={showN ? "on" : ""} onClick={() => setShowN(!showN)} aria-label="Order note">💬</button>
        <div style={{ flex: 1, padding: "0 12px", color: "var(--mut)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{cur.cust} {cur.note}</div>
      </div>
      {showC && (
        <div className="foot" style={{ display: "flex", gap: 6 }}>
          <input placeholder="Customer name" value={cur.cust} onChange={(e) => set({ cust: e.target.value })} style={{ flex: 1, minWidth: 0 }} />
          <input placeholder="Phone" inputMode="tel" value={cur.phone} onChange={(e) => set({ phone: e.target.value })} style={{ width: 130 }} />
        </div>
      )}
      {showN && (
        <div className="foot"><input placeholder="Order note for KOT (no onion, take away…)" value={cur.note} onChange={(e) => set({ note: e.target.value })} style={{ width: "100%" }} /></div>
      )}
      <div className="ohead"><b>Current Order</b><span>{n} item{n === 1 ? "" : "s"}</span><button className="lnk" onClick={() => setCur({ ...newCur(), type: cur.type })} disabled={!n}>Clear all</button></div>
      <div className="thead"><span>ITEMS</span><span>QTY</span><span>PRICE</span><span></span></div>
      <div className="lines" ref={lines}>
        {cur.items.length ? cur.items.map((i) => (
          <div className="ci" key={i.id}>
            <div className="cn">
              <b>{i.n}</b><small>{money(i.p)} × {i.q}</small>
              <input className="nt" placeholder="Note for KOT" defaultValue={i.note} onBlur={(e) => setNote(i.id, e.target.value)} />
            </div>
            <div className="cr">
              <b>{money(i.p * i.q)}</b>
              <div className="q"><button onClick={() => qty(i.id, -1)} aria-label="Less">−</button><span>{i.q}</span><button onClick={() => qty(i.id, 1)} aria-label="More">+</button></div>
            </div>
            <button className="x" onClick={() => qty(i.id, -999)} aria-label="Remove item">✕</button>
          </div>
        )) : (
          <div className="empty"><div style={{ fontSize: 44 }}>🍽️</div><b style={{ color: "var(--ink)" }}>No Item Selected</b><br />Please Select Item from Left Menu Item</div>
        )}
      </div>
      <div className="foot">
        <div className="sum">
          <div><span>Sub total</span><span>{money(c.sub)}</span></div>
          {cur.disc > 0 && !cur.comp && <div><span>Discount ({cur.disc}%)</span><span>−{money(c.d)}</span></div>}
          {cur.comp && <div><span>Complimentary</span><span>−{money(c.sub)}</span></div>}
          {offer && !cur.comp && (c.od > 0
            ? <div style={{ color: "var(--acc)" }}><span>Offer: {offer.name} <button className="x" onClick={() => set({ offerId: null })} aria-label="Remove offer">✕</button></span><span>−{money(c.od)}</span></div>
            : <div style={{ color: "var(--acc)" }}><span>{offer.name}: {c.sub < offer.min ? "add " + money(offer.min - c.sub) + " more" : "add an eligible item"} to apply</span></div>)}
          <div className="gt"><span>Total</span><span>{money(c.tot)}</span></div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <span>Disc % <input type="number" min="0" max="100" value={cur.disc} style={{ width: 58, padding: "4px 6px" }} onChange={(e) => set({ disc: Math.min(100, Math.max(0, +e.target.value || 0)) })} /></span>
          <button className={"sec " + (cur.split ? "on" : "")} onClick={() => set({ split: !cur.split })}>Split</button>
          <label><input type="checkbox" checked={cur.comp} onChange={(e) => set({ comp: e.target.checked })} /> Complimentary</label>
        </div>
        {cur.split && !cur.comp && (
          <div style={{ marginTop: 8 }}>Cash <input type="number" min="0" value={cur.cash} style={{ width: 90 }} onChange={(e) => set({ cash: Math.max(0, +e.target.value || 0) })} /> + Card {money(Math.max(0, c.tot - cur.cash))}</div>
        )}
        <div className="pm">
          {modes.map((m) => (
            <button key={m} className={m === cur.pay || (m === "More" && more.includes(cur.pay)) ? "on" : ""} onClick={() => setPay(m)}>{m === "More" ? (more.includes(cur.pay) ? cur.pay : "More ▾") : m}</button>
          ))}
          {moreP && more.map((m) => <button key={m} className={cur.pay === m ? "on" : ""} onClick={() => { setMoreP(false); setPay(m); }}>{m}</button>)}
        </div>
        <label style={{ display: "block", textAlign: "center", marginBottom: 8 }}><input type="checkbox" checked={cur.paid} onChange={(e) => set({ paid: e.target.checked })} /> It’s Paid</label>
        <div className="acts">
          <button onClick={() => saveBill("save")}>Save</button>
          <button onClick={() => saveBill("both")}>Save &amp; Print</button>
          <button onClick={() => saveBill("ebill")}>Save &amp; EBill</button>
          <button className="dk" onClick={() => doKot(true)}>KOT</button>
          <button className="dk" onClick={() => doKot(true)}>KOT &amp; Print</button>
          <button className="ol" onClick={hold}>Hold</button>
        </div>
      </div>
    </div>
  );
}
