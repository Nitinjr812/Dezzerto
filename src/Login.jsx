import { useState } from "react";

export default function Login({ onLogin, error }) {
  const [pw, setPw] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!pw) return;
    setBusy(true);
    await onLogin(pw);
    setBusy(false);
  };
  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="logo" style={{ alignSelf: "center" }}>DZ</div>
        <h1>Dezerto Cafe POS</h1>
        <label>Password<input type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {error && <div className="login-err">{error}</div>}
        <button className="pri" type="submit" disabled={busy}>{busy ? "Checking…" : "Login"}</button>
      </form>
    </div>
  );
}