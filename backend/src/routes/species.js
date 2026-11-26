import express from "express";
import { pool } from "../db/pool.js";

const router = express.Router();

// GET /api/species/search?q=黃胸黑翅螢
// 給搜尋框自動完成用：依中文俗名或學名模糊比對，只查已同步進資料庫的物種
router.get("/search", async (req, res) => {
  const q = (req.query.q || "").trim();
  if (q.length === 0) return res.json([]);

  try {
    const { rows } = await pool.query(
      `SELECT taxon_name, common_name, COUNT(*)::int AS observation_count
       FROM inat_observations
       WHERE lat IS NOT NULL AND lng IS NOT NULL
         AND (common_name ILIKE $1 OR taxon_name ILIKE $1)
       GROUP BY taxon_name, common_name
       ORDER BY observation_count DESC
       LIMIT 10`,
      [`%${q}%`]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "搜尋物種失敗" });
  }
});

export default router;
