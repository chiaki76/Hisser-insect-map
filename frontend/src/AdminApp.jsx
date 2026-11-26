import { useEffect, useState, useCallback } from "react";
import {
  fetchCuratedHotspots,
  createHotspot,
  updateHotspot,
  deleteHotspot,
  triggerSync,
} from "./adminApi.js";

const SESSION_KEY = "insect-map-admin-key";

const EMPTY_FORM = {
  name: "",
  description: "",
  lat: "",
  lng: "",
  best_season: "",
  target_species: "",
  difficulty: "",
  cover_image_url: "",
};

function toPayload(form) {
  return {
    ...form,
    lat: parseFloat(form.lat),
    lng: parseFloat(form.lng),
  };
}

function HotspotForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || form.lat === "" || form.lng === "") {
      setError("名稱、緯度、經度為必填");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(toPayload(form));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      {error && <div className="admin-error">{error}</div>}
      <div className="admin-form-grid">
        <label>
          景點名稱 *
          <input value={form.name} onChange={update("name")} required />
        </label>
        <label>
          緯度 (lat) *
          <input value={form.lat} onChange={update("lat")} placeholder="23.933" required />
        </label>
        <label>
          經度 (lng) *
          <input value={form.lng} onChange={update("lng")} placeholder="121.167" required />
        </label>
        <label>
          最佳季節
          <input value={form.best_season} onChange={update("best_season")} placeholder="4-10月" />
        </label>
        <label>
          目標物種
          <input value={form.target_species} onChange={update("target_species")} placeholder="獨角仙、鍬形蟲" />
        </label>
        <label>
          難易度／備註
          <input value={form.difficulty} onChange={update("difficulty")} placeholder="輕鬆，步道完善" />
        </label>
        <label className="admin-form-full">
          封面圖片網址
          <input value={form.cover_image_url} onChange={update("cover_image_url")} placeholder="https://..." />
        </label>
        <label className="admin-form-full">
          景點介紹
          <textarea value={form.description} onChange={update("description")} rows={3} />
        </label>
      </div>
      <div className="admin-form-actions">
        <button type="submit" className="admin-btn primary" disabled={saving}>
          {saving ? "儲存中..." : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="admin-btn" onClick={onCancel} disabled={saving}>
            取消
          </button>
        )}
      </div>
    </form>
  );
}

function HotspotRow({ hotspot, adminKey, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  const handleUpdate = async (payload) => {
    await updateHotspot(hotspot.id, payload, adminKey);
    setEditing(false);
    onChanged();
  };

  const handleDelete = async () => {
    if (!window.confirm(`確定要刪除「${hotspot.name}」嗎？此動作無法復原。`)) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteHotspot(hotspot.id, adminKey);
      onChanged();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  };

  if (editing) {
    return (
      <div className="admin-row admin-row-editing">
        <HotspotForm
          initial={{ ...EMPTY_FORM, ...hotspot, lat: String(hotspot.lat), lng: String(hotspot.lng) }}
          onSubmit={handleUpdate}
          onCancel={() => setEditing(false)}
          submitLabel="儲存變更"
        />
      </div>
    );
  }

  return (
    <div className="admin-row">
      <div className="admin-row-main">
        <div className="admin-row-title">{hotspot.name}</div>
        <div className="admin-row-meta">
          {hotspot.lat?.toFixed?.(4)}, {hotspot.lng?.toFixed?.(4)}
          {hotspot.best_season ? ` · 季節：${hotspot.best_season}` : ""}
          {hotspot.target_species ? ` · ${hotspot.target_species}` : ""}
        </div>
        {hotspot.description && <div className="admin-row-desc">{hotspot.description}</div>}
        {error && <div className="admin-error">{error}</div>}
      </div>
      <div className="admin-row-actions">
        <button className="admin-btn" onClick={() => setEditing(true)}>
          編輯
        </button>
        <button className="admin-btn danger" onClick={handleDelete} disabled={deleting}>
          {deleting ? "刪除中..." : "刪除"}
        </button>
      </div>
    </div>
  );
}

function AdminKeyGate({ onSubmit }) {
  const [value, setValue] = useState("");
  return (
    <div className="admin-gate">
      <div className="admin-gate-card">
        <div className="brand-eyebrow">ADMIN ACCESS</div>
        <h1 className="brand-title" style={{ fontSize: 24 }}>管理後台登入</h1>
        <p className="brand-sub">
          輸入後端 <code>.env</code> 中設定的 <code>ADMIN_API_KEY</code>。
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) onSubmit(value.trim());
          }}
        >
          <input
            type="password"
            className="admin-key-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="管理金鑰"
            autoFocus
          />
          <button type="submit" className="admin-btn primary" style={{ marginTop: 12, width: "100%" }}>
            登入
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AdminApp() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(SESSION_KEY) || "");
  const [hotspots, setHotspots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCuratedHotspots();
      setHotspots(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminKey) load();
  }, [adminKey, load]);

  const handleLogin = (key) => {
    sessionStorage.setItem(SESSION_KEY, key);
    setAdminKey(key);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setAdminKey("");
  };

  const handleCreate = async (payload) => {
    await createHotspot(payload, adminKey);
    setShowAddForm(false);
    load();
  };

  const handleSync = async () => {
    setSyncStatus("啟動同步中...");
    try {
      await triggerSync(adminKey);
      setSyncStatus("已在後端啟動同步，這可能需要幾分鐘，完成後重新整理熱區排行即可看到最新資料。");
    } catch (err) {
      setSyncStatus(`同步失敗：${err.message}`);
    }
  };

  if (!adminKey) {
    return <AdminKeyGate onSubmit={handleLogin} />;
  }

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <div className="brand-eyebrow">TAIWAN · INSECTA · FIELD MAP</div>
          <h1 className="brand-title" style={{ fontSize: 26, margin: "4px 0" }}>管理後台</h1>
        </div>
        <div className="admin-header-actions">
          <button className="admin-btn" onClick={handleSync}>
            手動同步 iNaturalist
          </button>
          <button className="admin-btn" onClick={handleLogout}>
            登出
          </button>
        </div>
      </header>

      {syncStatus && <div className="admin-banner">{syncStatus}</div>}
      {error && <div className="admin-error" style={{ margin: "12px 0" }}>{error}</div>}

      <section className="admin-section">
        <div className="admin-section-header">
          <h2>精選賞蟲景點（{hotspots.length}）</h2>
          <button className="admin-btn primary" onClick={() => setShowAddForm((v) => !v)}>
            {showAddForm ? "關閉表單" : "＋ 新增景點"}
          </button>
        </div>

        {showAddForm && (
          <div className="admin-row admin-row-editing">
            <HotspotForm
              initial={EMPTY_FORM}
              onSubmit={handleCreate}
              onCancel={() => setShowAddForm(false)}
              submitLabel="新增景點"
            />
          </div>
        )}

        {loading && <div className="empty-note">載入中...</div>}
        {!loading && hotspots.length === 0 && (
          <div className="empty-note">目前沒有任何精選景點，點上方「新增景點」開始建立。</div>
        )}

        <div className="admin-row-list">
          {hotspots.map((h) => (
            <HotspotRow key={h.id} hotspot={h} adminKey={adminKey} onChanged={load} />
          ))}
        </div>
      </section>
    </div>
  );
}
