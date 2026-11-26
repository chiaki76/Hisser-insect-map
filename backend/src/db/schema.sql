-- 台灣昆蟲熱點地圖 - 資料庫結構

-- 精選賞蟲景點（人工整理）
CREATE TABLE IF NOT EXISTS curated_hotspots (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  best_season VARCHAR(100),          -- 例如「4-6月」
  target_species TEXT,               -- 例如「獨角仙、長臂金龜」
  difficulty VARCHAR(50),            -- 例如「輕鬆／需申請入山證」
  cover_image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 從 iNaturalist 同步下來的原始觀察紀錄
CREATE TABLE IF NOT EXISTS inat_observations (
  id BIGINT PRIMARY KEY,             -- iNaturalist observation id
  taxon_id INT,
  taxon_name VARCHAR(255),
  common_name VARCHAR(255),
  iconic_taxon VARCHAR(100),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  observed_on DATE,
  quality_grade VARCHAR(20),
  license_code VARCHAR(50),          -- 授權條款，顯示照片時務必尊重
  photo_url TEXT,
  observer_login VARCHAR(255),
  synced_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inat_obs_latlng ON inat_observations (lat, lng);
CREATE INDEX IF NOT EXISTS idx_inat_obs_taxon ON inat_observations (taxon_id);

-- 依網格聚合後的熱區統計（給地圖熱力圖 / 標記使用，避免前端一次載入全部觀察點）
CREATE TABLE IF NOT EXISTS hotspot_grid (
  grid_lat DOUBLE PRECISION NOT NULL,
  grid_lng DOUBLE PRECISION NOT NULL,
  observation_count INT NOT NULL DEFAULT 0,
  species_count INT NOT NULL DEFAULT 0,
  top_species JSONB,                 -- [{taxon_name, common_name, count}, ...]
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (grid_lat, grid_lng)
);

-- 附近景點查詢結果快取（OpenStreetMap Overpass API，用來降低重複查詢的延遲與流量）
CREATE TABLE IF NOT EXISTS places_cache (
  osm_id VARCHAR(255) PRIMARY KEY,    -- 例如 "node/123456789" 或 "way/987654321"
  hotspot_lat DOUBLE PRECISION,
  hotspot_lng DOUBLE PRECISION,
  name VARCHAR(255),
  tourism_type VARCHAR(100),          -- tourism/natural/leisure 標籤值，例如 attraction、viewpoint
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  extra_tags JSONB,                   -- website、opening_hours、wikidata 等額外資訊
  cached_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_places_cache_latlng ON places_cache (hotspot_lat, hotspot_lng);
