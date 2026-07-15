import {
  Activity,
  Brain,
  Database,
  Filter,
  Hash,
  Heart,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  Smile,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  getBotConversationMessages,
  getBotConversations,
  getBotMemoryStats,
  type BotConversation,
  type BotConversationMessage,
  type BotMemoryStats,
} from "../lib/api";

type TabType = "overview" | "conversations" | "analysis";

export function AdminBotLog() {
  const [tab, setTab] = useState<TabType>("overview");

  const [memoryStats, setMemoryStats] = useState<BotMemoryStats | null>(null);
  const [conversations, setConversations] = useState<BotConversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<BotConversation | null>(null);
  const [convMessages, setConvMessages] = useState<BotConversationMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  async function loadMemoryStats() {
    try {
      const data = await getBotMemoryStats();
      setMemoryStats(data);
    } catch {
      // silently fail
    }
  }

  async function loadConversations() {
    try {
      const data = await getBotConversations({ limit: 50 });
      setConversations(data);
    } catch {
      // silently fail
    }
  }

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadMemoryStats(), loadConversations()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadAll(); }, []);

  async function openConversation(conv: BotConversation) {
    setSelectedConv(conv);
    setConvMessages([]);
    try {
      const msgs = await getBotConversationMessages(conv.id);
      setConvMessages(msgs);
    } catch {
      setConvMessages([]);
    }
  }

  // ── Filtered conversations ──
  const filteredConvs = useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.toLowerCase();
    return conversations.filter(
      (c) =>
        c.user_name.toLowerCase().includes(q) ||
        (c.user_username ?? "").toLowerCase().includes(q) ||
        (c.chat_title ?? "").toLowerCase().includes(q) ||
        (c.summary ?? "").toLowerCase().includes(q)
    );
  }, [conversations, search]);

  // ── Overview tab ──
  function renderOverview() {
    const stats = memoryStats;
    const quality = stats?.conversation_quality ?? {};

    // Sentiment pie helper
    const sentimentColors: Record<string, string> = {
      positive: "#248a3d",
      negative: "#d70015",
      neutral: "#0071e3",
      mixed: "#af52de",
    };

    // Category colors
    const categoryColors: Record<string, string> = {
      work: "#1967d2",
      personal: "#af52de",
      service: "#b06000",
      question: "#0071e3",
      complaint: "#d70015",
      other: "#6e6e73",
    };

    // Intent colors
    const intentColors: Record<string, string> = {
      buy: "#248a3d",
      inquiry: "#0071e3",
      support: "#af52de",
      feedback: "#b06000",
      spam: "#d70015",
      other: "#6e6e73",
    };

    return (
      <div className="admin-botlog-overview">
        {/* Hero stats */}
        <div className="finance-hero" style={{ marginBottom: 14 }}>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
              <MessageCircle size={24} />
            </div>
            <div>
              <span>Jami suhbatlar</span>
              <strong>{stats?.total_conversations ?? 0}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
              <MessageSquareText size={24} />
            </div>
            <div>
              <span>Xabarlar</span>
              <strong>{stats?.total_messages ?? 0}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
              <UserRound size={24} />
            </div>
            <div>
              <span>Unikal foydalanuvchilar</span>
              <strong>{stats?.unique_users ?? 0}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
              <Activity size={24} />
            </div>
            <div>
              <span>Bugun faol</span>
              <strong>{stats?.conversations_today ?? 0}</strong>
            </div>
          </div>
        </div>

        <div className="admin-botlog-grid">
          {/* Sentiment Breakdown */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Sentiment tahlili</h2>
              <Smile size={17} />
            </div>
            <div className="admin-botlog-chart">
              {stats?.sentiment_breakdown && Object.keys(stats.sentiment_breakdown).length > 0 ? (
                <div className="admin-botlog-bar-list">
                  {Object.entries(stats.sentiment_breakdown)
                    .sort((a, b) => b[1] - a[1])
                    .map(([sentiment, count]) => {
                      const total = Object.values(stats.sentiment_breakdown).reduce((s, c) => s + c, 0);
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                      return (
                        <div key={sentiment} className="admin-botlog-bar-row">
                          <span className="admin-botlog-bar-label">
                            <span
                              className="admin-botlog-bar-dot"
                              style={{ background: sentimentColors[sentiment] || "#6e6e73" }}
                            />
                            {sentiment}
                          </span>
                          <div className="progress">
                            <span
                              style={{
                                width: `${pct}%`,
                                background: sentimentColors[sentiment] || "#6e6e73",
                              }}
                            />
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

          {/* Category Breakdown */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Kategoriyalar</h2>
              <Hash size={17} />
            </div>
            <div className="admin-botlog-chart">
              {stats?.category_breakdown && Object.keys(stats.category_breakdown).length > 0 ? (
                <div className="admin-botlog-bar-list">
                  {Object.entries(stats.category_breakdown)
                    .sort((a, b) => b[1] - a[1])
                    .map(([cat, count]) => {
                      const total = Object.values(stats.category_breakdown).reduce((s, c) => s + c, 0);
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                      return (
                        <div key={cat} className="admin-botlog-bar-row">
                          <span className="admin-botlog-bar-label">
                            <span
                              className="admin-botlog-bar-dot"
                              style={{ background: categoryColors[cat] || "#6e6e73" }}
                            />
                            {cat}
                          </span>
                          <div className="progress">
                            <span
                              style={{
                                width: `${pct}%`,
                                background: categoryColors[cat] || "#6e6e73",
                              }}
                            />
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

          {/* Intent Breakdown */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Intents (maqsad)</h2>
              <Target size={17} />
            </div>
            <div className="admin-botlog-chart">
              {stats?.intent_breakdown && Object.keys(stats.intent_breakdown).length > 0 ? (
                <div className="admin-botlog-bar-list">
                  {Object.entries(stats.intent_breakdown)
                    .sort((a, b) => b[1] - a[1])
                    .map(([intent, count]) => {
                      const total = Object.values(stats.intent_breakdown).reduce((s, c) => s + c, 0);
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                      return (
                        <div key={intent} className="admin-botlog-bar-row">
                          <span className="admin-botlog-bar-label">
                            <span
                              className="admin-botlog-bar-dot"
                              style={{ background: intentColors[intent] || "#6e6e73" }}
                            />
                            {intent}
                          </span>
                          <div className="progress">
                            <span
                              style={{
                                width: `${pct}%`,
                                background: intentColors[intent] || "#6e6e73",
                              }}
                            />
                          </div>
                          <span className="admin-botlog-bar-value">{count} ({pct}%)</span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="empty-state">
                  <span>Intent ma'lumoti yo'q</span>
                </div>
              )}
            </div>
          </div>

          {/* Language Breakdown */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Tillar</h2>
              <Send size={17} />
            </div>
            <div className="admin-botlog-chart">
              {stats?.language_breakdown && Object.keys(stats.language_breakdown).length > 0 ? (
                <div className="admin-botlog-bar-list">
                  {Object.entries(stats.language_breakdown)
                    .sort((a, b) => b[1] - a[1])
                    .map(([lang, count]) => {
                      const total = Object.values(stats.language_breakdown).reduce((s, c) => s + c, 0);
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                      return (
                        <div key={lang} className="admin-botlog-bar-row">
                          <span className="admin-botlog-bar-label">
                            <span className="admin-botlog-bar-dot" style={{ background: "#af52de" }} />
                            {lang}
                          </span>
                          <div className="progress">
                            <span style={{ width: `${pct}%`, background: "#af52de" }} />
                          </div>
                          <span className="admin-botlog-bar-value">{count} ({pct}%)</span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="empty-state">
                  <span>Til ma'lumoti yo'q</span>
                </div>
              )}
            </div>
          </div>

          {/* Conversation Quality */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Bot suhbat sifati</h2>
              <Sparkles size={17} />
            </div>
            <div className="admin-botlog-quality">
              <div className="admin-botlog-quality-row">
                <span>Tugallanish darajasi</span>
                <span className="quality-value">
                  {typeof quality.completion_rate === "number" ? `${quality.completion_rate}%` : "—"}
                </span>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: `${quality.completion_rate ?? 0}%`,
                    background: (quality.completion_rate ?? 0) > 60 ? "#248a3d" : (quality.completion_rate ?? 0) > 30 ? "#b06000" : "#d70015",
                  }}
                />
              </div>
              <div className="admin-botlog-quality-row">
                <span>Lead generatsiyasi</span>
                <span className="quality-value">
                  {typeof quality.lead_generation_rate === "number" ? `${quality.lead_generation_rate}%` : "—"}
                </span>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: `${quality.lead_generation_rate ?? 0}%`,
                    background: (quality.lead_generation_rate ?? 0) > 30 ? "#248a3d" : (quality.lead_generation_rate ?? 0) > 10 ? "#b06000" : "#6e6e73",
                  }}
                />
              </div>
              <div className="admin-botlog-quality-row">
                <span>O'rtacha xabarlar/suhbat</span>
                <span className="quality-value">{quality.avg_messages_per_conversation ?? "—"}</span>
              </div>
              <div className="admin-botlog-quality-row">
                <span>Unikal foydalanuvchilar</span>
                <span className="quality-value">{quality.unique_users ?? "—"}</span>
              </div>
              <div className="admin-botlog-quality-row">
                <span>Bugungi suhbatlar</span>
                <span className="quality-value">{stats?.conversations_today ?? 0}</span>
              </div>
              <div className="admin-botlog-quality-row">
                <span>Bugungi xabarlar</span>
                <span className="quality-value">{stats?.messages_today ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Top Keywords / What bot is focusing on */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Bot nimaga e'tibor qaratmoqda</h2>
              <Brain size={17} />
            </div>
            <div className="admin-botlog-keywords">
              {stats?.top_keywords && stats.top_keywords.length > 0 ? (
                stats.top_keywords.slice(0, 8).map((kw) => (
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
                {stats?.total_messages && stats.total_messages > 0
                  ? `Bot ${stats.total_messages} ta xabarni tahlil qildi. `
                  : "Bot xabarlarni tahlil qilishni boshlashi uchun suhbatlar kerak."}
                {stats?.unique_users && stats.unique_users > 0
                  ? `${stats.unique_users} ta foydalanuvchi bilan muloqotda.`
                  : ""}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Conversations tab ──
  function renderConversations() {
    return (
      <div className="admin-botlog-convs">
        <div className="botlog-sidebar-header">
          <div className="botlog-search">
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suhbat qidirish"
              name="admin_botlog_search"
            />
            {search && (
              <button className="botlog-search-clear" onClick={() => setSearch("")}>
                <X size={12} />
              </button>
            )}
          </div>
          <button className="icon-button-sm" title="Yangilash" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spin" : ""} />
          </button>
        </div>

        <div className="botlog-conv-list">
          {loading && conversations.length === 0 ? (
            <div className="botlog-loading">Yuklanmoqda...</div>
          ) : filteredConvs.length === 0 ? (
            <div className="empty-state">
              <MessageSquareText size={24} style={{ opacity: 0.3 }} />
              <span>Suhbat topilmadi</span>
            </div>
          ) : (
            filteredConvs.map((conv) => {
              const isActive = selectedConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  className={`botlog-conv ${isActive ? "active" : ""}`}
                  onClick={() => void openConversation(conv)}
                >
                  <div className="botlog-conv-avatar">
                    {conv.user_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="botlog-conv-body">
                    <div className="botlog-conv-top">
                      <strong>{conv.user_name}</strong>
                      <small>{new Date(conv.last_message_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                    </div>
                    <div className="botlog-conv-bottom">
                      <span className="botlog-conv-preview">
                        {conv.summary ? conv.summary.slice(0, 50) : conv.chat_title || (conv.user_username ? `@${conv.user_username}` : "")}
                        {conv.summary && conv.summary.length > 50 ? "..." : ""}
                      </span>
                      <div className="botlog-conv-badges">
                        <span className="botlog-badge botlog-badge-lead">{conv.message_count} x</span>
                        {conv.is_completed && <span className="botlog-badge bg-green">✓</span>}
                        {conv.lead_status && <span className="botlog-badge botlog-badge-lead">lead</span>}
                      </div>
                    </div>
                    {conv.topics && (
                      <div className="botlog-conv-topics">
                        <Hash size={10} />
                        <span>{conv.topics}</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Messages panel for selected conversation */}
        {selectedConv && (
          <div className="botlog-messages-panel">
            <div className="botlog-msg-header">
              <div className="botlog-msg-header-left">
                <div className="botlog-msg-avatar">
                  {selectedConv.user_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <strong>{selectedConv.user_name}</strong>
                  <span>
                    {selectedConv.user_username ? `@${selectedConv.user_username}` : selectedConv.chat_title}
                    {" · "}{selectedConv.message_count} xabar
                  </span>
                </div>
              </div>
              <div className="botlog-msg-header-badges">
                {selectedConv.is_completed && (
                  <span className="botlog-stat-chip">
                    <Sparkles size={11} />
                    Tugallangan
                  </span>
                )}
                {selectedConv.lead_status && (
                  <span className="botlog-stat-chip">
                    <Database size={11} />
                    {selectedConv.lead_status}
                  </span>
                )}
              </div>
            </div>

            {selectedConv.summary && (
              <div className="botlog-conv-summary">
                <Sparkles size={12} />
                <strong>Xulosa:</strong> {selectedConv.summary}
              </div>
            )}

            <div className="botlog-msg-list">
              {convMessages.length === 0 ? (
                <div className="empty-state">
                  <MessageSquareText size={24} style={{ opacity: 0.3 }} />
                  <span>Xabarlar yuklanmoqda...</span>
                </div>
              ) : (
                convMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`botlog-msg ${msg.is_outgoing ? "sent" : "received"}`}
                  >
                    <div className="botlog-msg-row">
                      <div className="botlog-msg-bubble">
                        <div className="botlog-msg-meta">
                          <strong>{msg.is_outgoing ? "Bot" : msg.user_name}</strong>
                          <small>{new Date(msg.message_date).toLocaleString()}</small>
                        </div>
                        <p>{msg.message_text}</p>
                        {msg.bot_reply_text && (
                          <div className="botlog-msg-reply">
                            <strong>Bot javobi:</strong>
                            <p>{msg.bot_reply_text}</p>
                          </div>
                        )}
                      </div>
                      <div className="botlog-msg-db">
                        <div className="botlog-db-header">
                          <Brain size={10} />
                          <span>Tahlil</span>
                        </div>
                        {msg.sentiment && (
                          <div className="botlog-db-row">
                            <span>Sentiment:</span>
                            <span className="db-yes">{msg.sentiment}</span>
                          </div>
                        )}
                        {msg.category && (
                          <div className="botlog-db-row">
                            <span>Kategoriya:</span>
                            <span className="db-yes">{msg.category}</span>
                          </div>
                        )}
                        {msg.intent && (
                          <div className="botlog-db-row">
                            <span>Intent:</span>
                            <span className="db-yes">{msg.intent}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Analysis tab ──
  function renderAnalysis() {
    const stats = memoryStats;
    const quality = stats?.conversation_quality ?? {};

    return (
      <div className="admin-botlog-analysis">
        <div className="admin-botlog-grid">
          {/* Summary cards */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Bot xotirasi xulosasi</h2>
              <Brain size={17} />
            </div>
            <div className="admin-botlog-insight-list">
              <div className="admin-botlog-insight-item">
                <span className="admin-botlog-insight-icon" style={{ background: "#e8f0fe" }}>
                  <MessageSquareText size={16} />
                </span>
                <div>
                  <strong>{stats?.total_messages ?? 0}</strong>
                  <span>Jami tahlil qilingan xabarlar</span>
                </div>
              </div>
              <div className="admin-botlog-insight-item">
                <span className="admin-botlog-insight-icon" style={{ background: "#e8f8ee" }}>
                  <MessageCircle size={16} />
                </span>
                <div>
                  <strong>{stats?.total_conversations ?? 0}</strong>
                  <span>Suhbatlar soni</span>
                </div>
              </div>
              <div className="admin-botlog-insight-item">
                <span className="admin-botlog-insight-icon" style={{ background: "#fef3c7" }}>
                  <UserRound size={16} />
                </span>
                <div>
                  <strong>{stats?.unique_users ?? 0}</strong>
                  <span>Unikal foydalanuvchilar</span>
                </div>
              </div>
              <div className="admin-botlog-insight-item">
                <span className="admin-botlog-insight-icon" style={{ background: "#f3e8ff" }}>
                  <Heart size={16} />
                </span>
                <div>
                  <strong>{quality.completion_rate ?? 0}%</strong>
                  <span>Suhbatlarni yakunlash darajasi</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bot Attention / Focus */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Bot diqqat markazi</h2>
              <Target size={17} />
            </div>
            <div className="admin-botlog-focus">
              <div className="admin-botlog-focus-item">
                <div className="admin-botlog-focus-header">
                  <TrendingUp size={14} style={{ color: "#248a3d" }} />
                  <span>Eng ko'p muhokama qilingan mavzular</span>
                </div>
                <div className="admin-botlog-focus-tags">
                  {stats?.top_keywords?.slice(0, 12).map((kw) => (
                    <span key={kw.keyword} className="admin-botlog-focus-tag">
                      <Hash size={10} />
                      {kw.keyword}
                      <small>{kw.count}</small>
                    </span>
                  )) ?? (
                    <span className="admin-botlog-empty-tag">Ma'lumot yo'q</span>
                  )}
                </div>
              </div>
              <div className="admin-botlog-focus-item">
                <div className="admin-botlog-focus-header">
                  <Smile size={14} style={{ color: "#af52de" }} />
                  <span>Foydalanuvchi sentimenti</span>
                </div>
                <div className="admin-botlog-focus-tags">
                  {stats?.sentiment_breakdown && Object.entries(stats.sentiment_breakdown).length > 0 ? (
                    Object.entries(stats.sentiment_breakdown).map(([sent, count]) => (
                      <span key={sent} className="admin-botlog-focus-tag">
                        {sent}
                        <small>{count}</small>
                      </span>
                    ))
                  ) : (
                    <span className="admin-botlog-empty-tag">Ma'lumot yo'q</span>
                  )}
                </div>
              </div>
              <div className="admin-botlog-focus-item">
                <div className="admin-botlog-focus-header">
                  <Database size={14} style={{ color: "#0071e3" }} />
                  <span>Kategoriyalar bo'yicha</span>
                </div>
                <div className="admin-botlog-focus-tags">
                  {stats?.category_breakdown && Object.entries(stats.category_breakdown).length > 0 ? (
                    Object.entries(stats.category_breakdown).map(([cat, count]) => (
                      <span key={cat} className="admin-botlog-focus-tag">
                        {cat}
                        <small>{count}</small>
                      </span>
                    ))
                  ) : (
                    <span className="admin-botlog-empty-tag">Ma'lumot yo'q</span>
                  )}
                </div>
              </div>
            </div>
            <div className="admin-botlog-insight" style={{ marginTop: 12 }}>
              <Sparkles size={12} />
              <span>
                Bot {stats?.total_messages ?? 0} ta xabarni tahlil qilib,{" "}
                {stats?.unique_users ?? 0} ta foydalanuvchi bilan suhbatlashdi.{" "}
                {quality.lead_generation_rate && quality.lead_generation_rate > 0
                  ? `${quality.lead_generation_rate}% suhbat lead bilan yakunlandi.`
                  : "Hali lead generatsiyasi yo'q."}
              </span>
            </div>
          </div>

          {/* Improvement suggestions */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Yaxshilash bo'yicha tavsiyalar</h2>
              <Sparkles size={17} />
            </div>
            <div className="admin-botlog-tips">
              {(() => {
                const tips: { icon: typeof Sparkles; text: string }[] = [];

                if (stats && stats.total_messages > 0 && stats.total_conversations > 0) {
                  const avg = stats.total_messages / stats.total_conversations;
                  if (avg < 3) {
                    tips.push({ icon: MessageSquareText, text: "O'rtacha suhbat uzunligi past (3 dan kam). Bot ko'proq savol berishi yoki foydalanuvchini jalb qilishi kerak." });
                  } else if (avg > 10) {
                    tips.push({ icon: MessageSquareText, text: "Suhbatlar juda uzun. Bot tezroq maqsadga erishish uchun yo'naltirishi kerak." });
                  }
                }

                if (quality.completion_rate !== undefined && quality.completion_rate < 50) {
                  tips.push({ icon: Target, text: "Suhbatlarni yakunlash darajasi past (50% dan kam). Bot suhbat oxirida aniq natija berishga harakat qilishi kerak." });
                }

                if (stats?.sentiment_breakdown?.negative && stats.total_messages > 0) {
                  const negPct = (stats.sentiment_breakdown.negative / stats.total_messages) * 100;
                  if (negPct > 20) {
                    tips.push({ icon: Heart, text: `Salbiy sentiment yuqori (${Math.round(negPct)}%). Bot yumshoqroq va tushunarliroq javob berishi kerak.` });
                  }
                }

                if (stats?.category_breakdown?.complaint && stats.category_breakdown.complaint > 5) {
                  tips.push({ icon: Filter, text: "Shikoyatlar soni yuqori. Bot mijozlarning muammolarini tezroq hal qilishi yoki operatorga ulashi kerak." });
                }

                if (stats?.intent_breakdown?.spam && stats.total_messages > 0) {
                  const spamPct = (stats.intent_breakdown.spam / stats.total_messages) * 100;
                  if (spamPct > 10) {
                    tips.push({ icon: Filter, text: `Spam xabarlar ${Math.round(spamPct)}%. Bot spam filtrlashni kuchaytirishi kerak.` });
                  }
                }

                if (tips.length === 0) {
                  tips.push({ icon: Sparkles, text: "Bot yaxshi ishlayapti! Ma'lumotlar to'planib borishi bilan tavsiyalar paydo bo'ladi." });
                }

                return tips;
              })().map((tip, i) => {
                const TipIcon = tip.icon;
                return (
                  <div key={i} className="admin-botlog-tip">
                    <TipIcon size={14} style={{ color: "#0071e3", flexShrink: 0 }} />
                    <span>{tip.text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="admin-botlog-shell">
      {error && <div className="error-banner">{error}</div>}

      {/* Tabs */}
      <div className="source-tabs" style={{ marginBottom: 14 }}>
        <button
          className={`source-tab ${tab === "overview" ? "active" : ""}`}
          onClick={() => setTab("overview")}
        >
          <Activity size={15} />
          <span>Umumiy ko'rinish</span>
        </button>
        <button
          className={`source-tab ${tab === "conversations" ? "active" : ""}`}
          onClick={() => { setTab("conversations"); setSelectedConv(null); }}
        >
          <MessageSquareText size={15} />
          <span>Suhbatlar</span>
          <span className="source-tab-count">{conversations.length}</span>
        </button>
        <button
          className={`source-tab ${tab === "analysis" ? "active" : ""}`}
          onClick={() => setTab("analysis")}
        >
          <Brain size={15} />
          <span>Tahlil va xotira</span>
        </button>
        <div style={{ flex: 1 }} />
        <button
          className="icon-button"
          title="Yangilash"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          <RefreshCw size={18} className={loading ? "spin" : ""} />
        </button>
      </div>

      {loading && !memoryStats && conversations.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 40 }}>
          <Brain size={32} style={{ opacity: 0.2 }} />
          <strong>Bot xotirasi yuklanmoqda...</strong>
          <span>Iltimos kuting</span>
        </div>
      ) : (
        <>
          {tab === "overview" && renderOverview()}
          {tab === "conversations" && renderConversations()}
          {tab === "analysis" && renderAnalysis()}
        </>
      )}
    </section>
  );
}
