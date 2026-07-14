import {
  Activity,
  Brain,
  Cpu,
  ExternalLink,
  LoaderCircle,
  LogIn,
  LogOut,
  MessageSquare,
  MessageSquareText,
  RefreshCw,
  Search,
  Users,
  Zap
} from "lucide-react";
import { useEffect, useState } from "react";

import {
  findSimilar,
  getBotConversations,
  getBotMemory,
  getDailyStatsHistory,
  getMemoryCategories,
  getPlatformStats,
  getPlatformUsers,
  isAuthenticated,
  login,
  logout,
  triggerComputeStats,
  triggerConsolidate,
} from "./api";
import type {
  BotConversation,
  BotMemoryEntry,
  DailyStatsRecord,
  MemoryCategories,
  PlatformStats,
  PlatformUser,
  SimilarResult,
} from "./types";

/* ════════════════════════════════════════════════════
   APP
   ════════════════════════════════════════════════════ */

export function App() {
  const [authed, setAuthed] = useState(isAuthenticated);
  const [view, setView] = useState<"dashboard" | "memory" | "conversations" | "users" | "similar">("dashboard");
  const [stats, setStats] = useState<PlatformStats | null>(null);

  function refreshStats() {
    getPlatformStats().then(setStats).catch(() => {});
  }

  useEffect(() => {
    if (authed) refreshStats();
  }, [authed]);

  if (!authed) return <LoginScreen onLogin={() => setAuthed(true)} />;

  return (
    <div className="pa-shell">
      {/* Sidebar */}
      <aside className="pa-sidebar">
        <div className="pa-brand">
          <Brain size={22} />
          <div>
            <strong>Platforma Admin</strong>
            <span>Yourlance tizimi</span>
          </div>
        </div>

        <nav className="pa-nav">
          <button className={view === "dashboard" ? "active" : ""} onClick={() => setView("dashboard")}>
            <Activity size={17} />
            Dashboard
          </button>
          <button className={view === "memory" ? "active" : ""} onClick={() => setView("memory")}>
            <Brain size={17} />
            Bot miyasi
          </button>
          <button className={view === "conversations" ? "active" : ""} onClick={() => setView("conversations")}>
            <MessageSquare size={17} />
            Suhbatlar
          </button>
          <button className={view === "users" ? "active" : ""} onClick={() => setView("users")}>
            <Users size={17} />
            Foydalanuvchilar
          </button>
          <button className={view === "similar" ? "active" : ""} onClick={() => setView("similar")}>
            <Search size={17} />
            O'xshash qidirish
          </button>
        </nav>

        <div className="pa-sidebar-footer">
          <a href="https://yourlance.uz" target="_blank" rel="noreferrer" className="pa-sidebar-link">
            <ExternalLink size={14} />
            Yourlance.uz
          </a>
          <button className="pa-logout-btn" onClick={() => { logout(); setAuthed(false); }}>
            <LogOut size={14} />
            Chiqish
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="pa-main">
        <header className="pa-topbar">
          <div>
            <span className="pa-eyebrow">Platforma admin</span>
            <h1>
              {view === "dashboard" && "Dashboard"}
              {view === "memory" && "Bot miyasi"}
              {view === "conversations" && "Suhbatlar"}
              {view === "users" && "Foydalanuvchilar"}
              {view === "similar" && "O'xshash qidirish"}
            </h1>
          </div>
          <div className="pa-topbar-actions">
            <button className="pa-refresh-btn" onClick={refreshStats} title="Yangilash">
              <RefreshCw size={16} />
            </button>
          </div>
        </header>

        <div className="pa-content">
          {view === "dashboard" && stats && <DashboardView stats={stats} onRefresh={refreshStats} />}
          {view === "memory" && <MemoryView />}
          {view === "conversations" && <ConversationsView />}
          {view === "users" && <UsersView />}
          {view === "similar" && <SimilarSearchView />}
        </div>
      </main>
    </div>
  );
}

/* ════════════════════════════════════════════════════
   LOGIN
   ════════════════════════════════════════════════════ */

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      onLogin();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kirish xatosi");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="pa-login-shell">
      <section className="pa-login-card">
        <div className="pa-login-logo">
          <Brain size={32} />
        </div>
        <h1>Platforma Admin</h1>
        <p>Yourlance tizimini boshqarish paneli</p>
        {error && <div className="pa-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <label>
            Username
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label>
            Parol
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? <LoaderCircle className="spin" size={18} /> : <LogIn size={18} />}
            {loading ? "Tekshirilmoqda..." : "Kirish"}
          </button>
        </form>
      </section>
    </main>
  );
}

