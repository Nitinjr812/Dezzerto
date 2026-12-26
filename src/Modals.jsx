import { api } from "./api";
import { fmtD, money, newCur } from "./util";
import { Bill, Kot } from "./Receipt";

export default function ModalBody({ m, d, cur, setCur, load, setView, setModal, printJobs, logout }) {
  const s = d.settings, close = () => setModal(null);
  const done = (
    <div className="noprint" style={{ textAlign: "right", marginTop: 10 }}>
      {m.bill && <button className="sec" style={{ marginRight: 8 }} onClick={() => printJobs(m.kind === "kot" ? ["kot"] : m.kind === "ebill" ? ["bill"] : ["kot", "bill"])}>Print</button>}
      <button className="pri" onClick={close}>Done</button>
    </div>
  );
  const row = { display: "block", width: "100%", textAlign: "left", marginBottom: 6 };

  if (m.kind === "drawer") {
    const pages = [["pos", "Billing"], ["dash", "Dashboard"], ["orders", "Orders"], ["menu", "Menu & Categories"], ["offers", "Offers"], ["onoff", "Item On/Off"], ["set", "Settings"]];
    const theme = () => { const el = document.documentElement; el.dataset.theme = el.dataset.theme === "dark" ? "light" : "dark"; };
    return (
      <>
        <b>Menu</b>
        <div style={{ marginTop: 8 }}>
          {pages.map((p) => <button key={p[0]} className="sec" style={row} onClick={() => { close(); setView(p[0]); }}>{p[1]}</button>)}
          <button className="sec" style={row} onClick={theme}>Light / Dark</button>
          {localStorage.getItem("pos_key") && <button className="sec" style={{ ...row, marginBottom: 0 }} onClick={() => { close(); logout(); }}>Logout</button>}
        </div>
        {done}
      </>
    );
  }

  if (m.kind === "held") {
    const resume = async (h) => {
      await api.del("/held/" + h.hid);
      if (cur.items.length) await api.post("/held", cur);
      const { hid, ...o } = h;
      setCur({ ...newCur(), ...o });
      await load(); close(); setView("pos");
    };
    const drop = async (id) => { await api.del("/held/" + id); await load(); };
    return (
      <>
        <b>Held orders</b>
        {d.held.length ? d.held.map((h) => (
          <div className="row2" key={h.hid}>
            <span>{h.type} · {h.items.length} items · {money(h.items.reduce((t, i) => t + i.p * i.q, 0))}{h.cust ? " · " + h.cust : ""}</span>
            <span style={{ whiteSpace: "nowrap" }}><button className="sec" onClick={() => resume(h)}>Resume</button> <button className="sec" onClick={() => drop(h.hid)}>Discard</button></span>
          </div>
        )) : <div className="empty">No held orders.</div>}
        {done}
      </>
    );
  }

  if (m.kind === "recent") {
    const l = d.bills.slice(-10).reverse();
    return (
      <>
        <b>Recent bills</b>
        {l.length ? l.map((b) => (
          <div className="row2" key={b.no}>
            <span>#{b.no} · {b.type} · {money(b.tot)}<br /><small style={{ color: "var(--mut)" }}>{fmtD(b.ts)}</small></span>
            <button className="sec" onClick={() => setModal({ kind: "both", bill: b })}>View</button>
          </div>
        )) : <div className="empty">No bills yet.</div>}
        {done}
      </>
    );
  }

  const b = m.bill;
  if (m.kind === "kot") return <><Kot b={b} s={s} />{done}</>;
  if (m.kind === "ebill") {
    const text = `${s.name}\nBill #${b.no}\n` + b.items.map((i) => `${i.n} x${i.q} = ${i.p * i.q}`).join("\n") + `\nTotal ₹${b.tot}\nThank you! Visit again.`;
    const p = (b.phone || "").replace(/\D/g, "");
    return (
      <>
        <Bill b={b} s={s} />
        <div className="noprint" style={{ marginTop: 10 }}>
          <a className="pri" style={{ textDecoration: "none", display: "inline-block", borderRadius: 6, padding: "10px 14px" }} target="_blank" rel="noopener noreferrer"
            href={`https://wa.me/${p.length === 10 ? "91" + p : p}?text=${encodeURIComponent(text)}`}>Send EBill on WhatsApp</a>
        </div>
        {done}
      </>
    );
  }
  return <><Kot b={b} s={s} /><Bill b={b} s={s} />{done}</>;
}