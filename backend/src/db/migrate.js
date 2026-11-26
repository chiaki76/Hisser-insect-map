import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf-8");
  console.log("[migrate] 建立資料表...");
  await pool.query(sql);
  console.log("[migrate] 完成");
  await pool.end();
}

migrate().catch((err) => {
  console.error("[migrate] 失敗", err);
  process.exit(1);
});
