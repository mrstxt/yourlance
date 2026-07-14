import {
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X
} from "lucide-react";

import { useCallback, useEffect, useState } from "react";

import { getAuditLog } from "../lib/api";
import type { AuditLogEntry } from "../lib/api";

const ACTION_LABELS: Record<string, string> = {
  user_status_changed: "Status o'zgarishi",
};

const RESOURCE_LABELS: Record<string, string> = {
  user: "Foydalanuvchi",
};

export function AuditLogView() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [searchActor, setSearchActor] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAuditLog({
        page,
        limit: 50,
        action: actionFilter || undefined,
        actor: searchActor.trim() || undefined,
      });
      setEntries(data.entries);
      setTotal(data.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, searchActor]);

  useEffect(() => { void load(); }, [load]);

  const uniqueActions = Array.from(new Set(entries.map((e) => e.action)));

  return (
    <section className="audit-log">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Audit log</h2>
            <p>Admin panelidagi barcha harakatlar tarixi</p>
          </div>
          <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={18} className={loading ? "spin" : ""} />
          </button>
        </div>

        {/* Filters */}
        <div className="botlog-search" style={{ marginBottom: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div className="botlog-search" style={{ flex: 1, minWidth: 180 }}>
            <Search size={14} />
            <input
              value={searchActor}
              onChange={(e) => { setSearchActor(e.target.value); setPage(1); }}
              placeholder="Admin email bo'yicha"
              name="audit_actor_search"
            />
            {searchActor && (
              <button className="botlog-search-clear" onClick={() => { setSearchActor(""); setPage(1); }}>
                <X size={12} />
              </button>
            )}
          </div>
          <select
            className="kw-group-select"
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            style={{ width: "auto", padding: "6px 10px", borderRadius: 8, border: "1px solid #d2d2d7", background: "#fff", fontSize: 13 }}
          >
            <option value="">Barcha harakatlar</option>
            {uniqueActions.map((a) => (
              <option key={a} value={a}>{ACTION_LABELS[a] || a}</option>
            ))}
          </select>
        </div>

        {/* Table */}
        {loading && entries.length === 0 ? (
          <div className="empty-state">
            <LoaderCircle className="spin" size={24} />
            <span>Yuklanmoqda...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="empty-state">
            <ShieldCheck size={24} style={{ opacity: 0.3 }} />
            <strong>Audit log yozuvlari yo'q</strong>
            <span>Admin harakatlari bu yerda ko'rinadi</span>
          </div>
        ) : (
          <div className="audit-log-table-wrap">
            <table className="audit-log-table">
              <thead>
                <tr>
                  <th>Vaqt</th>
                  <th>Admin</th>
                  <th>Harakat</th>
                  <th>Resurs</th>
                  <th>Tafsilot</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="audit-log-time">
                      {new Date(e.timestamp).toLocaleString("uz", {
                        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
                      })}
                    </td>
                    <td>
                      <div className="audit-log-actor">
                        <UserRound size={12} />
                        {e.actor}
                      </div>
                    </td>
                    <td>
                      <span className={`audit-log-action action-${e.action}`}>
                        {ACTION_LABELS[e.action] || e.action}
                      </span>
                    </td>
                    <td className="audit-log-resource">
                      {RESOURCE_LABELS[e.resource_type] || e.resource_type}
                      {e.resource_id && <code>{e.resource_id.slice(0, 8)}</code>}
                    </td>
                    <td className="audit-log-details">
                      {e.details || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 50 && (
          <div className="admin-users-pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
            <span>Jami {total} ta yozuv</span>
            <button disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
          </div>
        )}
      </div>
    </section>
  );
}
