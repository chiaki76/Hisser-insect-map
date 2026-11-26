// OpenStreetMap Overpass API 存取服務
// 文件: https://wiki.openstreetmap.org/wiki/Overpass_API
//
// 完全免費、不需要 API 金鑰。但公用的 overpass-api.de 伺服器有使用規範，
// 請勿短時間內大量查詢；本專案已在 routes/places.js 用資料庫做快取，
// 大幅降低實際打到 Overpass 的次數。若流量成長到需要更穩定的服務，
// 可考慮自架 Overpass 實例，或改用付費鏡像站（如 Geofabrik、Kumi Systems）。

import fetch from "node-fetch";

const DEFAULT_ENDPOINT = "https://overpass-api.de/api/interpreter";
const USER_AGENT = "InsectMapTaiwan/1.0 (contact: your-email@example.com)";

// tourism=* 標籤涵蓋大多數觀光景點；額外加上幾個常見的休閒/自然類別
const TOURISM_VALUES = [
  "attraction",
  "viewpoint",
  "museum",
  "zoo",
  "theme_park",
  "artwork",
  "gallery",
  "picnic_site",
  "camp_site",
];

function buildQuery({ lat, lng, radius }) {
  const tourismRegex = TOURISM_VALUES.join("|");
  return `
    [out:json][timeout:25];
    (
      node["tourism"~"${tourismRegex}"](around:${radius},${lat},${lng});
      way["tourism"~"${tourismRegex}"](around:${radius},${lat},${lng});
      node["natural"="waterfall"](around:${radius},${lat},${lng});
      node["leisure"="park"](around:${radius},${lat},${lng});
    );
    out center 40;
  `;
}

function normalizeElement(el) {
  const lat = el.type === "node" ? el.lat : el.center?.lat;
  const lng = el.type === "node" ? el.lon : el.center?.lon;
  if (lat == null || lng == null) return null;

  const tags = el.tags || {};
  return {
    osm_id: `${el.type}/${el.id}`,
    name: tags.name || tags["name:zh"] || tags["name:en"] || "未命名景點",
    tourism_type: tags.tourism || tags.natural || tags.leisure || null,
    lat,
    lng,
    extra_tags: {
      website: tags.website || null,
      opening_hours: tags.opening_hours || null,
      wikidata: tags.wikidata || null,
    },
  };
}

/**
 * 查詢指定座標附近的觀光景點（OpenStreetMap 資料）
 */
export async function fetchNearbyAttractionsFromOSM({
  lat,
  lng,
  radius = 5000,
  endpoint = DEFAULT_ENDPOINT,
}) {
  const query = buildQuery({ lat, lng, radius });

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    throw new Error(`Overpass API 錯誤: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  return (data.elements || [])
    .map(normalizeElement)
    .filter(Boolean)
    // 同名景點可能同時被 node 和 way 收錄，簡單依名稱去重
    .filter((el, idx, arr) => arr.findIndex((o) => o.name === el.name) === idx);
}
