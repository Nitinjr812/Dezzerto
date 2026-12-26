import { fmtP } from "./util";

/* Same layout as the Petpooja KOT: everything bold, Item / Special Note / Qty. */
export function Kot({ b }) {
  return (
    <div className="rcpt kot">
      <div className="c">{fmtP(b.ts)}</div>
      <div className="c">KOT - {b.kot}</div>
      <div className="c">{b.type}</div>
      <div className="dot" />
      <table>
        <thead><tr><th>Item</th><th>Special Note</th><th className="r">Qty.</th></tr></thead>
        <tbody>
          {b.items.map((i, k) => (
            <tr key={k}>
              <td>{i.n}{i.c && <><br />{i.c} [N]</>}</td>
              <td>{i.note || "--"}</td>
              <td className="r">{i.q}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="dot" />
      {b.note && <div>Customer Notes: {b.note}</div>}
    </div>
  );
}

/* Same layout as the Petpooja bill. */
export function Bill({ b, s }) {
  const addr = (s.addr || "").split("\n").filter(Boolean);
  const tq = b.items.reduce((t, i) => t + i.q, 0);
  return (
    <div className="rcpt pp">
      <div className="nm">{s.name}</div>
      {addr.map((a, k) => <div className="ad" key={k}>{a}</div>)}
      {s.ph && <div className="ad">Ph: {s.ph}</div>}
      {s.fssai && <div className="ad">FSSAI Lic No. {s.fssai}</div>}
      <div className="ln2" />
      <div>Name: {b.cust}</div>
      <div className="ln2" />
      <div className="r2"><span>Date: {fmtP(b.ts)}</span><b>{b.type}</b></div>
      <div className="r2"><span>Cashier: {s.cashier || "biller"}</span><span>Bill No.: {b.no}</span></div>
      {b.token ? <div className="tk">Token No.: {b.token}</div> : null}
      <table>
        <thead><tr><th>Item</th><th className="r">Qty.</th><th className="r">Price</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {b.items.map((i, k) => (
            <tr key={k}>
              <td>{i.n}{i.c && <><br />{i.c} [N]</>}</td>
              <td className="r">{i.q}</td><td className="r">{i.p.toFixed(2)}</td><td className="r">{(i.p * i.q).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ln2" />
      <div className="r2"><span>Total Qty: {tq}</span><span>Sub Total {b.sub.toFixed(2)}</span></div>
      {b.disc > 0 && <div className="r2"><span /><span>Discount ({b.disc}%) −{b.d.toFixed(2)}</span></div>}
      {b.od > 0 && <div className="r2"><span /><span>Offer: {b.offer.name} −{b.od.toFixed(2)}</span></div>}
      <div className="ln2" />
      <div className="gt">Grand Total ₹{b.tot.toFixed(2)}</div>
      {!b.paid && <div className="fin">Payment: DUE</div>}
      <div className="ln2" />
      <div className="fin">Thanks &amp; Visit again ...!!!</div>
    </div>
  );
}
