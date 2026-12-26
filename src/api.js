const call = async (method, url, body) => {
  const r = await fetch("/api" + url, {
    method,
    headers: { "Content-Type": "application/json", "x-pos-key": localStorage.getItem("pos_key") || "" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { const e = new Error(j.error || "Password required"); e.status = 401; throw e; }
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