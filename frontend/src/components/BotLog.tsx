import {
  Database,
  Filter,
  Inbox,
  MessageSquareText,
  RefreshCw,
  Search,
  Send,
  UserRound,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getProfileInbox } from "../lib/api";
import type { TelegramInboxMessage } from "../lib/types";

export function BotLog() {
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedChat, setSelectedChat] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await getProfileInbox();
      setMessages(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  // Build conversations from messages
  const conversations = useMemo(() => {
    const groups = new Map<string, TelegramInboxMessage[]>();
    for (const m of messages) {
      const key = m.sender_name === "Me" && m.sender_username
        ? `@${m.sender_username}`
        : m.chat_id;
      const cur = groups.get(key) ?? [];
      cur.push(m);
      groups.set(key, cur);
    }
    return Array.from(groups.entries())
      .map(([chatId, rows]) => {
        const sorted = [...rows].sort(
          (a, b) => new Date(a.message_date).getTime() - new Date(b.message_date).getTime()
        );
        const last = sorted[sorted.length - 1];
        const firstIncoming = sorted.find((m) => m.sender_name !== "Me");
        return {
          chatId,
          title: firstIncoming?.sender_name || last.chat_title || chatId,
          username: firstIncoming?.sender_username ?? null,
          lastMessage: last,
          messages: sorted,
          leadCount: rows.filter((m) => m.processed_as_lead).length,
          adCount: rows.filter((m) => m.filtered_as_ad).length,
          dateRange: `${new Date(sorted[0].message_date).toLocaleDateString()} — ${new Date(last.message_date).toLocaleDateString()}`,
        };
      })
      .sort((a, b) => new Date(b.lastMessage.message_date).getTime() - new Date(a.lastMessage.message_date).getTime());
  }, [messages]);

  const filtered = useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.toLowerCase();
    return conversations.filter(
      (c) => c.title.toLowerCase().includes(q) || (c.username ?? "").toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const activeConv = conversations.find((c) => c.chatId === selectedChat)
    ?? filtered[0];

  const stats = useMemo(() => {
    const total = messages.length;
    const sent = messages.filter((m) => m.sender_name === "Me").length;
    const received = messages.filter((m) => m.sender_name !== "Me").length;
    const leads = messages.filter((m) => m.processed_as_lead).length;
    const ads = messages.filter((m) => m.filtered_as_ad).length;
    const conversations_count = conversations.length;
    return { total, sent, received, leads, ads, conversations_count };
  }, [messages, conversations]);

  return (
    <section className="botlog-shell">
      {/* Error */}
      {error && <div className="error-banner">{error}</div>}

      {/* Stats row */}
      <div className="botlog-stats">
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#e8f0fe" }}>
            <MessageSquareText size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Jami xabarlar</span>
            <strong>{stats.total}</strong>
          </div>
        </div>
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#e8f8ee" }}>
            <Send size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Yuborilgan</span>
            <strong>{stats.sent}</strong>
          </div>
        </div>
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#fef3c7" }}>
            <Inbox size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Qabul qilingan</span>
            <strong>{stats.received}</strong>
          </div>
        </div>
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#e8f0fe" }}>
            <Database size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Lead saqlangan</span>
            <strong>{stats.leads}</strong>
          </div>
        </div>
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#fce8e6" }}>
            <Filter size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Filtrlangan</span>
            <strong>{stats.ads}</strong>
          </div>
        </div>
        <div className="botlog-stat">
          <div className="botlog-stat-icon" style={{ background: "#f3e8ff" }}>
            <UserRound size={16} />
          </div>
          <div className="botlog-stat-body">
            <span>Suhbatlar</span>
            <strong>{stats.conversations_count}</strong>
          </div>
        </div>
      </div>

      <div className="botlog-layout">
        {/* Left: Conversation list */}
        <aside className="botlog-sidebar">
          <div className="botlog-sidebar-header">
            <div className="botlog-search">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Suhbat qidirish"
                name="botlog_search"
              />
              {search && (
                <button className="botlog-search-clear" onClick={() => setSearch("")}>
                  <X size={12} />
                </button>
              )}
            </div>
            <button className="icon-button-sm" title="Yangilash" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "spin" : ""} />
            </button>
          </div>

          <div className="botlog-conv-list">
            {loading && conversations.length === 0 ? (
              <div className="botlog-loading">Yuklanmoqda...</div>
            ) : filtered.length === 0 ? (
              <div className="botlog-empty">
                <MessageSquareText size={24} style={{ opacity: 0.3 }} />
                <span>Suhbat topilmadi</span>
              </div>
            ) : (
              filtered.map((conv) => {
                const isActive = activeConv?.chatId === conv.chatId;
                const lastMsg = conv.lastMessage;
                return (
                  <button
                    key={conv.chatId}
                    className={`botlog-conv ${isActive ? "active" : ""}`}
                    onClick={() => setSelectedChat(conv.chatId)}
                  >
                    <div className="botlog-conv-avatar">
                      {conv.title.charAt(0).toUpperCase()}
                    </div>
                    <div className="botlog-conv-body">
                      <div className="botlog-conv-top">
                        <strong>{conv.title}</strong>
                        <small>{new Date(lastMsg.message_date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
                      </div>
                      <div className="botlog-conv-bottom">
                        <span className="botlog-conv-preview">
                          {lastMsg.sender_name === "Me" ? "Siz: " : ""}
                          {lastMsg.text.slice(0, 50)}{lastMsg.text.length > 50 ? "..." : ""}
                        </span>
                        <div className="botlog-conv-badges">
                          {conv.leadCount > 0 && (
                            <span className="botlog-badge botlog-badge-lead">{conv.leadCount}L</span>
                          )}
                          {conv.adCount > 0 && (
                            <span className="botlog-badge botlog-badge-ad">{conv.adCount}A</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Message log */}
        <div className="botlog-messages">
          {activeConv ? (
            <>
              {/* Conversation header */}
              <div className="botlog-msg-header">
                <div className="botlog-msg-header-left">
                  <div className="botlog-msg-avatar">
                    {activeConv.title.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <strong>{activeConv.title}</strong>
                    <span>
                      {activeConv.username ? `@${activeConv.username}` : activeConv.chatId}
                      {" · "}{activeConv.messages.length} xabar{" · "}{activeConv.dateRange}
                    </span>
                  </div>
                </div>
                <div className="botlog-msg-header-badges">
                  <span className="botlog-stat-chip">
                    <Database size={11} />
                    {activeConv.leadCount} lead
                  </span>
                  {activeConv.adCount > 0 && (
                    <span className="botlog-stat-chip botlog-stat-chip-ad">
                      <Filter size={11} />
                      {activeConv.adCount} filtr
                    </span>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="botlog-msg-list">
                {activeConv.messages.map((msg) => {
                  const isMe = msg.sender_name === "Me";
                  return (
                    <div
                      key={msg.id}
                      className={`botlog-msg ${isMe ? "sent" : "received"}`}
                    >
                      <div className="botlog-msg-row">
                        <div className="botlog-msg-bubble">
                          <div className="botlog-msg-meta">
                            <strong>{isMe ? "Siz (Bot)" : msg.sender_name}</strong>
                            <small>{new Date(msg.message_date).toLocaleString()}</small>
                          </div>
                          <p>{msg.text}</p>
                        </div>
                        <div className="botlog-msg-db">
                          <div className="botlog-db-header">
                            <Database size={10} />
                            <span>DB holati</span>
                          </div>
                          <div className="botlog-db-row">
                            <span>Lead:</span>
                            <span className={msg.processed_as_lead ? "db-yes" : "db-no"}>
                              {msg.processed_as_lead ? "✅ Ha" : "—"}
                            </span>
                          </div>
                          <div className="botlog-db-row">
                            <span>Filter:</span>
                            <span className={msg.filtered_as_ad ? "db-ad" : "db-no"}>
                              {msg.filtered_as_ad ? "🚫 Reklama" : "—"}
                            </span>
                          </div>
                          <div className="botlog-db-row">
                            <span>ID:</span>
                            <span className="db-id">{msg.id.slice(0, 8)}...</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="botlog-empty-state">
              <MessageSquareText size={32} style={{ opacity: 0.2 }} />
              <strong>Suhbat tanlanmagan</strong>
              <span>Chapdagi ro'yxatdan bir suhbatni tanlang</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
