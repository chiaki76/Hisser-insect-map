import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cron from "node-cron";

import hotspotsRouter from "./routes/hotspots.js";
import placesRouter from "./routes/places.js";
import speciesRouter from "./routes/species.js";
import { runSync } from "./services/sync.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

app.use("/api/hotspots", hotspotsRouter);
app.use("/api/places", placesRouter);
app.use("/api/species", speciesRouter);

// 手動觸發同步（保護起來避免被濫用打爆 iNaturalist API）
app.post("/api/admin/sync", async (req, res) => {
  const key = req.header("x-admin-key");
  if (!key || key !== process.env.ADMIN_API_KEY) {
    return res.status(401).json({ error: "未授權" });
  }
  try {
    // 不等待完成，直接回應，避免 HTTP 逾時（同步可能跑好幾分鐘）
    res.json({ status: "started" });
    await runSync();
  } catch (err) {
    console.error("[admin/sync] 失敗", err);
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`[server] 台灣昆蟲熱點地圖 API 啟動於 port ${PORT}`);
});

// 每天凌晨 3 點自動同步一次 iNaturalist 資料
cron.schedule("0 3 * * *", () => {
  console.log("[cron] 開始每日自動同步");
  runSync().catch((err) => console.error("[cron] 同步失敗", err));
});
