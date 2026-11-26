import express from "express";
import { pool } from "../db/pool.js";
import { fetchNearbyAttractionsFromOSM } from "../services/overpass.js";

const router = express.Router();

const CACHE_TTL_HOURS = 24 * 14; // 兩週內重複查詢直接用快取，降低對 Overpass 公用伺服器的負擔

// GET /api/places/nearby?lat=..&lng=..&radius=5000
// 在指定座標附近搜尋觀光景點（OpenStreetMap Overpass API），結果會快取到資料庫
router.get("/nearby", async (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radius = parseInt(req.query.radius || "5000", 10);

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return res.status(400).json({ error: "lat, lng 為必填且需為數字" });
  }

  try {
    // 先查快取（以熱點座標比對是否在有效期限內）
    const cached = await pool.query(
      `SELECT * FROM places_cache
       WHERE hotspot_lat = $1 AND hotspot_lng = $2
         AND cached_at > now() - interval '${CACHE_TTL_HOURS} hours'`,
      [lat, lng]
    );

    if (cached.rows.length > 0) {
      return res.json({ source: "cache", places: cached.rows });
    }

    const results = await fetchNearbyAttractionsFromOSM({ lat, lng, radius });

    const places = results.map((p) => ({
      osm_id: p.osm_id,
      hotspot_lat: lat,
      hotspot_lng: lng,
      name: p.name,
      tourism_type: p.tourism_type,
      lat: p.lat,
      lng: p.lng,
      extra_tags: p.extra_tags,
    }));

    // 寫入快取
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const place of places) {
        await client.query(
          `INSERT INTO places_cache
            (osm_id, hotspot_lat, hotspot_lng, name, tourism_type, lat, lng, extra_tags, cached_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
           ON CONFLICT (osm_id) DO UPDATE SET
             hotspot_lat = EXCLUDED.hotspot_lat,
             hotspot_lng = EXCLUDED.hotspot_lng,
             name = EXCLUDED.name,
             tourism_type = EXCLUDED.tourism_type,
             extra_tags = EXCLUDED.extra_tags,
             cached_at = now()`,
          [
            place.osm_id,
            place.hotspot_lat,
            place.hotspot_lng,
            place.name,
            place.tourism_type,
            place.lat,
            place.lng,
            JSON.stringify(place.extra_tags || {}),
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

    res.json({ source: "overpass", places });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "查詢附近景點失敗" });
  }
});

export default router;
