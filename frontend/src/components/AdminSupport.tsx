import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Inbox,
  LoaderCircle,
  MailCheck,
  MessageSquareText,
  RefreshCw,
  Send,
  Smartphone,
  UserRound,
  Users
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { getAdminSupportMessages, getPanelMode, getProfileInbox, getSupportMessages, replySupportMessage, sendSupportMessage } from "../lib/api";
import type { SupportMessage } from "../lib/api";
import type { TelegramInboxMessage } from "../lib/types";

export function AdminSupport() {
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [supportText, setSupportText] = useState("");
  const [sendingSupport, setSendingSupport] = useState(false);
  const [activeTab, setActiveTab] = useState<"inbox" | "support">("inbox");
  const chatEndRef = useRef<HTMLDivElement>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [inboxData, supportData] = await Promise.all([
        getProfileInbox(),
        isAdminView ? getAdminSupportMessages() : getSupportMessages()
      ]);
      setMessages(inboxData);
      setSupportMessages(supportData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [supportMessages]);

  const inboxMessages = messages.filter((m) => m.sender_name !== "Me");
  const pendingMessages = inboxMessages.filter((m) => !m.processed_as_lead);

  async function handleSendSupport() {
    if (!supportText.trim()) return;
    setSendingSupport(true);
    setError("");
    try {
      await sendSupportMessage(supportText.trim());
      setSupportText("");
      const data = await getSupportMessages();
      setSupportMessages(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xabar yuborilmadi");
    } finally {
      setSendingSupport(false);
    }
  }

  // CRM user view: support chat
  const isAdminView = getPanelMode() === "admin";

  return (
    <div className="admin-support">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>{isAdminView ? "Support tizimi" : "Admin bilan aloqa"}</h2>
            <p>{isAdminView ? "CRM foydalanuvchilardan kelgan murojaatlar" : "Admin panelga xabar yozing va javob oling"}</p>
          </div>
          <div className="panel-header-actions">
            {!isAdminView && (
              <div className="source-tabs" style={{ marginBottom: 0 }}>
                <button
                  className={`source-tab ${activeTab === "support" ? "active" : ""}`}
                  onClick={() => setActiveTab("support")}
                >
                  <MessageSquareText size={14} />
                  Chat
                </button>
                <button
                  className={`source-tab ${activeTab === "inbox" ? "active" : ""}`}
                  onClick={() => setActiveTab("inbox")}
                >
                  <Inbox size={14} />
                  Xabarlar
                </button>
              </div>
            )}
            <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={18} className={loading ? "spin" : ""} />
            </button>
          </div>
        </div>

        {/* Admin view: all incoming messages + support chat */}
        {isAdminView ? (
          <>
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
                <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
                  <MessageSquareText size={24} />
                </div>
                <div>
                  <span>Support xabarlar</span>
                  <strong>{supportMessages.length}</strong>
                </div>
              </div>
              <div className="finance-hero-card">
                <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
                  <Users size={24} />
                </div>
                <div>
                  <span>Suhbatlar</span>
                  <strong>{new Set(inboxMessages.map((m) => m.chat_id)).size}</strong>
                </div>
              </div>
            </div>

            {/* Support messages list for admin */}
            <div style={{ marginBottom: 16 }}>
              <div className="panel-header" style={{ marginBottom: 8 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Support chat</h3>
              </div>
              <div className="chat-window" style={{ minHeight: 300, maxHeight: 500, overflow: "auto", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 14 }}>
                {supportMessages.length === 0 ? (
                  <div className="empty-state" style={{ margin: 20 }}>
                    <HelpCircle size={24} style={{ opacity: 0.3 }} />
                    <strong>Support xabarlari yo'q</strong>
                    <span>CRM foydalanuvchilari xabar yozganda shu yerda ko'rinadi</span>
                  </div>
                ) : (
                  <div style={{ padding: 12, display: "grid", gap: 8 }}>
                    {[...supportMessages].reverse().map((msg) => (
                      <div
                        key={msg.id}
                        className={`chat-bubble ${msg.is_from_crm ? "client" : "me"}`}
                        style={{ maxWidth: "85%" }}
                      >
                        <div>
                          <strong>{msg.user_name}</strong>
                          <small>{new Date(msg.created_at).toLocaleString()}</small>
                        </div>
                        <p>{msg.text}</p>
                        {msg.username && <small style={{ opacity: 0.6 }}>@{msg.username}</small>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Inbox messages */}
            <div className="admin-support-list">
              <div className="panel-header" style={{ marginBottom: 8 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Kirish xabarlari</h3>
              </div>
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
          </>
        ) : (
          /* CRM user view */
          <>
            {activeTab === "support" && (
              <>
                <div className="chat-window" style={{ minHeight: 350, maxHeight: 500, overflow: "auto", border: "1px solid rgba(0,0,0,0.06)", borderRadius: 14, marginBottom: 12 }}>
                  {supportMessages.length === 0 ? (
                    <div className="empty-state" style={{ margin: 20 }}>
                      <MessageSquareText size={24} style={{ opacity: 0.3 }} />
                      <strong>Xabarlar yo'q</strong>
                      <span>Admin panelga xabar yozing. Javobni shu yerda olasiz.</span>
                    </div>
                  ) : (
                    <div style={{ padding: 12, display: "grid", gap: 8 }}>
                      {[...supportMessages].reverse().map((msg) => (
                        <div
                          key={msg.id}
                          className={`chat-bubble ${msg.is_from_crm ? "me" : "client"}`}
                          style={{ maxWidth: "85%" }}
                        >
                          <div>
                            <strong>{msg.is_from_crm ? "Siz" : "Admin"}</strong>
                            <small>{new Date(msg.created_at).toLocaleString()}</small>
                          </div>
                          <p>{msg.text}</p>
                        </div>
                      ))}
                      <div ref={chatEndRef} />
                    </div>
                  )}
                </div>

                <div className="chat-composer" style={{ display: "flex", gap: 8, border: "none", padding: 0 }}>
                  <textarea
                    value={supportText}
                    onChange={(e) => setSupportText(e.target.value)}
                    placeholder="Admin panelga xabar yozing..."
                    style={{ flex: 1, minHeight: 60, maxHeight: 120 }}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleSendSupport(); } }}
                    name="support_message"
                  />
                  <button
                    className="tg-btn-primary"
                    onClick={() => void handleSendSupport()}
                    disabled={sendingSupport || !supportText.trim()}
                    style={{ alignSelf: "flex-end", minHeight: 42 }}
                  >
                    {sendingSupport ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
                    Yuborish
                  </button>
                </div>
              </>
            )}

            {activeTab === "inbox" && (
              <div className="admin-support-list">
                {inboxMessages.length === 0 ? (
                  <div className="empty-state empty-state-tall">
                    <HelpCircle size={32} style={{ opacity: 0.3 }} />
                    <strong>Xabarlar yo'q</strong>
                    <span>Bot orqali xabar kelganda shu yerda ko'rinadi.</span>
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
            )}
          </>
        )}
      </div>
    </div>
  );
}
