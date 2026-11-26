import { useEffect, useState, useMemo, useCallback } from "react";
import MapView from "./components/MapView.jsx";
import { fetchCuratedHotspots, fetchObservedHotspots } from "./api.js";

// 射線法判斷經緯度 [lng, lat] 是否落在多邊形內
function pointInRing(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeometry(point, geom) {
  if (!geom) return false;
  if (geom.type === "Polygon") {
    return pointInRing(point, geom.coordinates[0]);
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.some((poly) => pointInRing(point, poly[0]));
  }
  return false;
}

// 查詢經緯度對應的台灣縣市與鄉鎮名稱
function getTaiwanTownLabel(lat, lng, townFeatures) {
  if (!townFeatures || townFeatures.length === 0) return null;
  const pt = [lng, lat];
  for (const f of townFeatures) {
    if (pointInGeometry(pt, f.geometry)) {
      const county = f.properties?.COUNTYNAME || "";
      const town = f.properties?.TOWNNAME || "";
      return `${county} ${town}`.trim();
    }
  }
  return null;
}

export default function App() {
  const [tab, setTab] = useState("curated"); // "curated" | "observed"
  const [curated, setCurated] = useState([]);
  const [observed, setObserved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showCurated, setShowCurated] = useState(true);

  // 台灣鄉鎮界線資料（用於將經緯度轉成縣市鄉鎮名稱）
  const [townFeatures, setTownFeatures] = useState([]);
  // 點擊左側卡片時，通知地圖飛躍至該座標
  const [focusedLocation, setFocusedLocation] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [curatedData, observedData] = await Promise.all([
          fetchCuratedHotspots(),
          fetchObservedHotspots(),
        ]);
        if (cancelled) return;
        setCurated(curatedData);
        setObserved(observedData);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError("無法連線到後端 API，請確認伺服器是否啟動。");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // 載入台灣鄉鎮邊界 GeoJSON 以解析網格所屬縣市鄉鎮
  useEffect(() => {
    let cancelled = false;
    fetch("https://raw.githubusercontent.com/g0v/twgeojson/master/json/twTown1982.geo.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.features) {
          setTownFeatures(data.features);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFocusLocation = useCallback((lat, lng, zoom = 12) => {
    setFocusedLocation({ lat, lng, zoom, ts: Date.now() });
  }, []);

  const topObservedCells = useMemo(() => {
    if (!observed?.features) return [];
    return [...observed.features]
      .sort((a, b) => b.properties.observation_count - a.properties.observation_count)
      .slice(0, 12);
  }, [observed]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand-eyebrow">TAIWAN · INSECTA · FIELD MAP</div>
          <h1 className="brand-title">台灣蟲跡地圖</h1>
          <p className="brand-sub">
            結合 iNaturalist 公民科學觀察數據與精選賞蟲景點，探索台灣各地的昆蟲出沒熱區，
            並查看周邊可順道造訪的旅遊景點。
          </p>
        </div>

        <div className="tab-row">
          <button
            className={`tab-btn ${tab === "curated" ? "active" : ""}`}
            onClick={() => setTab("curated")}
          >
            精選賞蟲景點
          </button>
          <button
            className={`tab-btn ${tab === "observed" ? "active" : ""}`}
            onClick={() => setTab("observed")}
          >
            觀察熱區排行
          </button>
        </div>

        {loading && <div className="empty-note">資料載入中...</div>}
        {error && <div className="empty-note">{error}</div>}

        {!loading && !error && tab === "curated" && (
          <div>
            {curated.length === 0 && (
              <div className="empty-note">
                尚未有精選景點資料。可透過 POST /api/hotspots/curated 新增，
                或直接寫入 curated_hotspots 資料表。
              </div>
            )}
            {curated.map((h, idx) => (
              <div
                key={h.id}
                className="specimen-card"
                onClick={() => handleFocusLocation(h.lat, h.lng, 12)}
                style={{ cursor: "pointer" }}
                title="點擊在地圖上查看此景點"
              >
                <div className="specimen-index">NO. {String(idx + 1).padStart(3, "0")}</div>
                <div className="specimen-name">{h.name}</div>
                {h.target_species && <div className="specimen-latin">{h.target_species}</div>}
                <div className="specimen-meta">
                  {h.best_season && <span>季節 {h.best_season}</span>}
                  {h.difficulty && <span>{h.difficulty}</span>}
                </div>
                {h.description && <div className="specimen-desc">{h.description}</div>}
              </div>
            ))}
          </div>
        )}

        {!loading && !error && tab === "observed" && (
          <div>
            {topObservedCells.length === 0 && (
              <div className="empty-note">
                尚無觀察熱區資料，請先在後端執行 `npm run sync` 從 iNaturalist 同步資料。
              </div>
            )}
            {topObservedCells.map((f, idx) => {
              const [lng, lat] = f.geometry.coordinates;
              const p = f.properties;
              const townLabel = getTaiwanTownLabel(lat, lng, townFeatures);

              return (
                <div
                  key={`${lat}-${lng}`}
                  className="specimen-card"
                  onClick={() => handleFocusLocation(lat, lng, 12)}
                  style={{ cursor: "pointer" }}
                  title="點擊在地圖上查看此熱區"
                >
                  <div className="specimen-index">GRID {String(idx + 1).padStart(3, "0")}</div>
                  <div className="specimen-name">
                    {p.observation_count} 筆觀察 · {p.species_count} 種
                  </div>
                  <div className="specimen-latin">
                    {townLabel ? (
                      <>
                        📍 {townLabel}
                        <span style={{ color: "#9ca3af", fontSize: 11, marginLeft: 6 }}>
                          ({lat.toFixed(2)}, {lng.toFixed(2)})
                        </span>
                      </>
                    ) : (
                      `${lat.toFixed(3)}, ${lng.toFixed(3)}`
                    )}
                  </div>
                  {p.top_species?.length > 0 && (
                    <div className="specimen-desc">
                      常見物種：
                      {p.top_species
                        .slice(0, 3)
                        .map((s) => s.common_name || s.taxon_name)
                        .join("、")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="legend">
          <div className="legend-row">
            <label className="toggle-pill">
              <input
                type="checkbox"
                checked={showHeatmap}
                onChange={(e) => setShowHeatmap(e.target.checked)}
              />
              <span className="legend-dot" style={{ background: "#fb7185" }} />
              iNaturalist 觀察熱區
            </label>
          </div>
          <div className="legend-row">
            <label className="toggle-pill">
              <input
                type="checkbox"
                checked={showCurated}
                onChange={(e) => setShowCurated(e.target.checked)}
              />
              <span className="legend-dot" style={{ background: "#f472b6" }} />
              精選賞蟲景點（點擊可查看附近旅遊點）
            </label>
          </div>
          <div className="legend-row">
            <span className="legend-dot" style={{ background: "#3b82f6" }} />
            搜尋特定物種時顯示的觀察點
          </div>
        </div>

        <a href="/admin.html" className="empty-note" style={{ textDecoration: "underline" }}>
          → 前往管理後台
        </a>
      </aside>

      <main className="map-pane">
        <MapView
          curatedHotspots={curated}
          observedGeojson={observed}
          showHeatmap={showHeatmap}
          showCurated={showCurated}
          focusedLocation={focusedLocation}
        />
      </main>
    </div>
  );
}