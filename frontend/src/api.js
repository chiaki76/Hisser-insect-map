const API_HOST = import.meta.env.VITE_API_BASE || "https://hisser-insect-map.onrender.com";
const BASE = `${API_HOST}/api`;

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API 錯誤: ${res.status}`);
  return res.json();
}

export function fetchObservedHotspots() {
  return getJSON(`${BASE}/hotspots/observed`);
}

export function fetchCuratedHotspots() {
  return getJSON(`${BASE}/hotspots/curated`);
}

export function fetchNearbyAttractions(lat, lng, radius = 5000) {
  return getJSON(`${BASE}/places/nearby?lat=${lat}&lng=${lng}&radius=${radius}`);
}

export function searchSpecies(query) {
  return getJSON(`${BASE}/species/search?q=${encodeURIComponent(query)}`);
}

export function fetchSpeciesHotspots(name) {
  return getJSON(`${BASE}/hotspots/species?name=${encodeURIComponent(name)}`);
}
