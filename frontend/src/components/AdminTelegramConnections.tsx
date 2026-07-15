import {
  Activity,
  AlertCircle,
  ArrowUpDown,
  Ban,
  Bot,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  Smartphone,
  Trash2,
  TrendingUp,
  UserX,
  XCircle
} from "lucide-react";
import { useEffect, useState } from "react";

import type { AdminProfileConnectionInfo, AdminProfileConnectionsStats } from "../lib/api";
import {
  adminBlockProfile,
  adminDisconnectProfile,
  getAdminProfileConnections,
  getAdminProfileConnectionsStats
} from "../lib/api";

type TabKey = "overview" | "connections" | "errors";

export function AdminTelegramConnections() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [stats, setStats] = useState<AdminProfileConnectionsStats | null>(null);
  const [connections, setConnections] = useState<AdminProfileConnectionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ ownerId: string; email: string; action: "disconnect" | "block" } | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [s, c] = await Promise.all([
        getAdminProfileConnectionsStats(),
        getAdminProfileConnections(),
      ]);
      setStats(s);
      setConnections(c);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function handleDisconnect(ownerId: string) {
    setActionLoading(ownerId);
    try {
      await adminDisconnectProfile(ownerId);
      setConfirmAction(null);
      void load();
    } catch {
      setError("Uzishda xato");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleBlock(ownerId: string) {
    setActionLoading(ownerId);
    try {
      await adminBlockProfile(ownerId);
      setConfirmAction(null);
      void load();
    } catch {
      setError("Bloklashda xato");
    } finally {
      setActionLoading(null);
    }
  }

  const errorConnections = connections.filter((c) => c.last_error);

  function formatDate(d: string | null | undefined): string {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleDateString("uz", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      });
    } catch {
      return String(d);
    }
  }

  function formatRelativeTime(d: string | null | undefined): string {
    if (!d) return "—";
    try {
      const now = Date.now();
      const then = new Date(d).getTime();
      const diffSec = Math.floor((now - then) / 1000);
      if (diffSec < 60) return "Hozirgina";
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min. oldin`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} soat oldin`;
      if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} kun oldin`;
      return new Date(d).toLocaleDateString("uz", { day: "numeric", month: "short" });
    } catch {
      return "—";
    }
  }

  // ── Trend chart mini ──
  function MiniTrendChart({ data, color }: { data: { date: string; count: number; label: string }[]; color: string }) {
    const maxVal = Math.max(...data.map((d) => d.count), 1);
    return (
      <div className="admin-tg-trend-chart">
        {data.map((d) => {
          const pct = (d.count / maxVal) * 100;
          return (
            <div key={d.date} className="admin-tg-trend-col">
              <div className="admin-tg-trend-bar-wrap">
                <div
                  className="admin-tg-trend-bar"
                  style={{ height: `${pct}%`, background: color }}
                />
              </div>
              <span className="admin-tg-trend-label">{d.label}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (loading && !stats) {
    return (
      <div className="content-shell">
        <div className="loading-screen" style={{ minHeight: 300 }}>
          <LoaderCircle className="spin" size={24} />
          <span>Yuklanmoqda...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-tg-monitoring">
      {/* Header */}
      <div className="admin-tg-header">
        <div>
          <h2>Telegram profil ulanishlari</h2>
          <p>Barcha foydalanuvchilarning Telegram profil ulanishlari, xatoliklar va session fayllar statistikasi</p>
        </div>
        <button className="icon-button" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={18} className={loading ? "spin" : ""} />
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {/* Tab bar */}
      <div className="admin-tg-tabs">
        <button
          className={`admin-tg-tab ${tab === "overview" ? "active" : ""}`}
          onClick={() => setTab("overview")}
        >
          <Activity size={15} />
          Umumiy ({stats?.total_connections ?? 0})
        </button>
        <button
          className={`admin-tg-tab ${tab === "connections" ? "active" : ""}`}
          onClick={() => setTab("connections")}
        >
          <Smartphone size={15} />
          Ulanishlar ({connections.length})
        </button>
        <button
          className={`admin-tg-tab ${tab === "errors" ? "active" : ""}`}
          onClick={() => setTab("errors")}
        >
          <AlertCircle size={15} />
          Xatoliklar ({errorConnections.length})
        </button>
      </div>

      {/* ──── TAB 1: OVERVIEW ──── */}
      {tab === "overview" && stats && (
        <div className="admin-tg-overview">
          {/* Hero cards */}
          <div className="finance-hero">
            <div className="finance-hero-card">
              <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
                <Smartphone size={24} />
              </div>
              <div>
                <span>Jami ulanishlar</span>
                <strong>{stats.total_connections}</strong>
              </div>
            </div>
            <div className="finance-hero-card">
              <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
                <CheckCircle2 size={24} />
              </div>
              <div>
                <span>Faol sessiyalar</span>
                <strong style={{ color: "#248a3d" }}>{stats.active_sessions}</strong>
              </div>
            </div>
            <div className="finance-hero-card">
              <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
                <AlertCircle size={24} />
              </div>
              <div>
                <span>Xatoliklar</span>
                <strong style={{ color: "#b06000" }}>{stats.total_errors}</strong>
              </div>
            </div>
            <div className="finance-hero-card">
              <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
                <TrendingUp size={24} />
              </div>
              <div>
                <span>Bu hafta</span>
                <strong>{stats.connections_this_week}</strong>
              </div>
            </div>
          </div>

          {/* Stats grid */}
          <div className="admin-tg-overview-grid">
            <div className="panel">
              <div className="panel-header compact">
                <h2>Ulanish holati</h2>
                <Smartphone size={16} />
              </div>
              <div className="admin-tg-stat-list">
                <div className="admin-tg-stat-row">
                  <span>Jami ulanishlar</span>
                  <strong>{stats.total_connections}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Faol sessiyalar</span>
                  <strong style={{ color: "#248a3d" }}>{stats.active_sessions}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Faol emas</span>
                  <strong style={{ color: "#6e6e73" }}>{stats.inactive_sessions}</strong>
                </div>
                <div className="admin-tg-stat-row sep">
                  <span>API ID sozlangan</span>
                  <strong>{stats.connections_with_api_id}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Telefon raqam kiritilgan</span>
                  <strong>{stats.connections_with_phone}</strong>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header compact">
                <h2>Xatoliklar statistikasi</h2>
                <AlertCircle size={16} />
              </div>
              <div className="admin-tg-stat-list">
                <div className="admin-tg-stat-row">
                  <span>Jami xatoliklar</span>
                  <strong>{stats.total_errors}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Bugun</span>
                  <strong>{stats.errors_today}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Bu hafta</span>
                  <strong>{stats.errors_this_week}</strong>
                </div>
                <div className="admin-tg-stat-row">
                  <span>Bu oy</span>
                  <strong>{stats.errors_this_month}</strong>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header compact">
                <h2>Trend (7 kun)</h2>
                <TrendingUp size={16} />
              </div>
              <div style={{ padding: "8px 12px 4px" }}>
                <div className="admin-tg-trend-section">
                  <span className="admin-tg-trend-section-title">Ulanishlar</span>
                  <MiniTrendChart data={stats.connections_trend} color="#0071e3" />
                </div>
                <div className="admin-tg-trend-section">
                  <span className="admin-tg-trend-section-title">Xatoliklar</span>
                  <MiniTrendChart data={stats.error_trend} color="#d70015" />
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header compact">
                <h2>Eng ko'p xatoliklar</h2>
                <XCircle size={16} />
              </div>
              <div className="admin-tg-error-top-list">
                {stats.top_errors.length > 0 ? (
                  stats.top_errors.slice(0, 5).map((e, i) => (
                    <div key={i} className="admin-tg-error-top-row">
                      <span className="admin-tg-error-top-count">{e.count}×</span>
                      <span className="admin-tg-error-top-text">{e.error.slice(0, 60)}</span>
                    </div>
                  ))
                ) : (
                  <div className="empty-state" style={{ padding: "12px 0" }}>
                    <CheckCircle2 size={20} style={{ opacity: 0.4, color: "#248a3d" }} />
                    <span>Xatoliklar yo'q</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Oxirgi faollik */}
          <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-header compact">
              <h2>Oxirgi faol ulanishlar</h2>
              <Activity size={16} />
            </div>
            <div className="admin-tg-recent-list">
              {stats.connection_detail.map((c) => (
                <div key={c.owner_id} className="admin-tg-recent-row">
                  <div className="admin-tg-recent-info">
                    <div className="admin-tg-recent-head">
                      <span className="admin-tg-recent-name">{c.user_full_name || c.user_email || c.owner_id.slice(0, 8)}</span>
                      {c.session_authorized ? (
                        <span className="admin-tg-status-badge ok">Faol</span>
                      ) : (
                        <span className="admin-tg-status-badge no">Faol emas</span>
                      )}
                    </div>
                    <div className="admin-tg-recent-meta">
                      <span>{c.user_email || "—"}</span>
                      <span className="dot">·</span>
                      <span>{c.phone ? `+***${c.phone}` : "Telefon yo'q"}</span>
                      {c.last_error && (
                        <>
                          <span className="dot">·</span>
                          <span style={{ color: "#d70015", fontSize: 11 }}>Xatolik</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="admin-tg-recent-time">
                    {formatRelativeTime(c.last_activity)}
                  </div>
                </div>
              ))}
              {stats.connection_detail.length === 0 && (
                <div className="empty-state">
                  <span>Hali ulanishlar yo'q</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ──── TAB 2: CONNECTIONS ──── */}
      {tab === "connections" && (
        <div className="admin-tg-connections">
          <div className="admin-tg-connection-table-wrap">
            <table className="admin-tg-table">
              <thead>
                <tr>
                  <th>Foydalanuvchi</th>
                  <th>Email</th>
                  <th>API ID</th>
                  <th>Telefon</th>
                  <th>TG ID</th>
                  <th>Holat</th>
                  <th>Faollik</th>
                  <th>Amallar</th>
                </tr>
              </thead>
              <tbody>
                {connections.map((c) => (
                  <tr key={c.owner_id}>
                    <td>
                      <strong>{c.user_full_name || c.owner_id.slice(0, 8)}</strong>
                    </td>
                    <td style={{ fontSize: 12, color: "#6e6e73" }}>{c.user_email || "—"}</td>
                    <td>
                      <span className={`admin-tg-badge ${c.api_id_configured ? "ok" : "no"}`}>
                        {c.api_id_configured ? "✅" : "❌"}
                      </span>
                    </td>
                    <td>{c.phone ? `***${c.phone}` : "—"}</td>
                    <td style={{ fontSize: 12 }}>{c.tg_user_id || "—"}</td>
                    <td>
                      {c.session_authorized ? (
                        <span className="admin-tg-status-badge ok">Faol</span>
                      ) : c.api_id_configured ? (
                        <span className="admin-tg-status-badge warn">Qisman</span>
                      ) : (
                        <span className="admin-tg-status-badge no">Yo'q</span>
                      )}
                    </td>
                    <td style={{ fontSize: 12, color: "#6e6e73" }}>
                      {formatRelativeTime(c.last_activity)}
                    </td>
                    <td>
                      <div className="admin-tg-actions">
                        {c.api_id_configured && (
                          <>
                            <button
                              className="admin-tg-action-btn disconnect"
                              title="Uzish"
                              onClick={() => setConfirmAction({ ownerId: c.owner_id, email: c.user_email || c.owner_id, action: "disconnect" })}
                            >
                              <Trash2 size={14} />
                            </button>
                            <button
                              className="admin-tg-action-btn block"
                              title="Bloklash"
                              onClick={() => setConfirmAction({ ownerId: c.owner_id, email: c.user_email || c.owner_id, action: "block" })}
                            >
                              <Ban size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {connections.length === 0 && (
              <div className="empty-state" style={{ padding: 24 }}>
                <Smartphone size={24} style={{ opacity: 0.3 }} />
                <span>Hali hech qanday ulanish yo'q</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ──── TAB 3: ERRORS ──── */}
      {tab === "errors" && (
        <div className="admin-tg-errors">
          {errorConnections.length > 0 ? (
            <div className="admin-tg-error-list">
              {errorConnections.map((c) => (
                <div key={c.owner_id} className="admin-tg-error-card">
                  <div className="admin-tg-error-card-header">
                    <div className="admin-tg-error-card-user">
                      <strong>{c.user_full_name || c.user_email || c.owner_id.slice(0, 8)}</strong>
                      <span>{c.user_email || "—"}</span>
                    </div>
                    <div className="admin-tg-error-card-meta">
                      <span>{formatDate(c.last_error_at)}</span>
                      <span className="dot">·</span>
                      <span>{formatRelativeTime(c.last_error_at)}</span>
                    </div>
                  </div>
                  <div className="admin-tg-error-card-body">
                    <AlertCircle size={14} style={{ color: "#d70015", flex: "0 0 auto" }} />
                    <span>{c.last_error}</span>
                  </div>
                  <div className="admin-tg-error-card-actions">
                    <span className="admin-tg-error-card-status">
                      {c.session_authorized ? "Sessiya faol" : "Sessiya yo'q"}
                      <span className={`admin-tg-dot-sm ${c.session_authorized ? "live" : "off"}`} />
                    </span>
                    <div className="admin-tg-actions">
                      <button
                        className="admin-tg-action-btn disconnect"
                        title="Uzish"
                        onClick={() => setConfirmAction({ ownerId: c.owner_id, email: c.user_email || c.owner_id, action: "disconnect" })}
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        className="admin-tg-action-btn block"
                        title="Bloklash"
                        onClick={() => setConfirmAction({ ownerId: c.owner_id, email: c.user_email || c.owner_id, action: "block" })}
                      >
                        <Ban size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="panel">
              <div className="empty-state" style={{ padding: 32 }}>
                <CheckCircle2 size={32} style={{ color: "#248a3d", opacity: 0.6 }} />
                <strong style={{ marginTop: 8 }}>Xatoliklar yo'q!</strong>
                <span>Barcha ulanishlar muammosiz ishlayapti</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──── Confirm Dialog ──── */}
      {confirmAction && (
        <div className="modal-overlay" onClick={() => setConfirmAction(null)}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{confirmAction.action === "disconnect" ? "Profilni uzish" : "Profilni bloklash"}</h2>
            </div>
            <div className="modal-body">
              <p>
                {confirmAction.action === "disconnect"
                  ? `${confirmAction.email} foydalanuvchisining Telegram profilini uzmoqchimisiz?`
                  : `${confirmAction.email} foydalanuvchisining Telegram profilini bloklamoqchimisiz? (User ham bloklanadi)`}
              </p>
            </div>
            <div className="modal-footer">
              <button className="modal-cancel" onClick={() => setConfirmAction(null)}>Bekor qilish</button>
              <button
                className={`modal-confirm ${confirmAction.action === "block" ? "danger" : ""}`}
                disabled={actionLoading === confirmAction.ownerId}
                onClick={() => {
                  if (confirmAction.action === "disconnect") void handleDisconnect(confirmAction.ownerId);
                  else void handleBlock(confirmAction.ownerId);
                }}
              >
                {actionLoading === confirmAction.ownerId ? (
                  <><LoaderCircle className="spin" size={16} /> Bajarilyapti...</>
                ) : confirmAction.action === "disconnect" ? "Uzish" : "Bloklash"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
