import express from "express";
import { pool } from "../db/pool.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { aggregateToGrid } from "../services/grid.js";

const router = express.Router();

// GET /api/hotspots/observed - 依 iNaturalist 觀察密度自動產生的熱區網格
router.get("/observed", async (req, res) => {
  try {
    const { minCount = 1 } = req.query;
    const { rows } = await pool.query(
      `SELECT grid_lat, grid_lng, observation_count, species_count, top_species, updated_at
       FROM hotspot_grid
       WHERE observation_count >= $1
       ORDER BY observation_count DESC`,
      [minCount]
    );

    const geojson = {
      type: "FeatureCollection",
      features: rows.map((r) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [r.grid_lng, r.grid_lat] },
        properties: {
          observation_count: r.observation_count,
          species_count: r.species_count,
          top_species: r.top_species,
          updated_at: r.updated_at,
        },
      })),
    };

    res.json(geojson);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "查詢熱區失敗" });
  }
});

// GET /api/hotspots/curated - 人工整理的知名賞蟲景點
router.get("/curated", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, description, lat, lng, best_season, target_species, difficulty, cover_image_url
       FROM curated_hotspots ORDER BY name`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "查詢精選景點失敗" });
  }
});

// POST /api/hotspots/curated - 新增精選景點（需要管理金鑰）
router.post("/curated", requireAdmin, async (req, res) => {
  const { name, description, lat, lng, best_season, target_species, difficulty, cover_image_url } = req.body;

  if (!name || lat == null || lng == null) {
    return res.status(400).json({ error: "name, lat, lng 為必填欄位" });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO curated_hotspots (name, description, lat, lng, best_season, target_species, difficulty, cover_image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [name, description, lat, lng, best_season, target_species, difficulty, cover_image_url]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "新增景點失敗" });
  }
});

// PUT /api/hotspots/curated/:id - 編輯精選景點
router.put("/curated/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, description, lat, lng, best_season, target_species, difficulty, cover_image_url } = req.body;

  try {
    const { rows } = await pool.query(
      `UPDATE curated_hotspots SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        lat = COALESCE($3, lat),
        lng = COALESCE($4, lng),
        best_season = COALESCE($5, best_season),
        target_species = COALESCE($6, target_species),
        difficulty = COALESCE($7, difficulty),
        cover_image_url = COALESCE($8, cover_image_url),
        updated_at = now()
       WHERE id = $9 RETURNING *`,
      [name, description, lat, lng, best_season, target_species, difficulty, cover_image_url, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "找不到該景點" });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "更新景點失敗" });
  }
});

// DELETE /api/hotspots/curated/:id
router.delete("/curated/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query(`DELETE FROM curated_hotspots WHERE id = $1`, [id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "刪除景點失敗" });
  }
});

// GET /api/hotspots/species?name=黃胸黑翅螢
router.get("/species", async (req, res) => {
  const name = (req.query.name || "").trim();
  if (name.length === 0) {
    return res.status(400).json({ error: "name 為必填" });
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, taxon_name, common_name, lat, lng, observed_on, photo_url, observer_login
       FROM inat_observations
       WHERE lat IS NOT NULL AND lng IS NOT NULL
         AND (common_name ILIKE $1 OR taxon_name ILIKE $1)
       ORDER BY observed_on DESC NULLS LAST`,
      [`%${name}%`]
    );

    if (rows.length === 0) {
      return res.json({
        query: name,
        matched_names: [],
        total_observations: 0,
        points: [],
        grid_cell_count: 0,
      });
    }

    const precision = parseFloat(process.env.GRID_PRECISION || "0.05");
    const gridCells = aggregateToGrid(rows, precision);

    const matchedNames = [
      ...new Set(rows.map((r) => r.common_name || r.taxon_name).filter(Boolean)),
    ];

    const points = rows.slice(0, 500).map((r) => ({
      id: r.id,
      taxon_name: r.taxon_name,
      common_name: r.common_name,
      lat: r.lat,
      lng: r.lng,
      observed_on: r.observed_on,
      photo_url: r.photo_url,
      observer_login: r.observer_login,
    }));

    res.json({
      query: name,
      matched_names: matchedNames,
      total_observations: rows.length,
      points,
      points_truncated: rows.length > points.length,
      grid_cell_count: gridCells.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "搜尋物種熱區失敗" });
  }
});

export default router;