import { useEffect, useMemo, useState, useCallback } from "react";
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, GeoJSON, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.heat";
import { fetchNearbyAttractions, fetchSpeciesHotspots } from "../api.js";
import SpeciesSearch from "./SpeciesSearch.jsx";

const TAIWAN_CENTER = [23.72, 121.35];
const DEFAULT_ZOOM = 8.25;

const TAIWAN_BOUNDS = [
  [21.4, 118.1],
  [25.7, 123.5],
];

const TEAM_VIDEOS = [
  {
    id: "ep1",
    tag: "No.01 昆蟲圖鑑",
    title: "EP.2 在學校找蟲直到老師發現 -豆芫菁",
    duration: "00:32",
    url: "https://www.youtube.com/shorts/kjiung4t5AE/",
    youtubeId: "uekBqY4k_E8",
  },
  {
    id: "ep2",
    tag: "No.02 昆蟲圖鑑",
    title: "EP.4 在學校找蟲直到老師發現 - 藍艷騷金龜",
    duration: "06:15",
    url: "https://www.youtube.com/shorts/Kc_IeJgn8vY/",
    youtubeId: "Kc_IeJgn8vY",
  },
  {
    id: "ep3",
    tag: "No.03 昆蟲大學堂",
    title: "EP.01 六隻腳不一定是昆蟲？！普通昆蟲學入門：昆蟲特徵、分類與神奇的跳蟲觀察",
    duration: "05:11",
    url: "https://www.youtube.com/watch?v=7xE7PcFu16M&t=6s",
    youtubeId: "7xE7PcFu16M",
  },
];

const TEAM_CHANNEL_URL = "https://www.youtube.com/channel/UCLqaAALxWhO9HHQvyOKYPvw";

function getBugStyle(targetSpecies = "") {
  if (targetSpecies.includes("螢")) {
    return { emoji: "✨", border: "#fbbf24", bg: "#fffbeb" };
  }
  if (targetSpecies.includes("蝶") || targetSpecies.includes("蛾")) {
    return { emoji: "🦋", border: "#f472b6", bg: "#fdf2f8" };
  }
  if (
    targetSpecies.includes("天牛") ||
    targetSpecies.includes("鍬") ||
    targetSpecies.includes("獨角仙") ||
    targetSpecies.includes("甲蟲")
  ) {
    return { emoji: "🪲", border: "#34d399", bg: "#ecfdf5" };
  }
  if (targetSpecies.includes("蜂") || targetSpecies.includes("蟻")) {
    return { emoji: "🐝", border: "#fb923c", bg: "#fff7ed" };
  }
  if (targetSpecies.includes("蜻") || targetSpecies.includes("豆娘")) {
    return { emoji: "🧚", border: "#38bdf8", bg: "#f0f9ff" };
  }
  return { emoji: "🐞", border: "#fb7185", bg: "#fff1f2" };
}

function makeCuratedIcon(targetSpecies = "") {
  const { emoji, border, bg } = getBugStyle(targetSpecies);
  const html = `
    <div class="cute-sticker-pin" style="background:${bg}; border-color:${border};">
      <span class="cute-sticker-emoji">${emoji}</span>
    </div>
  `;
  return L.divIcon({
    html,
    className: "specimen-marker cute-marker-wrapper",
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -20],
  });
}

function buildOceanMaskGeoJson(twGeoJson) {
  const holes = [];
  for (const feature of twGeoJson.features || []) {
    const geom = feature.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      holes.push(geom.coordinates[0]);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        holes.push(poly[0]);
      }
    }
  }

  const outerRing = [
    [100, 10],
    [140, 10],
    [140, 40],
    [100, 40],
    [100, 10],
  ];

  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [outerRing, ...holes],
    },
  };
}

function HeatLayer({ points }) {
  const map = useMap();

  useEffect(() => {
    const heat = L.heatLayer(points, {
      radius: 22,
      blur: 18,
      maxZoom: 12,
      max: 3,
      minOpacity: 0.2,
      gradient: {
        0.2: "#a7f3d0",
        0.45: "#fde68a",
        0.75: "#fdba74",
        1.0: "#fb7185",
      },
    }).addTo(map);

    if (heat._canvas) heat._canvas.style.opacity = 0.72;

    return () => {
      map.removeLayer(heat);
    };
  }, [map, points]);

  return null;
}

function FitBoundsToPoints({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
  }, [map, points]);

  return null;
}

function FlyToLocation({ target }) {
  const map = useMap();

  useEffect(() => {
    if (!target) return;
    map.flyTo([target.lat, target.lng], target.zoom || 12, {
      duration: 1.2,
    });
  }, [map, target]);

  return null;
}

