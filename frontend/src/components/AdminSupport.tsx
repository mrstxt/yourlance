import {
  HelpCircle,
  Inbox,
  MailCheck,
  MessageSquareText,
  RefreshCw,
  Smartphone,
  Users
} from "lucide-react";
import { useEffect, useState } from "react";

import { getProfileInbox } from "../lib/api";
import type { TelegramInboxMessage } from "../lib/types";

export function AdminSupport() {
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  const inboxMessages = messages.filter((m) => m.sender_name !== "Me");
  const pendingMessages = inboxMessages.filter((m) => !m.processed_as_lead);

  return (
    <div className="admin-support">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Support tizimi</h2>
            <p>Mijozlardan kelgan xabarlar va murojaatlar</p>
          </div>
          <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={18} className={loading ? "spin" : ""} />
          </button>
        </div>

        {/* Stats */}
        <div className="finance-hero" style={{ marginBottom: 14 }}>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
              <Inbox size={24} />
            </div>
            <div>
              <span>Jami xabarlar</span>
              <strong>{inboxMessages.length}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
              <MailCheck size={24} />
            </div>
            <div>
              <span>Kutilayotgan</span>
              <strong>{pendingMessages.length}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
              <MessageSquareText size={24} />
            </div>
            <div>
              <span>Lead sifatida</span>
              <strong>{inboxMessages.filter((m) => m.processed_as_lead).length}</strong>
            </div>
          </div>
          <div className="finance-hero-card">
            <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
              <Users size={24} />
            </div>
            <div>
              <span>Suhbatlar</span>
              <strong>{new Set(inboxMessages.map((m) => m.chat_id)).size}</strong>
            </div>
          </div>
        </div>

        {/* Messages list */}
        <div className="admin-support-list">
          {inboxMessages.length === 0 ? (
            <div className="empty-state empty-state-tall">
              <HelpCircle size={32} style={{ opacity: 0.3 }} />
              <strong>Xabarlar yo'q</strong>
              <span>Mijozlardan xabar kelganda shu yerda ko'rinadi.</span>
            </div>
          ) : (
            inboxMessages.slice(0, 10).map((msg) => (
              <div key={msg.id} className={`admin-support-item ${msg.processed_as_lead ? "lead" : "pending"}`}>
                <div className="admin-support-item-avatar">
                  {msg.sender_name.charAt(0).toUpperCase()}
                </div>
                <div className="admin-support-item-body">
                  <div className="admin-support-item-top">
                    <strong>{msg.sender_name}</strong>
                    <small>{new Date(msg.message_date).toLocaleDateString()}</small>
                  </div>
                  <span>{msg.text.slice(0, 120)}{msg.text.length > 120 ? "..." : ""}</span>
                </div>
                <span className={`admin-support-item-badge ${msg.processed_as_lead ? "badge-won" : "badge-new"}`}>
                  {msg.processed_as_lead ? "Lead" : "Yangi"}
                </span>
              </div>
            ))
          )}
        </div>

        <p className="template-note" style={{ marginTop: 14 }}>
          <Smartphone size={14} />
          Support tizimi rivojlanish bosqichida. Tez kunda to'liq ticket tizimi, mijozga javob yozish 
          va holatni kuzatish imkoniyatlari qo'shiladi.
        </p>
      </div>
    </div>
  );
}
