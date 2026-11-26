import { useState, useEffect, useRef, useCallback } from "react";
import { searchSpecies } from "../api.js";

const DEBOUNCE_MS = 350;

// 1. 這裡可以自由修改或新增「一鍵搜尋建議標籤」
const SUGGESTED_SPECIES = [
  { label: "🦋 紫斑蝶", query: "紫斑蝶" },
  { label: "🦋 鳳蝶", query: "鳳蝶" },
  { label: "🪲 獨角仙", query: "獨角仙" },
  { label: "🪲 鍬形蟲", query: "鍬形蟲" },
  { label: "✨ 螢", query: "螢" },
  { label: "🧚 蜻蜓", query: "蜻蜓" },
];

export default function SpeciesSearch({ onSelect, onClear, activeQuery }) {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length === 0) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchSpecies(text.trim());
        setSuggestions(results);
      } catch (err) {
        console.error("搜尋物種失敗", err);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(debounceRef.current);
  }, [text]);

  const handleSelect = useCallback(
    (item) => {
      const label = item.common_name || item.taxon_name;
      setText(label);
      setOpen(false);
      onSelect(label);
    },
    [onSelect]
  );

  // 2. 點擊建議標籤時，直接把關鍵字填入搜尋框並觸發地圖搜尋
  const handleQuickPick = useCallback(
    (query) => {
      setText(query);
      setOpen(false);
      onSelect(query);
    },
    [onSelect]
  );

  const handleClear = () => {
    setText("");
    setSuggestions([]);
    onClear();
  };

  return (
    <div className="species-search">
      <div className="species-search-box">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flex: "none" }}>
          <circle cx="11" cy="11" r="7" stroke="#6b7686" strokeWidth="2" />
          <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="#6b7686" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="搜尋昆蟲熱區，例如：黃胸黑翅螢"
        />
        {(text || activeQuery) && (
          <button className="species-search-clear" onClick={handleClear} aria-label="清除搜尋">
            ✕
          </button>
        )}
      </div>

      {/* 3. 一鍵搜尋建議標籤列（當使用者還沒打字、也沒有正在搜尋結果時顯示） */}
      {!activeQuery && text.trim().length === 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 6,
            marginTop: 8,
          }}
        >
          {SUGGESTED_SPECIES.map((item) => (
            <button
              key={item.query}
              type="button"
              onClick={() => handleQuickPick(item.query)}
              style={{
                padding: "4px 11px",
                borderRadius: 999,
                border: "1.5px solid #fcd34d",
                background: "rgba(255, 251, 235, 0.95)",
                color: "#78350f",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(92, 75, 59, 0.08)",
                transition: "transform 0.15s ease, background 0.15s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "#fef3c7";
                e.currentTarget.style.transform = "translateY(-1px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(255, 251, 235, 0.95)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {open && text.trim().length > 0 && (
        <div className="species-search-dropdown">
          {loading && <div className="species-search-empty">搜尋中...</div>}
          {!loading && suggestions.length === 0 && (
            <div className="species-search-empty">
              查無符合的物種（僅能搜尋資料庫已同步過的觀察紀錄）
            </div>
          )}
          {!loading &&
            suggestions.map((s) => (
              <button
                key={`${s.taxon_name}-${s.common_name}`}
                className="species-search-item"
                onMouseDown={() => handleSelect(s)}
              >
                <span className="species-search-item-name">{s.common_name || s.taxon_name}</span>
                {s.common_name && s.taxon_name && (
                  <span className="species-search-item-latin">{s.taxon_name}</span>
                )}
                <span className="species-search-item-count">{s.observation_count} 筆</span>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}