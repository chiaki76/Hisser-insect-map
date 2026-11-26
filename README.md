# 台灣蟲跡地圖（Insect Map Taiwan）

結合 [iNaturalist](https://www.inaturalist.org/) 台灣昆蟲觀察數據與
[OpenStreetMap](https://www.openstreetmap.org/)（Leaflet 地圖圖資 + Overpass API 景點查詢），
在地圖上呈現：

1. **觀察熱區**：依 iNaturalist 觀察紀錄密度自動聚合成的網格熱力圖
2. **精選賞蟲景點**：人工整理的知名台灣賞蟲地點
3. **周邊旅遊景點**：點擊任一精選景點後，透過 OpenStreetMap Overpass API 查詢附近可順遊的景點
4. **物種熱區搜尋**：在地圖左上角搜尋特定昆蟲（中文俗名或學名皆可，例如「黃胸黑翅螢」），
   會列出該物種所有已同步的觀察點，並自動縮放地圖到涵蓋所有觀察點的範圍

整個專案**不需要任何付費 API 金鑰、也不用綁信用卡**——地圖、景點資料都來自
OpenStreetMap 這種開放資料，iNaturalist 的觀察數據 API 也是公開免金鑰的。

---

## 專案架構

```
insect-map-taiwan/
├── backend/          Node.js + Express API 伺服器
│   ├── src/
│   │   ├── db/           schema.sql、連線池、migrate/seed 腳本
│   │   ├── services/     iNaturalist 抓取邏輯、Overpass 景點查詢、網格聚合、同步排程
│   │   ├── routes/       /api/hotspots、/api/places
│   │   └── server.js
│   └── Dockerfile
├── frontend/         React + Vite + Leaflet + OpenStreetMap
│   ├── src/
│   │   ├── components/MapView.jsx   地圖與圖層（Leaflet + leaflet.heat 熱力圖）
│   │   ├── App.jsx                  主站側欄（精選景點／熱區排行）
│   │   ├── AdminApp.jsx             管理後台
│   │   └── styles/global.css
│   └── Dockerfile
└── docker-compose.yml
```

**資料流：**

```
iNaturalist API ──(每日排程 sync)──▶ PostgreSQL ──▶ 後端 API ──▶ 前端地圖（Leaflet + OSM 圖磚）
                                                     ▲
OpenStreetMap Overpass API ◀─(使用者點擊景點時查詢，並快取兩週)──┘
```

---

## 一、事前準備

**好消息：不用申請任何 API 金鑰。** 只需要：

- 一個可跑 Node.js 20+ 的環境（本機開發或伺服器）
- 一個 PostgreSQL 資料庫（本機、Docker，或雲端代管皆可）

### 使用規範還是要遵守

雖然不用金鑰，OpenStreetMap 和 iNaturalist 的公用伺服器都有「公平使用」規範，
違反的話有可能被暫時封鎖，正式上線前請注意：

**OpenStreetMap 地圖圖磚**（`{s}.tile.openstreetmap.org`，在 `MapView.jsx` 的 `TileLayer` 設定）

- 官方[圖磚使用政策](https://operations.osmfoundation.org/policies/tiles/)不允許高流量的商業網站直接打公用圖磚伺服器
- 個人專案／小流量網站通常沒問題，但流量成長後建議改用：
  - 免費額度較大的第三方圖磚服務（如 [MapTiler](https://www.maptiler.com/)、[Stadia Maps](https://stadiamaps.com/)，通常有慷慨的免費方案）
  - 或自架圖磚伺服器
  - 只要把 `MapView.jsx` 裡 `TileLayer` 的 `url` 換掉即可，其他程式碼不用動

**Overpass API**（`overpass-api.de`，在 `backend/src/services/overpass.js`）

- 公用伺服器一樣有[公平使用規範](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)，避免短時間高頻查詢
- 本專案已在 `places_cache` 資料表做兩週快取，同一個精選景點兩週內只會真正查一次 Overpass，正常使用下負擔很低
- 流量大時可考慮自架 Overpass 實例，或改用付費鏡像站（如 Kumi Systems）

**iNaturalist**

- 公開 API 不需要金鑰，但請遵守其 [API 使用規範](https://www.inaturalist.org/pages/api+recommended+practices)：
  - 請求頻率建議不超過每秒 1 次（`backend/src/services/inaturalist.js` 已內建節流）
  - 在 User-Agent 標示你的應用程式名稱與聯絡方式（記得把程式碼裡的 placeholder 信箱換成你的）
  - 顯示觀察紀錄或照片時，需標註「Data / Photo by iNaturalist」並尊重每筆紀錄的授權條款
    （`license_code` 欄位），部分紀錄為「保留所有權利」不可公開重製照片

---

## 二、本機開發

### 後端

```bash
cd backend
cp .env.example .env    # 填入 DATABASE_URL、ADMIN_API_KEY（不需要任何地圖/景點金鑰）
npm install
npm run migrate          # 建立資料表
psql "$DATABASE_URL" -f src/db/seed.sql   # (可選) 匯入範例精選景點
npm run sync              # 從 iNaturalist 抓取資料、計算熱區（第一次會跑比較久）
npm run dev
```

### 前端

```bash
cd frontend
npm install
npm run dev
```

打開 http://localhost:5173 即可看到地圖，**完全不用設定任何環境變數**。
Vite 已設定將 `/api` 代理到後端 `localhost:4000`。

---

## 三、管理後台

前端內建一個簡易管理後台，網址是主站加上 `/admin.html`（例如本機開發時是
`http://localhost:5173/admin.html`）。功能：

- 新增／編輯／刪除「精選賞蟲景點」（不需要直接操作資料庫或 API 呼叫）
- 一鍵觸發「手動同步 iNaturalist」（呼叫 `POST /api/admin/sync`）

登入方式是輸入後端 `.env` 裡設定的 `ADMIN_API_KEY`，登入狀態存在瀏覽器的
`sessionStorage`（分頁關閉即失效）。這是給內部維運人員用的輕量工具，
**不是完整的帳號權限系統**——正式上線若要開放給多人使用，建議之後加上
真正的登入機制（例如 email + 密碼、SSO），並把管理後台放到獨立網域或路徑，
用反向代理限制只有特定 IP／VPN 可以存取。

## 四、用 Docker Compose 一鍵部署

```bash
cp .env.example .env   # 根目錄，只需要填 ADMIN_API_KEY 和 iNaturalist 相關設定
docker compose up -d --build

# 第一次啟動後，建立資料表並匯入資料
docker compose exec backend npm run migrate
docker compose exec -T postgres psql -U insect_user -d insect_map < backend/src/db/seed.sql
docker compose exec backend npm run sync
```

啟動後：前端在 `http://<你的伺服器>:8080`，後端 API 在 `http://<你的伺服器>:4000`。

正式上線建議：

- 在前面加一層 Nginx/Caddy 或雲端 Load Balancer 處理 HTTPS（Let's Encrypt）
- 將 `postgres` 服務改用雲端代管的 PostgreSQL（如 Cloud SQL、RDS），並移除 compose 內的本機資料庫
- 用系統排程（cron / Cloud Scheduler）呼叫 `POST /api/admin/sync`（帶上 `x-admin-key` header）
  取代 compose 內建的 node-cron，較利於監控與重試
- 依上方「使用規範」章節，評估是否要把地圖圖磚／Overpass 換成付費或自架服務

---

## 五、API 一覽

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| GET | `/api/hotspots/observed` | iNaturalist 觀察密度熱區（GeoJSON） |
| GET | `/api/hotspots/curated` | 精選賞蟲景點清單 |
| POST | `/api/hotspots/curated` | 新增精選景點（需 `x-admin-key` header） |
| PUT | `/api/hotspots/curated/:id` | 編輯精選景點 |
| DELETE | `/api/hotspots/curated/:id` | 刪除精選景點 |
| GET | `/api/places/nearby?lat=&lng=&radius=` | 查詢景點附近的旅遊景點（OpenStreetMap Overpass，含快取） |
| GET | `/api/species/search?q=` | 物種名稱自動完成（依已同步資料庫模糊比對中文俗名／學名） |
| GET | `/api/hotspots/species?name=` | 搜尋特定物種的觀察點與熱區統計 |
| POST | `/api/admin/sync` | 手動觸發 iNaturalist 同步（需管理金鑰） |

管理後台頁面：`/admin.html`

---

## 六、後續可以擴充的方向

- **物種篩選**：在觀察熱區加上依科／目篩選（例如只看鍬形蟲、只看蝶類）
- **物種搜尋涵蓋更廣**：目前的物種搜尋只在「已經同步進資料庫」的觀察紀錄裡比對，
  如果某個物種在台灣的 iNaturalist 紀錄很少或還沒同步過，會查不到。之後可以在查無結果時，
  即時呼叫 iNaturalist 的 `taxa` 查詢 API 做 fallback，用學名精準比對後即時抓資料
- **季節篩選**：依 `observed_on` 月份篩選熱區，呈現「現在適合去哪裡賞蟲」
- **使用者回報**：讓使用者回報自己拍到的昆蟲與地點，比對 iNaturalist 資料建立自己的社群圖層
- **景點照片**：Overpass／OSM 標籤裡常有 `wikidata` 欄位，可以再串接 Wikimedia Commons API
  抓取免費授權的景點照片（`extra_tags.wikidata` 已經存起來，隨時可以擴充）
- **無障礙與效能**：目前熱區是抓全部觀察紀錄即時聚合成網格，若資料量成長到數十萬筆，
  建議改成後端定期產生分層級的聚合資料（依地圖 zoom level 給不同精細度的網格）

---

## 七、資料來源與授權

- 地圖圖資：[OpenStreetMap](https://www.openstreetmap.org/copyright)（ODbL 授權，前端已加上
  「© OpenStreetMap contributors」標註，這是使用 OSM 資料的必要條件，請勿移除）
- 景點資訊：OpenStreetMap（透過 Overpass API 查詢，同樣需遵守 ODbL 授權與署名要求）
- 昆蟲觀察數據：iNaturalist（[使用規範](https://www.inaturalist.org/pages/api+recommended+practices)，
  各筆觀察紀錄依其個別授權條款，請勿未經授權重製照片）
