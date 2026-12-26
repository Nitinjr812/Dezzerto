export default function Header({ d, go, setModal, newOrder, findNo }) {
  const icons = [["⏻", "Item On/Off", "onoff"], ["🏪", "Store", "set"], ["📡", "Live View", "dash"], ["🧾", "Orders", "orders"]];
  const key = (k) => (e) => { if (e.key === "Enter") findNo(e.target.value, k); };
  return (
    <header id="hdr">
      <button className="ic" onClick={() => setModal({ kind: "drawer" })} aria-label="Menu"><b>☰</b></button>
      <div className="logo">DZ</div>
      <button className="newo" onClick={newOrder}>New Order</button>
      <input className="hs" placeholder="Bill No" inputMode="numeric" onKeyDown={key("no")} />
      <input className="hs" placeholder="KOT No" inputMode="numeric" onKeyDown={key("kot")} />
      <span style={{ flex: 1 }} />
      {icons.map((a) => <button key={a[2]} className="ic" onClick={() => go(a[2])}><b>{a[0]}</b>{a[1]}</button>)}
      <button className="ic" onClick={() => setModal({ kind: "recent" })}><b>🕘</b>Recent</button>
      <button className="ic" onClick={() => setModal({ kind: "held" })}><b>⏸</b>Hold{d.held.length > 0 && <i className="badge">{d.held.length}</i>}</button>
    </header>
  );
}