/* ════════════════════════════════════════════════════
   DASHBOARD
   ════════════════════════════════════════════════════ */

function DashboardView({ stats, onRefresh }: { stats: PlatformStats; onRefresh: () => void }) {
  const [dailyStats, setDailyStats] = useState<DailyStatsRecord[]>([]);
  const [categories, setCategories] = useState<MemoryCategories | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getDailyStatsHistory(14),
      getMemoryCategories(),
    ]).then(([daily, cats]) => {
      setDailyStats(daily.stats);
      setCategories(cats);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const heroCards = [
    { label: "Jami foydalanuvchilar", value: stats.total_users, icon: Users, color: "#0071e3", bg: "#e8f0fe" },
    { label: "Bugun faol", value: stats.active_today, icon: Zap, color: "#34c759", bg: "#e8f8ee" },
    { label: "Jami xabarlar", value: stats.total_messages, icon: MessageSquareText, color: "#af52de", bg: "#f3e8ff" },
    { label: "Bot ulangan", value: stats.bot_connected, icon: Cpu, color: "#ff9500", bg: "#fef3c7" },
  ];

  return (
    <div className="pa-dashboard">
      <div className="pa-hero">
        {heroCards.map((card) => (
          <div className="pa-hero-card" key={card.label}>
            <div className="pa-hero-icon" style={{ background: card.bg, color: card.color }}>
              <card.icon size={22} />
            </div>
            <div>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
            </div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="pa-loading"><LoaderCircle className="spin" size={20} /> Yuklanmoqda...</div>
      ) : (
        <>
          {/* Weekly chart */}
          {dailyStats.length > 0 && (
            <div className="pa-panel">
              <div className="pa-panel-header">
                <div>
                  <h3>14 kunlik statistika</h3>
                  <p>Faol foydalanuvchilar va yangi xabarlar</p>
                </div>
              </div>
              <div className="pa-chart">
                {dailyStats.map((d) => {
                  const maxVal = Math.max(...dailyStats.map((s) => Math.max(s.active_users, s.new_messages)), 1);
                  const activeH = (d.active_users / maxVal) * 100;
                  const msgH = (d.new_messages / maxVal) * 100;
                  const label = new Date(d.date).toLocaleDateString("uz", { weekday: "short", day: "numeric" });
                  return (
                    <div className="pa-chart-col" key={d.date} title={`${label}: ${d.active_users} faol, ${d.new_messages} xabar`}>
                      <div className="pa-chart-bars">
                        <div className="pa-chart-bar" style={{ height: `${msgH}%`, backgroundColor: "#af52de", opacity: 0.6 }} />
                        <div className="pa-chart-bar" style={{ height: `${activeH}%`, backgroundColor: "#0071e3" }} />
                      </div>
                      <span className="pa-chart-label">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Categories */}
          {categories && categories.categories.length > 0 && (
            <div className="pa-panel">
              <div className="pa-panel-header">
                <div>
                  <h3>Kategoriyalar</h3>
                  <p>Bot miyasidagi xabarlar kategoriya bo'yicha</p>
                </div>
              </div>
              <div className="pa-category-list">
                {categories.categories.map((c) => (
                  <div className="pa-category-row" key={c.category}>
                    <span className="pa-category-name">{c.category}</span>
                    <div className="pa-category-bar-track">
                      <div className="pa-category-bar-fill" style={{ width: `${c.percentage}%` }} />
                    </div>
                    <span className="pa-category-count">{c.count}</span>
                    <span className="pa-category-pct">{c.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="pa-panel">
            <div className="pa-panel-header">
              <div>
                <h3>Tizim boshqaruvi</h3>
                <p>Conversation konsolidatsiyasi va statistika hisoblash</p>
              </div>
            </div>
            <div className="pa-actions">
              <button className="pa-action-btn" onClick={() => triggerConsolidate().then(() => onRefresh())}>
                <RefreshCw size={15} />
                Conversation larni konsolidatsiya qilish
              </button>
              <button className="pa-action-btn" onClick={() => triggerComputeStats().then(() => onRefresh())}>
                <Zap size={15} />
                Kunlik statistikani hisoblash
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════
   MEMORY VIEWER
   ════════════════════════════════════════════════════ */

function MemoryView() {
  const [entries, setEntries] = useState<BotMemoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const limit = 25;

  useEffect(() => {
    fetchData();
  }, [page, categoryFilter, sentimentFilter]);

  async function fetchData() {
    setLoading(true);
    try {
      const data = await getBotMemory({
        page,
        limit,
        search: search || undefined,
        category: categoryFilter || undefined,
        sentiment: sentimentFilter || undefined,
      });
      setEntries(data.entries);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  }

  function handleSearch() {
    setPage(1);
    fetchData();
  }

  return (
    <div className="pa-panel">
      <div className="pa-panel-header">
        <div>
          <h3>Bot xotirasi</h3>
          <p>{total} ta xabar</p>
        </div>
        <button className="pa-refresh-btn" onClick={fetchData} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} />
        </button>
      </div>

      {/* Filters */}
      <div className="pa-filters">
        <div className="pa-search-input">
          <Search size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Xabar yoki foydalanuvchi bo'yicha qidirish..."
          />
        </div>
        <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
          <option value="">Barcha kategoriyalar</option>
          <option value="dizayn">Dizayn</option>
          <option value="dasturlash">Dasturlash</option>
          <option value="marketing">Marketing</option>
          <option value="video">Video</option>
          <option value="general">General</option>
        </select>
        <select value={sentimentFilter} onChange={(e) => { setSentimentFilter(e.target.value); setPage(1); }}>
          <option value="">Barcha sentimentlar</option>
          <option value="positive">Positive</option>
          <option value="negative">Negative</option>
          <option value="neutral">Neutral</option>
        </select>
      </div>

      {/* Entries */}
      {loading ? (
        <div className="pa-loading"><LoaderCircle className="spin" size={18} /> Xabarlar yuklanmoqda...</div>
      ) : entries.length === 0 ? (
        <div className="pa-empty">
          <Brain size={40} />
          <strong>Xabarlar yo'q</strong>
          <span>Bot hali hech qanday xabarni eslab qolmagan.</span>
        </div>
      ) : (
        <>
          <div className="pa-memory-list">
            {entries.map((e) => (
              <div className={`pa-memory-card ${e.is_outgoing ? "outgoing" : ""}`} key={e.id}>
                <div className="pa-memory-header">
                  <strong>{e.is_outgoing ? "🤖 Bot" : e.user_name}</strong>
                  <div className="pa-memory-tags">
                    {e.category && <mark>{e.category}</mark>}
                    {e.sentiment && <mark className={`sentiment-${e.sentiment}`}>{e.sentiment}</mark>}
                    {e.intent && <mark>{e.intent}</mark>}
                  </div>
                  <small>{new Date(e.message_date).toLocaleString("uz")}</small>
                </div>
                <p className="pa-memory-text">{e.message_text}</p>
                {e.bot_reply_text && (
                  <div className="pa-memory-reply">
                    <strong>🤖 Javob:</strong>
                    <p>{e.bot_reply_text}</p>
                  </div>
                )}
                {e.extracted_keywords && (
                  <div className="pa-memory-kw">
                    {e.extracted_keywords.split(",").map((kw) => (
                      <span key={kw} className="pa-kw-chip">{kw}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Pagination */}
          <div className="pa-pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
            <span>{page} / {Math.ceil(total / limit)}</span>
            <button disabled={page >= Math.ceil(total / limit)} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════
   CONVERSATIONS VIEW
   ════════════════════════════════════════════════════ */

function ConversationsView() {
  const [convs, setConvs] = useState<BotConversation[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [completed, setCompleted] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, [page, completed]);

  async function fetchData() {
    setLoading(true);
    try {
      const c = completed ? completed === "true" : undefined;
      const data = await getBotConversations(page, 20, c);
      setConvs(data.conversations);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  }

  return (
    <div className="pa-panel">
      <div className="pa-panel-header">
        <div>
          <h3>Suhbatlar</h3>
          <p>{total} ta suhbat</p>
        </div>
        <button className="pa-refresh-btn" onClick={fetchData} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} />
        </button>
      </div>

      <select value={completed} onChange={(e) => { setCompleted(e.target.value); setPage(1); }}>
        <option value="">Barcha suhbatlar</option>
        <option value="false">Faol suhbatlar</option>
        <option value="true">Tugallangan suhbatlar</option>
      </select>

      {loading ? (
        <div className="pa-loading"><LoaderCircle className="spin" size={18} /> Yuklanmoqda...</div>
      ) : convs.length === 0 ? (
        <div className="pa-empty">
          <MessageSquare size={40} />
          <strong>Suhbatlar yo'q</strong>
          <span>Hozircha hech qanday suhbat boshlanmagan.</span>
        </div>
      ) : (
        <>
          <div className="pa-conv-list">
            {convs.map((c) => (
              <div className="pa-conv-card" key={c.id}>
                <div className="pa-conv-header">
                  <strong>{c.user_name}</strong>
                  {c.is_completed ? <mark className="badge-done">tugallangan</mark> : <mark className="badge-active">faol</mark>}
                </div>
                <div className="pa-conv-meta">
                  <span>📝 {c.message_count} xabar</span>
                  <span>📅 {new Date(c.last_message_at).toLocaleDateString("uz")}</span>
                  {c.topics && <span>🏷️ {c.topics}</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="pa-pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
            <span>{page} / {Math.ceil(total / 20)}</span>
            <button disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
          </div>
        </>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════
   USERS VIEW
   ════════════════════════════════════════════════════ */

function UsersView() {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, [page]);

  async function fetchData() {
    setLoading(true);
    try {
      const data = await getPlatformUsers(page, 20);
      setUsers(data.users);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  }

  return (
    <div className="pa-panel">
      <div className="pa-panel-header">
        <div>
          <h3>Platforma foydalanuvchilari</h3>
          <p>{total} ta foydalanuvchi</p>
        </div>
        <button className="pa-refresh-btn" onClick={fetchData} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} />
        </button>
      </div>

      {loading ? (
        <div className="pa-loading"><LoaderCircle className="spin" size={18} /> Yuklanmoqda...</div>
      ) : users.length === 0 ? (
        <div className="pa-empty">
          <Users size={40} />
          <strong>Foydalanuvchilar yo'q</strong>
          <span>Hali hech kim bot orqali murojaat qilmagan.</span>
        </div>
      ) : (
        <table className="pa-table">
          <thead>
            <tr>
              <th>Foydalanuvchi</th>
              <th>Username</th>
              <th>Bot ulangan</th>
              <th>Faol</th>
              <th>Oxirgi faollik</th>
              <th>Ro'yxatdan o'tgan</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.full_name}</strong></td>
                <td>{u.username ? `@${u.username}` : "—"}</td>
                <td>{u.bot_connected ? "✅" : "❌"}</td>
                <td>{u.is_active ? "✅" : "❌"}</td>
                <td>{u.last_active_at ? new Date(u.last_active_at).toLocaleString("uz") : "—"}</td>
                <td>{u.registered_at ? new Date(u.registered_at).toLocaleDateString("uz") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="pa-pagination">
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Oldingi</button>
        <span>{page} / {Math.ceil(total / 20)}</span>
        <button disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((p) => p + 1)}>Keyingi</button>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════
   SIMILAR SEARCH
   ════════════════════════════════════════════════════ */

function SimilarSearchView() {
  const [text, setText] = useState("");
  const [results, setResults] = useState<SimilarResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function handleSearch() {
    if (!text.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const data = await findSimilar(text, 10);
      setResults(data.results);
    } catch {}
    setLoading(false);
  }

  return (
    <div className="pa-panel">
      <div className="pa-panel-header">
        <div>
          <h3>O'xshash suhbatlarni qidirish</h3>
          <p>Bot miyasida berilgan xabarga o'xshash suhbatlarni topish</p>
        </div>
      </div>

      <div className="pa-similar-form">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Mijoz xabarini yozing, masalan: 'Menga sayt kerak edi...'"
          rows={3}
        />
        <button onClick={handleSearch} disabled={loading || !text.trim()}>
          {loading ? <LoaderCircle className="spin" size={15} /> : <Search size={15} />}
          Qidirish
        </button>
      </div>

      {searched && (
        <div className="pa-similar-results">
          {results.length === 0 ? (
            <div className="pa-empty">
              <Search size={40} />
              <strong>O'xshash suhbat topilmadi</strong>
              <span>Bot miyasida bu xabarga o'xshash suhbat hali yo'q.</span>
            </div>
          ) : (
            results.map((r, i) => (
              <div className="pa-similar-card" key={i}>
                <div className="pa-similar-header">
                  <span className="pa-similar-score">
                    {(r.similarity * 100).toFixed(0)}% o'xshashlik
                  </span>
                  <span>{r.user_name}</span>
                  <small>{new Date(r.message_date).toLocaleDateString("uz")}</small>
                </div>
                <p className="pa-similar-orig"><strong>Xabar:</strong> {r.message_text}</p>
                {r.bot_reply && (
                  <div className="pa-memory-reply">
                    <strong>🤖 Javob:</strong>
                    <p>{r.bot_reply}</p>
                  </div>
                )}
                {r.category && <mark>{r.category}</mark>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
