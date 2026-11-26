const API_HOST = import.meta.env.VITE_API_BASE || "https://hisser-insect-map.onrender.com";
const BASE = `${API_HOST}/api`;

async function request(path, { method = "GET", body, adminKey } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(adminKey ? { "x-admin-key": adminKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    throw new Error("管理金鑰錯誤或已失效，請重新輸入。");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `API 錯誤: ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function fetchCuratedHotspots() {
  return request("/hotspots/curated");
}

export function createHotspot(payload, adminKey) {
  return request("/hotspots/curated", { method: "POST", body: payload, adminKey });
}

export function updateHotspot(id, payload, adminKey) {
  return request(`/hotspots/curated/${id}`, { method: "PUT", body: payload, adminKey });
}

export function deleteHotspot(id, adminKey) {
  return request(`/hotspots/curated/${id}`, { method: "DELETE", adminKey });
}

export function triggerSync(adminKey) {
  return request("/admin/sync", { method: "POST", adminKey });
}