function AttractionsList({ entry }) {
  if (!entry || entry.loading) {
    return <div style={{ fontSize: 12, color: "#8c7a6b" }}>🔍 正在尋找附近好去處...</div>;
  }
  if (!entry.data || entry.data.length === 0) {
    return <div style={{ fontSize: 12, color: "#8c7a6b" }}>附近暫無登錄的旅遊景點喔</div>;
  }
  return (
    <ul style={{ margin: 0, paddingLeft: 16 }}>
      {entry.data.slice(0, 8).map((a) => (
        <li key={a.osm_id} style={{ fontSize: 12, marginBottom: 3, color: "#4a3f35" }}>
          {a.name}
          {a.tourism_type ? `（${a.tourism_type}）` : ""}
        </li>
      ))}
    </ul>
  );
}

export default function MapView({
  curatedHotspots,
  observedGeojson,
  showHeatmap,
  showCurated,
  focusedLocation,
}) {
  const [attractionsByHotspot, setAttractionsByHotspot] = useState({});
  const [heatVisible, setHeatVisible] = useState(true);
  const [videoDrawerOpen, setVideoDrawerOpen] = useState(false);
  const [oceanMask, setOceanMask] = useState(null);

  const [speciesQuery, setSpeciesQuery] = useState(null);
  const [speciesResult, setSpeciesResult] = useState(null);
  const [speciesLoading, setSpeciesLoading] = useState(false);
  const [speciesError, setSpeciesError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("https://raw.githubusercontent.com/g0v/twgeojson/master/json/twCounty2010.geo.json").then((r) =>
        r.ok ? r.json() : { features: [] }
      ),
      fetch("https://raw.githubusercontent.com/g0v/twgeojson/master/json/twTown1982.geo.json")
        .then((r) => (r.ok ? r.json() : { features: [] }))
        .then((townData) => ({
          features: (townData.features || []).filter(
            (f) => f.properties?.COUNTYNAME === "臺北市" || f.properties?.COUNTYNAME === "台北市"
          ),
        })),
    ])
      .then(([countyData, taipeiData]) => {
        if (!cancelled) {
          const merged = {
            type: "FeatureCollection",
            features: [...(countyData.features || []), ...(taipeiData.features || [])],
          };
          if (merged.features.length > 0) {
            setOceanMask(buildOceanMaskGeoJson(merged));
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const heatPoints = useMemo(() => {
    if (!observedGeojson?.features) return [];
    return observedGeojson.features.map((f) => {
      const [lng, lat] = f.geometry.coordinates;
      return [lat, lng, Math.min(f.properties.observation_count / 5, 3)];
    });
  }, [observedGeojson]);

  const loadAttractions = useCallback((hotspot) => {
    setAttractionsByHotspot((prev) => {
      if (prev[hotspot.id]) return prev;
      return { ...prev, [hotspot.id]: { loading: true, data: [] } };
    });

    fetchNearbyAttractions(hotspot.lat, hotspot.lng)
      .then((result) => {
        setAttractionsByHotspot((prev) => ({
          ...prev,
          [hotspot.id]: { loading: false, data: result.places || [] },
        }));
      })
      .catch((err) => {
        console.error("查詢附近景點失敗", err);
        setAttractionsByHotspot((prev) => ({
          ...prev,
          [hotspot.id]: { loading: false, data: [] },
        }));
      });
  }, []);

  const handleSpeciesSelect = useCallback((name) => {
    setSpeciesQuery(name);
    setSpeciesResult(null);
    setSpeciesError(null);
    setSpeciesLoading(true);

    fetchSpeciesHotspots(name)
      .then((result) => setSpeciesResult(result))
      .catch((err) => {
        console.error("查詢物種熱區失敗", err);
        setSpeciesError("查詢失敗，請稍後再試。");
      })
      .finally(() => setSpeciesLoading(false));
  }, []);

  const handleSpeciesClear = useCallback(() => {
    setSpeciesQuery(null);
    setSpeciesResult(null);
    setSpeciesError(null);
    setSpeciesLoading(false);
  }, []);

  const speciesActive = Boolean(speciesQuery);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <SpeciesSearch onSelect={handleSpeciesSelect} onClear={handleSpeciesClear} activeQuery={speciesQuery} />

      <div
        style={{
          position: "absolute",
          top: 16,
          right: 16,
          zIndex: 1000,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 10,
        }}
      >
        {!speciesActive && showHeatmap && (
          <button
            type="button"
            className="heat-toggle-btn"
            onClick={() => setHeatVisible((v) => !v)}
            aria-pressed={heatVisible}
            style={{
              padding: "8px 16px",
              borderRadius: 999,
              border: heatVisible ? "2px solid #fda4af" : "2px solid #e7e5e4",
              background: heatVisible ? "#fff1f2" : "#fffdf9",
              color: heatVisible ? "#e11d48" : "#57534e",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 4px 12px rgba(92, 75, 59, 0.12)",
              transition: "all 0.2s ease",
            }}
          >
            {heatVisible ? "✨ 觀察熱區：顯示中" : "🌿 觀察熱區：已隱藏"}
          </button>
        )}

        <button
          type="button"
          onClick={() => setVideoDrawerOpen((v) => !v)}
          aria-expanded={videoDrawerOpen}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 999,
            border: "2px solid #fcd34d",
            background: videoDrawerOpen ? "#fef3c7" : "#fffbeb",
            color: "#b45309",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: "0 4px 12px rgba(92, 75, 59, 0.12)",
            transition: "all 0.2s ease",
          }}
        >
          <span>🎬 團隊影片推薦</span>
          <span style={{ fontSize: 11 }}>{videoDrawerOpen ? "▲" : "▼"}</span>
        </button>

        {videoDrawerOpen && (
          <div
            style={{
              width: 290,
              maxHeight: "68vh",
              overflowY: "auto",
              background: "#fffdf9",
              border: "2px solid #fde68a",
              borderRadius: 18,
              padding: 14,
              boxShadow: "0 10px 28px rgba(92, 75, 59, 0.18)",
              fontFamily: "var(--font-body)",
              color: "#4a3f35",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
                paddingBottom: 8,
                borderBottom: "1px dashed #fde68a",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14, color: "#78350f" }}>
                🎥 昆蟲大學堂・精選影片
              </div>
              <button
                type="button"
                onClick={() => setVideoDrawerOpen(false)}
                aria-label="關閉影片推薦欄"
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#a8a29e",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {TEAM_VIDEOS.map((video) => {
                const thumbUrl = video.youtubeId
                  ? `https://img.youtube.com/vi/${video.youtubeId}/mqdefault.jpg`
                  : null;

                return (
                  <a
                    key={video.id}
                    href={video.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "flex",
                      gap: 10,
                      padding: 8,
                      borderRadius: 12,
                      background: "#fffbeb",
                      border: "1px solid #fef3c7",
                      textDecoration: "none",
                      color: "#4a3f35",
                      transition: "transform 0.15s ease, box-shadow 0.15s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-1px)";
                      e.currentTarget.style.boxShadow = "0 4px 10px rgba(245, 158, 11, 0.15)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div
                      style={{
                        width: 84,
                        height: 54,
                        borderRadius: 8,
                        overflow: "hidden",
                        flexShrink: 0,
                        background: "linear-gradient(135deg, #fde68a 0%, #fed7aa 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        position: "relative",
                      }}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={video.title}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <span style={{ fontSize: 22 }}>▶️</span>
                      )}
                      {video.duration && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: 3,
                            right: 4,
                            background: "rgba(41, 37, 36, 0.78)",
                            color: "#fff",
                            fontSize: 9,
                            fontWeight: 700,
                            padding: "1px 4px",
                            borderRadius: 4,
                          }}
                        >
                          {video.duration}
                        </span>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "inline-block",
                          fontSize: 10,
                          fontWeight: 700,
                          background: "#fef3c7",
                          color: "#b45309",
                          padding: "1px 6px",
                          borderRadius: 999,
                          marginBottom: 3,
                        }}
                      >
                        {video.tag}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          lineHeight: 1.35,
                          color: "#292524",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {video.title}
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>

            <a
              href={TEAM_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "block",
                textAlign: "center",
                marginTop: 12,
                padding: "7px 12px",
                borderRadius: 999,
                background: "#f59e0b",
                color: "#ffffff",
                fontSize: 12,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              前往完整影片頻道 →
            </a>
          </div>
        )}
      </div>

      {speciesActive && (
        <div className="species-result-banner">
          {speciesLoading && <div>🔍 搜尋「{speciesQuery}」中...</div>}
          {!speciesLoading && speciesError && <div style={{ color: "#e11d48" }}>{speciesError}</div>}
          {!speciesLoading && !speciesError && speciesResult && (
            <>
              {speciesResult.total_observations === 0 ? (
                <div>
                  查無「{speciesQuery}」的觀察紀錄。可能尚未同步到資料庫，或試試其他中文俗名／學名關鍵字。
                </div>
              ) : (
                <>
                  <div className="species-result-title">
                    🐞 {speciesResult.matched_names.join("、")}
                  </div>
                  <div className="species-result-stats">
                    共 {speciesResult.total_observations} 筆觀察紀錄・{speciesResult.grid_cell_count} 個熱區網格
                    {speciesResult.points_truncated ? "（地圖僅顯示最近 500 筆）" : ""}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      <MapContainer
        center={TAIWAN_CENTER}
        zoom={DEFAULT_ZOOM}
        zoomSnap={0.25}
        minZoom={7.5}
        maxBounds={TAIWAN_BOUNDS}
        maxBoundsViscosity={0.85}
        style={{ width: "100%", height: "100%", background: "#cfe7ef" }}
      >
        <FlyToLocation target={focusedLocation} />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="basemap-cute"
        />

        {oceanMask && (
          <GeoJSON
            data={oceanMask}
            style={{
              fillColor: "#cfe7ef",
              fillOpacity: 1,
              color: "#ffffff",
              weight: 2.5,
              opacity: 0.9,
              interactive: false,
            }}
          />
        )}

        {!speciesActive && showHeatmap && heatVisible && heatPoints.length > 0 && (
          <HeatLayer points={heatPoints} />
        )}

        {showCurated &&
          curatedHotspots.map((h) => (
            <Marker
              key={h.id}
              position={[h.lat, h.lng]}
              icon={makeCuratedIcon(h.target_species)}
              eventHandlers={{ popupopen: () => loadAttractions(h) }}
            >
              <Popup>
                <div style={{ fontFamily: "var(--font-body)", color: "#4a3f35", maxWidth: 230, padding: "2px" }}>
                  <div
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 16,
                      fontWeight: 700,
                      color: "#292524",
                      marginBottom: 6,
                    }}
                  >
                    {getBugStyle(h.target_species).emoji} {h.name}
                  </div>
                  {h.best_season && (
                    <div
                      style={{
                        display: "inline-block",
                        fontSize: 11,
                        fontWeight: 600,
                        background: "#fef3c7",
                        color: "#b45309",
                        padding: "2px 8px",
                        borderRadius: 999,
                        marginBottom: 4,
                        marginRight: 4,
                      }}
                    >
                      🗓️ {h.best_season}
                    </div>
                  )}
                  {h.target_species && (
                    <div
                      style={{
                        display: "inline-block",
                        fontSize: 11,
                        fontWeight: 600,
                        background: "#dcfce7",
                        color: "#15803d",
                        padding: "2px 8px",
                        borderRadius: 999,
                        marginBottom: 6,
                      }}
                    >
                      🌿 {h.target_species}
                    </div>
                  )}
                  {h.description && (
                    <div style={{ fontSize: 12, lineHeight: 1.55, color: "#57534e", marginBottom: 8 }}>
                      {h.description}
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#78716c",
                      borderTop: "1px dashed #e7e5e4",
                      paddingTop: 6,
                      marginBottom: 4,
                    }}
                  >
                    🎒 順遊景點推薦
                  </div>
                  <AttractionsList entry={attractionsByHotspot[h.id]} />
                </div>
              </Popup>
            </Marker>
          ))}

        {speciesActive && speciesResult?.points?.length > 0 && (
          <>
            <FitBoundsToPoints points={speciesResult.points} />
            {speciesResult.points.map((p) => (
              <CircleMarker
                key={p.id}
                center={[p.lat, p.lng]}
                radius={7}
                pathOptions={{
                  color: "#ffffff",
                  weight: 2,
                  fillColor: "#3b82f6",
                  fillOpacity: 0.9,
                }}
              >
                <Popup>
                  <div style={{ fontFamily: "var(--font-body)", color: "#4a3f35", fontSize: 12, width: 200 }}>
                    {p.photo_url && (
                      <a
                        href={`https://www.inaturalist.org/observations/${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: "block", marginBottom: 8 }}
                      >
                        <img
                          src={p.photo_url}
                          alt={p.common_name || p.taxon_name}
                          style={{
                            width: "100%",
                            height: 135,
                            objectFit: "cover",
                            borderRadius: 10,
                            border: "1px solid #e7e5e4",
                            display: "block",
                          }}
                        />
                      </a>
                    )}

                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>
                      🐛 {p.common_name || p.taxon_name}
                    </div>

                    {p.common_name && p.taxon_name && (
                      <div style={{ fontStyle: "italic", color: "#78716c", marginBottom: 4 }}>
                        {p.taxon_name}
                      </div>
                    )}

                    {p.observed_on && <div style={{ marginBottom: 2 }}>📅 觀察日期：{p.observed_on}</div>}
                    {p.observer_login && <div style={{ marginBottom: 6 }}>📷 觀察者：{p.observer_login}</div>}

                    <a
                      href={`https://www.inaturalist.org/observations/${p.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-block",
                        marginTop: 4,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: "#eff6ff",
                        color: "#2563eb",
                        fontWeight: 700,
                        textDecoration: "none",
                        border: "1px solid #bfdbfe",
                      }}
                    >
                      🔗 前往 iNaturalist 查看紀錄
                    </a>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </>
        )}
      </MapContainer>
    </div>
  );
}