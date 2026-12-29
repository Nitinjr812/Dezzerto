import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { newCur, useCur } from "./util";
import Header from "./Header.jsx";
import Pos from "./Pos.jsx";
import Login from "./Login.jsx";
import ModalBody from "./Modals.jsx";
import { Dashboard, MenuManager, Offers, OnOff, Orders, Settings } from "./Pages.jsx";

/* ---------- printing helpers ---------- */
const num = (v, def) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : def);
const printCfg = (s) => ({ w: num(s.pw, 80), h: num(s.pgh, 0), mt: num(s.mt, 2), mb: num(s.mb, 8), ml: num(s.ml, 3), mr: num(s.mr, 3) });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SLACK_MM = 8; // spare length added to every page (printers lose a few mm to their own margins)
const ONE_JOB = true; // true = KOT and bill in ONE print (one click). false = two separate prints.

/* Writes the @page size/margins and the receipt padding used when printing. */
function applyPrintCss(c, h) {
  let el = document.getElementById("print-cfg");
  if (!el) { el = document.createElement("style"); el.id = "print-cfg"; document.head.appendChild(el); }
  el.textContent = `@page{${h > 0 ? `size:${c.w}mm ${h}mm;` : ""}margin:0}@media print{.sheet{width:${c.w}mm!important}.rcpt{padding:${c.mt}mm ${c.mr}mm ${c.mb}mm ${c.ml}mm!important}}`;
}

/* Height (in mm) a receipt takes on paper, so the page is cut to fit it instead of a long blank page. */
function receiptHeightMm(node, c) {
  const box = document.createElement("div");
  box.style.cssText = `position:absolute;left:-9999px;top:0;width:${c.w}mm;`;
  const cl = node.cloneNode(true);
  cl.style.cssText = `max-width:none;margin:0;border:0;box-sizing:border-box;width:${c.w}mm;padding:${c.mt}mm ${c.mr}mm ${c.mb}mm ${c.ml}mm;`;
  box.appendChild(cl);
  document.body.appendChild(box);
  const h = cl.getBoundingClientRect().height;
  box.remove();
  return Math.ceil((h / 96) * 25.4) + SLACK_MM;
}

export default function App() {
  const [d, setD] = useState(null), [err, setErr] = useState("");
  const [view, setView] = useState("pos"), [modal, setModal] = useState(null), [msg, setMsg] = useState("");
  const [cur, setCur] = useCur(), [cat, setCat] = useState("");
  const [login, setLogin] = useState(false), [loginErr, setLoginErr] = useState("");
  const tm = useRef();

  const load = useCallback(() => api.get("/bootstrap").then((x) => { setD(x); setErr(""); setLogin(false); }).catch((e) => { if (e.status === 401) setLogin(true); else setErr(e.message); }), []);
  const doLogin = async (pw) => {
    localStorage.setItem("pos_key", pw);
    try { const x = await api.get("/bootstrap"); setD(x); setErr(""); setLogin(false); setLoginErr(""); }
    catch (e) { localStorage.removeItem("pos_key"); setLoginErr(e.status === 401 ? "Wrong password" : e.message); }
  };
  const logout = () => { localStorage.removeItem("pos_key"); setD(null); setLoginErr(""); setLogin(true); };
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!d) return;
    const ok = cat === "__offers" ? d.offers.some((o) => o.on) : d.cats.includes(cat);
    if (!ok) setCat(d.cats[0] || "");
  }, [d, cat]);

  /* KOT and bill go out in ONE print job (one click). Set ONE_JOB = false at the top to print them as two separate jobs. */
  const printJobs = async (parts) => {
    if (!d) return;
    const c = printCfg(d.settings);
    const nodes = parts.map((p) => [p, document.querySelector(p === "kot" ? "#sheet .kot" : "#sheet .pp")]).filter((x) => x[1]);
    if (!nodes.length) return;
    const oldTitle = document.title;
    document.title = " ";
    const heightOf = (node) => (c.h > 0 ? c.h : receiptHeightMm(node, c));
    if (ONE_JOB && nodes.length > 1) {
      document.body.dataset.print = "all";
      applyPrintCss(c, Math.max(...nodes.map((x) => heightOf(x[1]))));
      await wait(200);
      window.print();
      await wait(900);
    } else {
      for (const [p, node] of nodes) {
        document.body.dataset.print = p;
        applyPrintCss(c, heightOf(node));
        await wait(200);
        window.print();
        await wait(900);
      }
    }
    delete document.body.dataset.print;
    document.title = oldTitle;
    applyPrintCss(c, c.h);
  };

  useEffect(() => {
    if (modal?.print) {
      const t = setTimeout(async () => {
        await printJobs(modal.kind === "kot" ? ["kot"] : ["kot", "bill"]);
        setModal((m) => (m === modal ? null : m)); // close the preview by itself once printing is done
      }, 350);
      return () => clearTimeout(t);
    }
  }, [modal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) { const c = printCfg(d.settings); applyPrintCss(c, c.h); } }, [d]);

  const toast = (t) => { setMsg(t); clearTimeout(tm.current); tm.current = setTimeout(() => setMsg(""), 1800); };

  if (login) return <Login onLogin={doLogin} error={loginErr} />;
  if (!d) return <div className="empty">{err ? "Cannot reach the server: " + err : "Loading…"}</div>;

  const ctx = { d, load, toast, cur, setCur, cat, setCat, setView, setModal, printJobs, logout };
  const newOrder = () => { setCur(newCur()); setView("pos"); };
  const findNo = (v, k) => {
    const b = d.bills.find((x) => String(k === "no" ? x.no : x.kot) === v.trim());
    if (!b) return toast("Not found");
    setModal({ kind: k === "kot" ? "kot" : "both", bill: b });
  };
  const pages = {
    pos: <Pos {...ctx} />,
    dash: <Dashboard d={d} setView={setView} />,
    orders: <Orders d={d} load={load} toast={toast} setModal={setModal} />,
    menu: <MenuManager d={d} load={load} toast={toast} cat={cat} />,
    offers: <Offers d={d} load={load} toast={toast} />,
    onoff: <OnOff d={d} load={load} toast={toast} />,
    set: <Settings key={JSON.stringify(d.settings)} d={d} load={load} toast={toast} setModal={setModal} />,
  };

  return (
    <>
      <div id="app">
        <Header d={d} go={setView} setModal={setModal} newOrder={newOrder} findNo={findNo} />
        <main id="main" className={view === "pos" ? "fx" : ""}>{pages[view]}</main>
      </div>
      <div id="modal" className={modal ? "on" : ""}>
        <div id="sheet" className="sheet">{modal && <ModalBody m={modal} {...ctx} />}</div>
      </div>
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}