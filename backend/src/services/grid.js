// 把觀察紀錄依經緯度網格聚合，用來畫熱區地圖
// precision 例如 0.05 代表把座標四捨五入到 0.05 度（約 5x5 公里見方）

export function snapToGrid(value, precision) {
  return Math.round(value / precision) * precision;
}

/**
 * @param {Array} observations 已標準化的觀察紀錄陣列
 * @param {number} precision 網格精細度（度）
 * @returns {Array} [{grid_lat, grid_lng, observation_count, species_count, top_species}]
 */
export function aggregateToGrid(observations, precision) {
  const cells = new Map();

  for (const obs of observations) {
    if (obs.lat == null || obs.lng == null) continue;

    const gridLat = snapToGrid(obs.lat, precision);
    const gridLng = snapToGrid(obs.lng, precision);
    const key = `${gridLat.toFixed(4)},${gridLng.toFixed(4)}`;

    if (!cells.has(key)) {
      cells.set(key, {
        grid_lat: gridLat,
        grid_lng: gridLng,
        observation_count: 0,
        speciesSet: new Set(),
        speciesCounts: new Map(),
      });
    }

    const cell = cells.get(key);
    cell.observation_count += 1;

    const speciesKey = obs.taxon_name || obs.common_name || `未鑑定-${obs.id}`;
    cell.speciesSet.add(speciesKey);
    cell.speciesCounts.set(speciesKey, (cell.speciesCounts.get(speciesKey) || 0) + 1);
    if (!cell.speciesCounts.has("__label__" + speciesKey)) {
      cell.speciesCounts.set("__label__" + speciesKey, obs.common_name || obs.taxon_name);
    }
  }

  return Array.from(cells.values()).map((cell) => {
    const topSpecies = Array.from(cell.speciesCounts.entries())
      .filter(([k]) => !k.startsWith("__label__"))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([taxon_name, count]) => ({
        taxon_name,
        common_name: cell.speciesCounts.get("__label__" + taxon_name) || null,
        count,
      }));

    return {
      grid_lat: cell.grid_lat,
      grid_lng: cell.grid_lng,
      observation_count: cell.observation_count,
      species_count: cell.speciesSet.size,
      top_species: topSpecies,
    };
  });
}
