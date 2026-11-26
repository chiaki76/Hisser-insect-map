import fetch from "node-fetch";

const BASE_URL = "https://api.inaturalist.org/v1/observations";
const TAXA_URL = "https://api.inaturalist.org/v1/taxa";
const USER_AGENT = "InsectMapTaiwan/1.0 (contact: your-email@example.com)";

const zhNameCache = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchObservationsPage({
  page,
  perPage = 200,
  taxonId,
  swlat,
  swlng,
  nelat,
  nelng,
}) {
  const params = new URLSearchParams({
    taxon_id: String(taxonId),
    swlat: String(swlat),
    swlng: String(swlng),
    nelat: String(nelat),
    nelng: String(nelng),
    per_page: String(perPage),
    page: String(page),
    order: "desc",
    order_by: "created_at",
    quality_grade: "research,needs_id",
    photos: "true",
    locale: "zh-TW",
    preferred_place_id: "7887",
  });

  const res = await fetch(`${BASE_URL}?${params.toString()}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`iNaturalist API Error: ${res.status} ${res.statusText}`);
  }

  return res.json();
}

async function enrichTraditionalChineseNames(observations) {
  const missingIds = [
    ...new Set(
      observations
        .map((o) => o.taxon_id)
        .filter((id) => id && !zhNameCache.has(id))
    ),
  ];

  for (let i = 0; i < missingIds.length; i += 30) {
    const batch = missingIds.slice(i, i + 30);
    const params = new URLSearchParams({
      locale: "zh-TW",
      preferred_place_id: "7887",
      all_names: "true",
    });

    try {
      const res = await fetch(`${TAXA_URL}/${batch.join(",")}?${params.toString()}`, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      });

      if (res.ok) {
        const data = await res.json();
        for (const t of data.results || []) {
          const zhEntry = (t.names || []).find(
            (n) =>
              n.locale === "zh-TW" ||
              n.locale === "zh-Hant" ||
              (n.locale === "zh" && /[\u4e00-\u9fa5]/.test(n.name))
          );
          const bestZhName =
            (t.preferred_common_name && /[\u4e00-\u9fa5]/.test(t.preferred_common_name)
              ? t.preferred_common_name
              : null) ||
            zhEntry?.name ||
            null;
          zhNameCache.set(t.id, bestZhName);
        }
      }
    } catch (err) {
      console.error("批次查詢中文俗名失敗", err);
    }

    for (const id of batch) {
      if (!zhNameCache.has(id)) zhNameCache.set(id, null);
    }

    if (i + 30 < missingIds.length) {
      await sleep(1100);
    }
  }

  for (const obs of observations) {
    if (obs.taxon_id && zhNameCache.get(obs.taxon_id)) {
      obs.common_name = zhNameCache.get(obs.taxon_id);
    }
  }
}

export function normalizeObservation(obs) {
  const taxon = obs.taxon || {};
  const bestPhoto = obs.photos?.[0];

  let lat = null;
  let lng = null;
  if (obs.geojson?.coordinates) {
    [lng, lat] = obs.geojson.coordinates;
  } else if (obs.location) {
    const parts = obs.location.split(",");
    lat = parseFloat(parts[0]);
    lng = parseFloat(parts[1]);
  }

  return {
    id: obs.id,
    taxon_id: taxon.id || null,
    taxon_name: taxon.name || null,
    common_name: taxon.preferred_common_name || null,
    iconic_taxon: taxon.iconic_taxon_name || null,
    lat,
    lng,
    observed_on: obs.observed_on || null,
    quality_grade: obs.quality_grade || null,
    license_code: taxon.license_code || obs.license_code || null,
    photo_url: bestPhoto?.url?.replace("square", "medium") || null,
    observer_login: obs.user?.login || null,
  };
}

export async function fetchTaiwanInsectObservations({
  taxonId,
  swlat,
  swlng,
  nelat,
  nelng,
  maxPages = 25,
  onPage,
}) {
  const all = [];
  let totalPages = maxPages;

  for (let page = 1; page <= totalPages; page++) {
    const data = await fetchObservationsPage({
      page,
      taxonId,
      swlat,
      swlng,
      nelat,
      nelng,
    });

    const normalized = (data.results || []).map(normalizeObservation);
    all.push(...normalized);

    if (onPage) onPage({ page, count: normalized.length, total: data.total_results });

    const maxPossiblePages = Math.min(maxPages, Math.ceil(10000 / 200));
    totalPages = Math.min(maxPages, maxPossiblePages, Math.ceil((data.total_results || 0) / 200));

    if (normalized.length === 0) break;

    await sleep(1100);
  }

  await enrichTraditionalChineseNames(all);

  return all;
}