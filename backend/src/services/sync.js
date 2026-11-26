import dotenv from "dotenv";
import { pool } from "../db/pool.js";
import { fetchTaiwanInsectObservations } from "./inaturalist.js";
import { aggregateToGrid } from "./grid.js";

dotenv.config();

async function upsertObservations(observations) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const obs of observations) {
      if (obs.lat == null || obs.lng == null) continue;
      await client.query(
        `INSERT INTO inat_observations
          (id, taxon_id, taxon_name, common_name, iconic_taxon, lat, lng,
           observed_on, quality_grade, license_code, photo_url, observer_login, synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
         ON CONFLICT (id) DO UPDATE SET
           taxon_name = EXCLUDED.taxon_name,
           common_name = EXCLUDED.common_name,
           quality_grade = EXCLUDED.quality_grade,
           photo_url = EXCLUDED.photo_url,
           synced_at = now()`,
        [
          obs.id,
          obs.taxon_id,
          obs.taxon_name,
          obs.common_name,
          obs.iconic_taxon,
          obs.lat,
          obs.lng,
          obs.observed_on,
          obs.quality_grade,
          obs.license_code,
          obs.photo_url,
          obs.observer_login,
        ]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function rebuildHotspotGrid(precision) {
  const { rows } = await pool.query(
    `SELECT id, taxon_name, common_name, lat, lng FROM inat_observations WHERE lat IS NOT NULL AND lng IS NOT NULL`
  );
  const gridCells = aggregateToGrid(rows, precision);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("TRUNCATE hotspot_grid");
    for (const cell of gridCells) {
      await client.query(
        `INSERT INTO hotspot_grid (grid_lat, grid_lng, observation_count, species_count, top_species, updated_at)
         VALUES ($1,$2,$3,$4,$5, now())`,
        [cell.grid_lat, cell.grid_lng, cell.observation_count, cell.species_count, JSON.stringify(cell.top_species)]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return gridCells.length;
}

export async function runSync() {
  const {
    INAT_TAXON_ID,
    INAT_SWLAT,
    INAT_SWLNG,
    INAT_NELAT,
    INAT_NELNG,
    INAT_MAX_PAGES,
    GRID_PRECISION,
  } = process.env;

  console.log("[sync] 開始從 iNaturalist 抓取台灣昆蟲觀察紀錄...");

  const observations = await fetchTaiwanInsectObservations({
    taxonId: INAT_TAXON_ID || 47158,
    swlat: parseFloat(INAT_SWLAT || "21.7"),
    swlng: parseFloat(INAT_SWLNG || "118.0"),
    nelat: parseFloat(INAT_NELAT || "25.6"),
    nelng: parseFloat(INAT_NELNG || "122.3"),
    maxPages: parseInt(INAT_MAX_PAGES || "25", 10),
    onPage: ({ page, count, total }) =>
      console.log(`[sync] 第 ${page} 頁，取得 ${count} 筆（總計約 ${total} 筆）`),
  });

  console.log(`[sync] 共取得 ${observations.length} 筆觀察紀錄，寫入資料庫...`);
  await upsertObservations(observations);

  console.log("[sync] 重新計算熱區網格...");
  const cellCount = await rebuildHotspotGrid(parseFloat(GRID_PRECISION || "0.05"));

  console.log(`[sync] 完成，共 ${cellCount} 個熱區網格。`);
}

// 若直接執行此檔案（node src/services/sync.js），跑一次同步後結束
const isMain = process.argv[1] && process.argv[1].endsWith("sync.js");
if (isMain) {
  runSync()
    .then(() => pool.end())
    .catch((err) => {
      console.error("[sync] 失敗", err);
      process.exit(1);
    });
}
