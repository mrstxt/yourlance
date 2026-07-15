import {
  Activity,
  Bot,
  Brain,
  Hash,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Target,
  TrendingUp,
  Users
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getAdminPlatformStats, getBotMemoryStats } from "../lib/api";
import type { AdminPlatformStats, BotMemoryStats } from "../lib/api";

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminPlatformStats | null>(null);
  const [memoryStats, setMemoryStats] = useState<BotMemoryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [data, memory] = await Promise.all([
        getAdminPlatformStats(),
        getBotMemoryStats().catch(() => null),
      ]);
      setStats(data);
      setMemoryStats(memory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const growthChart = useMemo(() => {
    if (!stats?.weekly_growth?.length) return null;
    const days = stats.weekly_growth;
    const maxVal = Math.max(...days.map((d) => d.active_users), 1);
    return (
      <div className="admin-dash-chart">
        {days.map((d) => {
          const pct = (d.active_users / maxVal) * 80;
          return (
            <div key={d.date} className="admin-dash-chart-col">
              <div className="admin-dash-chart-bar-wrap">
                <div className="admin-dash-chart-bar" style={{ height: `${pct}%` }} />
              </div>
              <span className="admin-dash-chart-label">
                {new Date(d.date).toLocaleDateString("uz", { weekday: "short" })}
              </span>
            </div>
          );
        })}
      </div>
    );
  }, [stats]);

  const crmUsers = stats?.total_crm_users ?? 0;
  const activeCrmUsers = stats?.active_crm_users ?? 0;
  const trialExpired = stats?.trial_expired_users ?? 0;
  const tgUsers = stats?.total_telegram_users ?? 0;
  const conversations = stats?.total_conversations ?? 0;
  const messages = stats?.total_messages ?? 0;
  const botConnected = stats?.bot_connected ?? 0;
  const activeToday = stats?.active_today ?? 0;

  return (
    <div className="admin-dashboard">
      {error && <div className="error-banner">{error}</div>}

      {/* Header */}
      <div className="admin-dash-header">
        <div>
          <h2>Admin panel</h2>
          <p>Bot monitoring, foydalanuvchilar va tizim holati</p>
        </div>
        <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={18} className={loading ? "spin" : ""} />
        </button>
      </div>

      {/* Stats hero */}
      <div className="finance-hero" style={{ marginBottom: 14 }}>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
            <Users size={24} />
          </div>
          <div>
            <span>CRM foydalanuvchilar</span>
            <strong>{crmUsers}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
            <Bot size={24} />
          </div>
          <div>
            <span>Telegram foydalanuvchilar</span>
            <strong>{tgUsers}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
            <MessageSquareText size={24} />
          </div>
          <div>
            <span>Suhbatlar</span>
            <strong>{conversations}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
            <Activity size={24} />
          </div>
          <div>
            <span>Bugun faol</span>
            <strong>{activeToday}</strong>
          </div>
        </div>
      </div>

      <div className="admin-dash-grid">
        {/* CRM stats */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>CRM foydalanuvchilar</h2>
            <Users size={18} />
          </div>
          <div className="admin-dash-stat-list">
            <div className="admin-dash-stat-row">
              <span>Jami ro'yxatdan o'tgan</span>
              <strong>{crmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Faol</span>
              <strong style={{ color: "#248a3d" }}>{activeCrmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Bloklangan</span>
              <strong style={{ color: "#d70015" }}>{crmUsers - activeCrmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Trial muddati tugagan</span>
              <strong style={{ color: "#b06000" }}>{trialExpired}</strong>
            </div>
          </div>
        </div>

        {/* Telegram stats */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Bot faoliyati</h2>
            <Bot size={18} />
          </div>
          <div className="admin-dash-stat-list">
            <div className="admin-dash-stat-row">
              <span>Telegram foydalanuvchilar</span>
              <strong>{tgUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Botga ulangan</span>
              <strong>{botConnected}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Jami suhbatlar</span>
              <strong>{conversations}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Jami xabarlar</span>
              <strong>{messages}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Bugun faol</span>
              <strong style={{ color: "#0071e3" }}>{activeToday}</strong>
            </div>
          </div>
        </div>

        {/* Weekly growth */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Haftalik o'sish</h2>
            <TrendingUp size={18} />
          </div>
          {stats?.weekly_growth?.length ? (
            <div className="admin-dash-growth">
              {growthChart}
              <div className="admin-dash-growth-stats">
                <div className="admin-dash-growth-item">
                  <TrendingUp size={14} style={{ color: "#248a3d" }} />
                  <div>
                    <span>Yangi foydalanuvchilar</span>
                    <strong>
                      {stats.weekly_growth.reduce((s, d) => s + d.new_users, 0)}
                    </strong>
                  </div>
                </div>
                <div className="admin-dash-growth-item">
                  <MessageSquareText size={14} style={{ color: "#0071e3" }} />
                  <div>
                    <span>Yangi xabarlar</span>
                    <strong>
                      {stats.weekly_growth.reduce((s, d) => s + d.new_messages, 0)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ marginTop: 8 }}>
              <span>Haftalik ma'lumot yo'q</span>
            </div>
          )}
        </div>

        {/* System status */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Tizim holati</h2>
            <ShieldCheck size={18} />
          </div>
          <div className="admin-dash-system">
            {[
              { label: "CRM foydalanuvchilar", ok: crmUsers > 0, icon: Users },
              { label: "Telegram bot", ok: tgUsers > 0, icon: Bot },
              { label: "Faol suhbatlar", ok: conversations > 0, icon: MessageSquareText },
              { label: "Haftalik o'sish", ok: stats?.weekly_growth?.some((d) => d.new_users > 0) ?? false, icon: TrendingUp },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="admin-dash-sys-row">
                  <div className={`admin-dash-sys-dot ${item.ok ? "ok" : "no"}`} />
                  <Icon size={13} style={{ color: item.ok ? "#248a3d" : "#6e6e73" }} />
                  <span>{item.label}</span>
                  <strong style={{ color: item.ok ? "#248a3d" : "#6e6e73" }}>
                    {item.ok ? "Ishlaydi" : "Ma'lumot yo'q"}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════
         BOT MONITORING WIDGETS (from Bot Memory Stats)
         ════════════════════════════════════════════════════════════ */}

      <div className="admin-dash-section">
        <div className="admin-dash-section-header">
          <Brain size={18} />
          <h2>Bot monitoring</h2>
          <p>Bot suhbatlari, xotira va sentiment tahlili</p>
        </div>
      </div>

      {/* Bot memory hero */}
      <div className="finance-hero" style={{ marginBottom: 14 }}>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
            <MessageCircle size={24} />
          </div>
          <div>
            <span>Jami suhbatlar</span>
            <strong>{memoryStats?.total_conversations ?? 0}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
            <MessageSquareText size={24} />
          </div>
          <div>
            <span>Xabarlar</span>
            <strong>{memoryStats?.total_messages ?? 0}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
            <Users size={24} />
          </div>
          <div>
            <span>Foydalanuvchilar</span>
            <strong>{memoryStats?.unique_users ?? 0}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
            <Activity size={24} />
          </div>
          <div>
            <span>Bugun suhbat</span>
            <strong>{memoryStats?.conversations_today ?? 0}</strong>
          </div>
        </div>
      </div>

      <div className="admin-dash-grid">
        {/* Sentiment Breakdown */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Sentiment tahlili</h2>
            <Smile size={17} />
          </div>
          <div className="admin-botlog-chart">
            {memoryStats?.sentiment_breakdown && Object.keys(memoryStats.sentiment_breakdown).length > 0 ? (
              <div className="admin-botlog-bar-list">
                {Object.entries(memoryStats.sentiment_breakdown)
                  .sort((a, b) => b[1] - a[1])
                  .map(([sentiment, count]) => {
                    const total = Object.values(memoryStats.sentiment_breakdown).reduce((s, c) => s + c, 0);
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                    const colors: Record<string, string> = { positive: "#248a3d", negative: "#d70015", neutral: "#0071e3", mixed: "#af52de" };
                    return (
                      <div key={sentiment} className="admin-botlog-bar-row">
                        <span className="admin-botlog-bar-label">
                          <span className="admin-botlog-bar-dot" style={{ background: colors[sentiment] || "#6e6e73" }} />
                          {sentiment}
                        </span>
                        <div className="progress">
                          <span style={{ width: `${pct}%`, background: colors[sentiment] || "#6e6e73" }} />
                        </div>
                        <span className="admin-botlog-bar-value">{count} ({pct}%)</span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="empty-state">
                <span>Sentiment ma'lumoti yo'q</span>
              </div>
            )}
          </div>
        </div>

        {/* Top keywords / Bot focus */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Bot diqqat markazi</h2>
            <Brain size={17} />
          </div>
          <div className="admin-botlog-keywords">
            {memoryStats?.top_keywords && memoryStats.top_keywords.length > 0 ? (
              memoryStats.top_keywords.slice(0, 8).map((kw) => (
                <div key={kw.keyword} className="admin-botlog-kw-row">
                  <span className="admin-botlog-kw-label">
                    <Hash size={12} />
                    {kw.keyword}
                  </span>
                  <span className="admin-botlog-kw-count">{kw.count} marta</span>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Brain size={20} style={{ opacity: 0.3 }} />
                <span>Bot hali tahlil qilmadi</span>
              </div>
            )}
          </div>
          <div className="admin-botlog-insight">
            <Sparkles size={12} />
            <span>
              {memoryStats?.total_messages && memoryStats.total_messages > 0
                ? `Bot ${memoryStats.total_messages} ta xabarni tahlil qildi. `
                : "Bot xabarlarni tahlil qilishni boshlashi uchun suhbatlar kerak."}
              {memoryStats?.unique_users && memoryStats.unique_users > 0
                ? `${memoryStats.unique_users} ta foydalanuvchi bilan muloqotda.`
                : ""}
            </span>
          </div>
        </div>

        {/* Quality metrics */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Suhbat sifati</h2>
            <Target size={17} />
          </div>
          <div className="admin-botlog-quality">
            <div className="admin-botlog-quality-row">
              <span>Tugallanish darajasi</span>
              <span className="quality-value">
                {typeof memoryStats?.conversation_quality?.completion_rate === "number"
                  ? `${memoryStats.conversation_quality.completion_rate}%` : "—"}
              </span>
            </div>
            <div className="progress">
              <span style={{
                width: `${memoryStats?.conversation_quality?.completion_rate ?? 0}%`,
                background: (memoryStats?.conversation_quality?.completion_rate ?? 0) > 60 ? "#248a3d" : (memoryStats?.conversation_quality?.completion_rate ?? 0) > 30 ? "#b06000" : "#d70015",
              }} />
            </div>
            <div className="admin-botlog-quality-row">
              <span>Lead generatsiyasi</span>
              <span className="quality-value">
                {typeof memoryStats?.conversation_quality?.lead_generation_rate === "number"
                  ? `${memoryStats.conversation_quality.lead_generation_rate}%` : "—"}
              </span>
            </div>
            <div className="progress">
              <span style={{
                width: `${memoryStats?.conversation_quality?.lead_generation_rate ?? 0}%`,
                background: (memoryStats?.conversation_quality?.lead_generation_rate ?? 0) > 30 ? "#248a3d" : (memoryStats?.conversation_quality?.lead_generation_rate ?? 0) > 10 ? "#b06000" : "#6e6e73",
              }} />
            </div>
            <div className="admin-botlog-quality-row">
              <span>O'rtacha xabarlar/suhbat</span>
              <span className="quality-value">{memoryStats?.avg_messages_per_conversation ?? "—"}</span>
            </div>
            <div className="admin-botlog-quality-row">
              <span>Bugungi suhbatlar</span>
              <span className="quality-value">{memoryStats?.conversations_today ?? 0}</span>
            </div>
            <div className="admin-botlog-quality-row">
              <span>Bugungi xabarlar</span>
              <span className="quality-value">{memoryStats?.messages_today ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Category breakdown */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Kategoriyalar</h2>
            <Hash size={17} />
          </div>
          <div className="admin-botlog-chart">
            {memoryStats?.category_breakdown && Object.keys(memoryStats.category_breakdown).length > 0 ? (
              <div className="admin-botlog-bar-list">
                {Object.entries(memoryStats.category_breakdown)
                  .sort((a, b) => b[1] - a[1])
                  .map(([cat, count]) => {
                    const total = Object.values(memoryStats.category_breakdown).reduce((s, c) => s + c, 0);
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                    const colors: Record<string, string> = { work: "#1967d2", personal: "#af52de", service: "#b06000", question: "#0071e3", complaint: "#d70015", other: "#6e6e73" };
                    return (
                      <div key={cat} className="admin-botlog-bar-row">
                        <span className="admin-botlog-bar-label">
                          <span className="admin-botlog-bar-dot" style={{ background: colors[cat] || "#6e6e73" }} />
                          {cat}
                        </span>
                        <div className="progress">
                          <span style={{ width: `${pct}%`, background: colors[cat] || "#6e6e73" }} />
                        </div>
                        <span className="admin-botlog-bar-value">{count} ({pct}%)</span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="empty-state">
                <span>Kategoriya ma'lumoti yo'q</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
