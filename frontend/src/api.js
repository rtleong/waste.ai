// Tiny API wrapper. Vite proxies /api → http://localhost:8000 in dev.
const BASE = "/api";

async function request(path, opts = {}) {
  const res = await fetch(BASE + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      msg = body.detail || JSON.stringify(body);
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  health: () => request("/health"),

  listStreams: () => request("/streams"),
  getStream: (id) => request(`/streams/${id}`),
  createStream: (data) =>
    request("/streams", { method: "POST", body: JSON.stringify(data) }),

  listNegotiations: (streamId) =>
    request(`/negotiations${streamId ? `?stream_id=${streamId}` : ""}`),
  getNegotiation: (id) => request(`/negotiations/${id}`),
  createNegotiation: (data) =>
    request("/negotiations", { method: "POST", body: JSON.stringify(data) }),
  sendMessage: (negId, text) =>
    request(`/negotiations/${negId}/messages`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),

  generateContract: (negId) =>
    request(`/negotiations/${negId}/contract`, { method: "POST" }),
  getContract: (negId) => request(`/negotiations/${negId}/contract`),
};

export const fmt = (n, opts = {}) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0, ...opts }).format(n);
