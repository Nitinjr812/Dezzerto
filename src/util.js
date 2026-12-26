import { useEffect, useState } from "react";
export const money = (n) => "₹" + +(+n).toFixed(2);
export const fmtP = (t) => {
  const d = new Date(t), p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fmtD = (t) => {
  const d = new Date(t);
  return d.toLocaleDateString("en-IN") + " " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};
export const newCur = () => ({ type: "Dine In", items: [], disc: 0, note: "", cust: "", phone: "", pay: "Cash", paid: true, comp: false, split: false, cash: 0, kot: 0, offerId: null });
/* Same maths as the server: manual discount % first, then the offer. */
export const offerAmt = (o, lines, disc) => {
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
};
export const calc = (cur, offer, menu = []) => {
  const sub = cur.items.reduce((s, i) => s + i.p * i.q, 0), d = (sub * cur.disc) / 100;
  const lines = cur.items.map((i) => ({ id: i.id, c: (menu.find((m) => m.id === i.id) || {}).c, p: i.p, q: i.q }));
  const od = offer && !cur.comp && sub >= offer.min ? offerAmt(offer, lines, cur.disc) : 0;
  return { sub, d, od, tot: cur.comp ? 0 : Math.max(0, Math.round(sub - d - od)) };
};
export const offerText = (o, menu = []) => {
  let w = "";
  if (o.scope === "cat") w = " on " + o.cat;
  else if (o.scope === "items") {
    const n = (o.items || []).map((id) => (menu.find((m) => m.id === id) || {}).n).filter(Boolean);
    w = " on " + n.slice(0, 2).join(", ") + (n.length > 2 ? " +" + (n.length - 2) + " more" : "");
  }
  const each = o.scope && o.scope !== "bill" && o.type === "flat" ? " each" : "";
  return (o.type === "percent" ? o.value + "% OFF" : money(o.value) + " OFF") + each + w + (o.min ? " · min bill " + money(o.min) : "");
};
/* The order being typed lives on this device, so it survives a refresh. */
export function useCur() {
  const [c, setC] = useState(() => { try { return JSON.parse(localStorage.getItem("pos_cur")) || newCur(); } catch { return newCur(); } });
  useEffect(() => { try { localStorage.setItem("pos_cur", JSON.stringify(c)); } catch { /* ignore */ } }, [c]);
  return [c, setC];
}
