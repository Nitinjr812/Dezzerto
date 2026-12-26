const KEY = "pos_key";
const call = async (method, url, body) => {
  const r = await fetch("/api" + url, {
    method,
    headers: { "Content-Type": "application/json", "x-pos-key": localStorage.getItem(KEY) || "" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    const p = window.prompt("Password");
    if (p === null) throw new Error("Password required");
    localStorage.setItem(KEY, p);
    return call(method, url, body);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
};
export const api = {
  get: (u) => call("GET", u),
  post: (u, b) => call("POST", u, b),
  put: (u, b) => call("PUT", u, b),
  patch: (u, b) => call("PATCH", u, b),
  del: (u) => call("DELETE", u),
};