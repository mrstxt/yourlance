import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserRound,
  Users,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  adminBlockProfile,
  adminDisconnectProfile,
  getAdminProfileConnections,
  getAdminUsers,
  updateUserStatus
} from "../lib/api";
import type { AdminProfileConnectionInfo, AdminUserListItem } from "../lib/api";

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [profileConns, setProfileConns] = useState<Map<string, AdminProfileConnectionInfo>>(new Map());
  const [total, setTotal] = useState(0);
  const [totalActive, setTotalActive] = useState(0);
  const [totalInactive, setTotalInactive] = useState(0);
  const [totalTrialExpired, setTotalTrialExpired] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [response, conns] = await Promise.all([
        getAdminUsers({
          page,
          limit: 20,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
        }),
        getAdminProfileConnections(),
      ]);
      setUsers(response.users);
      setTotal(response.total);
      setTotalActive(response.total_active);
      setTotalInactive(response.total_inactive);
      setTotalTrialExpired(response.total_trial_expired);
      // Build lookup map
      const connMap = new Map<string, AdminProfileConnectionInfo>();
      for (const c of conns) {
        connMap.set(c.owner_id, c);
      }
      setProfileConns(connMap);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => { void load(); }, [load]);

  async function handleToggleStatus(userId: string, currentActive: boolean) {
    setToggling(userId);
    setError("");
    try {
      await updateUserStatus(userId, !currentActive);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status o'zgartirilmadi");
    } finally {
      setToggling(null);
    }
  }

  async function handleDisconnectProfile(ownerId: string, userName: string) {
    if (!window.confirm(`${userName} ning Telegram profil ulanishini uzishni tasdiqlaysizmi?`)) return;
    setActionLoading(ownerId);
    setError("");
    try {
      await adminDisconnectProfile(ownerId);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Uzishda xato");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleBlockProfile(ownerId: string, userName: string) {
    if (!window.confirm(`${userName} ni bloklash va Telegram profilini uzishni tasdiqlaysizmi?\n\nFoydalanuvchi hisobi ham bloklanadi!`)) return;
    setActionLoading(ownerId);
    setError("");
    try {
      await adminBlockProfile(ownerId);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Bloklashda xato");
    } finally {
      setActionLoading(null);
    }
  }

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="admin-users">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Foydalanuvchilar</h2>
            <p>CRM ga ro'yxatdan o'tgan foydalanuvchilar</p>
          </div>
          <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={18} className={loading ? "spin" : ""} />
          </button>
        </div>

        {/* Hero stats */}
        <div className="finance-hero" style={{ marginBottom: 14 }}>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
              <Users size={24} />
            </div>
            <div>
              <span>Jami</span>
              <strong>{total}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
              <CheckCircle2 size={24} />
            </div>
            <div>
              <span>Faol</span>
              <strong>{totalActive}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#fce8e6" }}>
              <XCircle size={24} />
            </div>
            <div>
              <span>Bloklangan</span>
              <strong>{totalInactive}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
              <ShieldCheck size={24} />
            </div>
            <div>
              <span>Trial tugagan</span>
              <strong>{totalTrialExpired}</strong>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="botlog-search" style={{ marginBottom: 12, display: "flex", gap: 8, alignItems: "center" }}>
          <div className="botlog-search" style={{ flex: 1 }}>
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Email yoki ism bo'yicha qidirish"
              name="admin_users_search"
            />
          </div>
          <select
            className="kw-group-select"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            style={{ width: "auto", padding: "6px 10px", borderRadius: 8, border: "1px solid #d2d2d7", background: "#fff", fontSize: 13 }}
          >
            <option value="">Barcha</option>
            <option value="active">Faol</option>
            <option value="inactive">Bloklangan</option>
            <option value="trial_expired">Trial tugagan</option>
          </select>
        </div>

        {/* Users table */}
        {loading && users.length === 0 ? (
          <div className="empty-state">
            <LoaderCircle className="spin" size={24} />
            <span>Yuklanmoqda...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="empty-state">
            <Users size={24} style={{ opacity: 0.3 }} />
            <strong>Foydalanuvchi topilmadi</strong>
            <span>{search ? "Qidiruv natijasi bo'yicha" : "Hali hech kim ro'yxatdan o'tmagan"}</span>
          </div>
        ) : (
          <div className="admin-users-table-wrap">
            <table className="admin-users-table">
              <thead>
                <tr>
<th>#</th>
                  <th>Ism</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Trial</th>
                  <th>Holat</th>
                  <th>Telegram</th>
                  <th>Ro'yxatdan o'tgan</th>
                  <th>Boshqarish</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <tr key={u.id} className={!u.is_active ? "row-inactive" : ""}>
                    <td>{(page - 1) * 20 + i + 1}</td>
                    <td>
                      <div className="admin-users-name">
                        <div className="admin-user-avatar-sm">
                          {u.full_name.charAt(0).toUpperCase()}
                        </div>
                        <strong>{u.full_name}</strong>
                      </div>
                    </td>
                    <td><span className="admin-users-username">@{u.username || "—"}</span></td>
                    <td className="admin-users-email">{u.email}</td>
                    <td>
                      <span className={`trial-badge ${u.trial_expired ? "expired" : u.trial_remaining_days <= 3 ? "warning" : "active"}`}>
                        {u.trial_expired ? "Tugagan" : `${u.trial_remaining_days} kun`}
                      </span>
                    </td>
<td>
                      <span className={`status-badge ${u.is_active ? "active" : "inactive"}`}>
                        {u.is_active ? "Faol" : "Blok"}
                      </span>
                    </td>
                    <td>
                      {(() => {
                        const pc = profileConns.get(u.id);
                        if (!pc) {
                          return <span className="admin-tg-status none">—</span>;
                        }
                        return (
                          <div className="admin-tg-cell">
                            <span className={`admin-tg-dot ${pc.session_authorized ? "live" : "off"}`} />
                            <span className="admin-tg-status-text">
                              {pc.session_authorized ? "Ulangan" : pc.api_id_configured ? "Qisman" : "Yo'q"}
                            </span>
                            {pc.session_authorized && (
                              <div className="admin-tg-actions">
                                <button
                                  className="admin-tg-action-btn disconnect"
                                  onClick={() => void handleDisconnectProfile(u.id, u.full_name || u.email)}
                                  disabled={actionLoading === u.id}
                                  title="Profilni uzish"
                                >
                                  {actionLoading === u.id ? <LoaderCircle size={12} className="spin" /> : <Trash2 size={12} />}
                                </button>
                                <button
                                  className="admin-tg-action-btn block"
                                  onClick={() => void handleBlockProfile(u.id, u.full_name || u.email)}
                                  disabled={actionLoading === u.id}
                                  title="Bloklash va uzish"
                                >
                                  {actionLoading === u.id ? <LoaderCircle size={12} className="spin" /> : <XCircle size={12} />}
                                </button>
                              </div>
                            )}
                            {pc.last_error && !pc.session_authorized && (
                              <span className="admin-tg-error-hint" title={pc.last_error}>
                                <AlertCircle size={10} />
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="admin-users-date">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                    </td>
                    <td>
                      <button
                        className={`admin-users-toggle ${u.is_active ? "deactivate" : "activate"}`}
                        onClick={() => void handleToggleStatus(u.id, u.is_active)}
                        disabled={toggling === u.id}
                      >
                        {toggling === u.id ? (
                          <LoaderCircle size={14} className="spin" />
                        ) : u.is_active ? (
                          <><XCircle size={14} /> Bloklash</>
                        ) : (
                          <><CheckCircle2 size={14} /> Faollashtirish</>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="admin-users-pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
            <span>Sahifa {page} / {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
          </div>
        )}
      </div>
    </div>
  );
}
