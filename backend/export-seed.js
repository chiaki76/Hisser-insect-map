import "dotenv/config";
import fs from "fs";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  try {
    const { rows } = await pool.query(
      "SELECT name, description, lat, lng, best_season, target_species, difficulty FROM curated_hotspots ORDER BY id"
    );

    const esc = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

    const sql = rows
      .map(
        (r) =>
          `INSERT INTO curated_hotspots (name, description, lat, lng, best_season, target_species, difficulty) VALUES (${esc(r.name)}, ${esc(r.description)}, ${r.lat}, ${r.lng}, ${esc(r.best_season)}, ${esc(r.target_species)}, ${esc(r.difficulty)});`
      )
      .join("\n\n");

    fs.writeFileSync("./src/db/seed.sql", sql + "\n", "utf8");
    console.log(`✅ 匯出成功！已將資料庫中的 ${rows.length} 筆景點寫入 backend/src/db/seed.sql`);
  } catch (err) {
    console.error("❌ 匯出失敗，錯誤原因：", err.message);
  } finally {
    await pool.end();
  }
}

run();