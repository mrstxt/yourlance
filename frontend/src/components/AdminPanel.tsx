import { Lightbulb, Plus, RefreshCw, Save, Search, Send, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  addKeyword,
  deleteInboxMessage,
  deleteKeyword,
  getKeywords,
  getOutreachSettings,
  getProfileInbox,
  getReplySuggestion,
  saveOutreachSettings,
  sendProfileReply
} from "../lib/api";
import type { Keyword, OutreachSettings, TelegramInboxMessage } from "../lib/types";

type Props = {
  view?: "all" | "admin" | "chat";
};

const outreachTemplateTypes = [
  { key: "first_contact", label: "Birinchi yozish", hint: "Guruhdan lead olinganda mijoz profiliga avtomatik ketadi" },
  { key: "follow_up", label: "Follow-up", hint: "Oldin yozilgan mijozga qayta eslatish" },
  { key: "price_request", label: "Narx aniqlash", hint: "Talab, hajm va byudjetni so'rash" },
  { key: "deadline_check", label: "Deadline", hint: "Muddat va topshirish sanasini aniqlash" }
];

export function AdminPanel({ view = "all" }: Props) {
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [phrase, setPhrase] = useState("");
  const [outreach, setOutreach] = useState<OutreachSettings>({ enabled: false, template: "", templates: {} });
  const [activeTemplateType, setActiveTemplateType] = useState("first_contact");
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [selectedChatId, setSelectedChatId] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const conversations = useMemo(() => buildConversations(messages.filter(isPrivateProfileMessage)), [messages]);
  const filteredConversations = conversations.filter((conversation) =>
    `${conversation.title} ${conversation.username ?? ""} ${conversation.lastMessage.text}`
      .toLowerCase()
      .includes(chatSearch.toLowerCase())
  );
  const selectedChatVisible = filteredConversations.some((conversation) => conversation.chatId === selectedChatId);
  const activeChatId = selectedChatVisible ? selectedChatId : filteredConversations[0]?.chatId || "";
  const activeConversation = filteredConversations.find((conversation) => conversation.chatId === activeChatId);
  const activeMessages = activeConversation?.messages ?? [];
  const lastIncoming = [...activeMessages].reverse().find((message) => message.sender_name !== "Me");

  async function refresh() {
    setIsRefreshing(true);
    setError("");
    try {
      const [keywordData, inboxData, outreachData] = await Promise.all([
        getKeywords(),
        getProfileInbox(),
        getOutreachSettings()
      ]);
      setKeywords(keywordData);
      setMessages(inboxData);
      setOutreach(outreachData);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleAddKeyword() {
    if (!phrase.trim()) return;
    try {
      setError("");
      await addKeyword(phrase.trim());
      setPhrase("");
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleSaveOutreach() {
    try {
      setError("");
      await saveOutreachSettings({
        ...outreach,
        template: outreach.templates.first_contact ?? outreach.template
      });
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleSuggest(message: TelegramInboxMessage, chatId: string) {
    try {
      setError("");
      const reply = await getReplySuggestion(message.id);
      setReplyText((current) => ({ ...current, [chatId]: reply }));
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleSend(conversation: Conversation) {
    const text = replyText[conversation.chatId]?.trim();
    if (!text) return;
    try {
      setError("");
      await sendProfileReply(conversation.peer, text, conversation.chatId);
      setReplyText((current) => ({ ...current, [conversation.chatId]: "" }));
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleDeleteKeyword(id: string) {
    try {
      setError("");
      await deleteKeyword(id);
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleDeleteMessage(id: string) {
    try {
      setError("");
      await deleteInboxMessage(id);
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  function applyTemplate(templateKey: string) {
    if (!activeConversation) return;
    const template = outreach.templates[templateKey];
    if (!template) return;
    setReplyText((current) => ({ ...current, [activeConversation.chatId]: renderTemplate(template, activeConversation) }));
  }

  return (
    <section className={`admin-grid ${view === "chat" ? "chat-only" : ""} ${view === "admin" ? "admin-only" : ""}`}>
      {error && <div className="error-banner">{error}</div>}
      {view !== "chat" && (
      <div className="admin-stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Kalit so'zlar</h2>
            <p>Yaqin yozilgan so'zlar ham lead sifatida olinadi</p>
          </div>
          <button className="icon-button" title="Yangilash" onClick={() => void refresh()} disabled={isRefreshing}>
            <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
          </button>
        </div>
        <div className="keyword-form">
          <input value={phrase} onChange={(event) => setPhrase(event.target.value)} placeholder="Masalan: sayt kerak" />
          <button onClick={handleAddKeyword}>
            <Plus size={16} />
            Qo'shish
          </button>
        </div>
        <div className="keyword-list">
          {keywords.map((keyword) => (
            <span className="keyword-chip" key={keyword.id}>
              {keyword.phrase}
              <button title="O'chirish" onClick={() => void handleDeleteKeyword(keyword.id)}>
                <Trash2 size={14} />
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Profilga yoziladigan xabarlar</h2>
            <p>Guruhdan lead qilib olingan mijoz profiliga yoziladigan matn turlari</p>
          </div>
          <button className="icon-button" title="Saqlash" onClick={() => void handleSaveOutreach()}>
            <Save size={18} />
          </button>
        </div>
        <label className="toggle-row">
          <input
            checked={outreach.enabled}
            onChange={(event) => setOutreach((current) => ({ ...current, enabled: event.target.checked }))}
            type="checkbox"
          />
          <span>Keyword mos kelsa mijoz profiliga birinchi xabar yuborish</span>
        </label>
        <div className="template-type-grid">
          {outreachTemplateTypes.map((type) => (
            <button
              className={activeTemplateType === type.key ? "active" : ""}
              key={type.key}
              onClick={() => setActiveTemplateType(type.key)}
            >
              <strong>{type.label}</strong>
              <span>{type.hint}</span>
            </button>
          ))}
        </div>
        <textarea
          className="template-textarea"
          value={outreach.templates[activeTemplateType] ?? ""}
          onChange={(event) =>
            setOutreach((current) => ({
              ...current,
              template: activeTemplateType === "first_contact" ? event.target.value : current.template,
              templates: { ...current.templates, [activeTemplateType]: event.target.value }
            }))
          }
          placeholder="Assalomu alaykum, {full_name}. {group} guruhidagi xabaringizni ko'rdim..."
        />
        <p className="template-note">
          Avtomatik yuborish faqat <strong>Birinchi yozish</strong> turidan foydalanadi. Qolgan turlar profilga o'zingiz
          yozayotganda tayyor matn sifatida ishlatish uchun.
        </p>
        <div className="template-help">
          <code>{"{full_name}"}</code>
          <code>{"{username}"}</code>
          <code>{"{service}"}</code>
          <code>{"{group}"}</code>
          <code>{"{message}"}</code>
        </div>
      </div>
      </div>
      )}

      {view !== "admin" && (
      <div className="panel chat-panel">
        <div className="panel-header">
          <div>
            <h2>Chatlar</h2>
            <p>Faqat mijoz profillari bilan private suhbatlar ko'rinadi</p>
          </div>
          <button className="icon-button" title="Yangilash" onClick={() => void refresh()} disabled={isRefreshing}>
            <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
          </button>
        </div>

        <div className="telegram-chat-layout">
          <aside className="chat-list-panel">
            <label className="chat-search">
              <Search size={16} />
              <input
                value={chatSearch}
                onChange={(event) => setChatSearch(event.target.value)}
                placeholder="Chat qidirish"
              />
            </label>
            <div className="chat-thread-list">
              {!filteredConversations.length && (
                <div className="empty-state">
                  <strong>Chat yo'q</strong>
                  <span>Profilga private xabar kelganda shu ro'yxatda chiqadi.</span>
                </div>
              )}
              {filteredConversations.map((conversation) => (
                <button
                  className={`chat-thread ${activeChatId === conversation.chatId ? "active" : ""}`}
                  key={conversation.chatId}
                  onClick={() => setSelectedChatId(conversation.chatId)}
                >
                  <span
                    className="chat-avatar"
                    style={{ backgroundColor: conversation.avatarColor }}
                    title={conversation.title}
                  >
                    {getInitials(conversation.title)}
                  </span>
                  <span className="chat-thread-body">
                    <strong>{conversation.title}</strong>
                    <small>
                      {conversation.lastMessage.sender_name === "Me" ? "Me: " : ""}
                      {conversation.lastMessage.text}
                    </small>
                  </span>
                  <span className="chat-thread-meta">
                    <small>{formatChatTime(conversation.lastMessage.message_date)}</small>
                    {conversation.leadCount > 0 && <mark>{conversation.leadCount}</mark>}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <section className="chat-window">
            {activeConversation ? (
              <>
                <div className="chat-window-header">
                  <div>
                    <h3>{activeConversation.title}</h3>
                    <span>
                      {activeConversation.username ? `@${activeConversation.username}` : activeConversation.chatId}
                    </span>
                  </div>
                  {activeConversation.leadCount > 0 && <mark>lead</mark>}
                </div>

                <div className="chat-messages">
                  {activeMessages.map((message) => {
                    const isMe = message.sender_name === "Me";
                    return (
                      <article className={`chat-bubble ${isMe ? "me" : "client"}`} key={message.id}>
                        <div>
                          <strong>{isMe ? "Me" : message.sender_name}</strong>
                          <small>{formatChatTime(message.message_date)}</small>
                        </div>
                        <p>{message.text}</p>
                        <button title="Xabarni o'chirish" onClick={() => void handleDeleteMessage(message.id)}>
                          <Trash2 size={14} />
                        </button>
                      </article>
                    );
                  })}
                </div>

                <div className="chat-composer">
                  <textarea
                    value={replyText[activeConversation.chatId] ?? ""}
                    onChange={(event) =>
                      setReplyText((current) => ({ ...current, [activeConversation.chatId]: event.target.value }))
                    }
                    placeholder="Javob yozish"
                  />
                  <div className="lead-actions">
                    <button
                      disabled={!lastIncoming}
                      onClick={() => lastIncoming && void handleSuggest(lastIncoming, activeConversation.chatId)}
                    >
                      <Lightbulb size={16} />
                      Draft
                    </button>
                    <button onClick={() => void handleSend(activeConversation)}>
                      <Send size={16} />
                      Yuborish
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <p className="empty-state">Hozircha chat yo'q.</p>
            )}
          </section>

          <aside className="chat-context-panel">
            {activeConversation ? (
              <>
                <div className="context-profile">
                  <span className="chat-avatar large" style={{ backgroundColor: activeConversation.avatarColor }}>
                    {getInitials(activeConversation.title)}
                  </span>
                  <div>
                    <h3>{activeConversation.title}</h3>
                    <p>{activeConversation.username ? `@${activeConversation.username}` : activeConversation.chatId}</p>
                  </div>
                </div>

                <div className="context-card">
                  <span className="context-label">Next best action</span>
                  <strong>{lastIncoming ? "Draftni tekshirib yuborish" : "Mijoz javobini kutish"}</strong>
                  <p>{lastIncoming ? lastIncoming.text : "Oxirgi xabar siz tomondan ketgan."}</p>
                </div>

                <div className="context-card">
                  <span className="context-label">Signal</span>
                  <div className="context-signals">
                    {activeConversation.leadCount > 0 && <mark>lead</mark>}
                    <mark>{activeMessages.length} xabar</mark>
                    {activeConversation.username && <mark>profil bor</mark>}
                  </div>
                </div>

                <div className="context-card">
                  <span className="context-label">Quick replies</span>
                  <div className="quick-replies">
                    {outreachTemplateTypes.map((type) => (
                      <button key={type.key} onClick={() => applyTemplate(type.key)}>
                        {type.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="empty-state">Mijoz chatini tanlang.</p>
            )}
          </aside>
        </div>
      </div>
      )}
    </section>
  );
}

type Conversation = {
  chatId: string;
  title: string;
  username?: string | null;
  peer: string;
  avatarColor: string;
  lastMessage: TelegramInboxMessage;
  leadCount: number;
  messages: TelegramInboxMessage[];
};

function buildConversations(messages: TelegramInboxMessage[]): Conversation[] {
  const groups = new Map<string, TelegramInboxMessage[]>();
  for (const message of messages) {
    const chatKey = getConversationKey(message);
    const current = groups.get(chatKey) ?? [];
    current.push(message);
    groups.set(chatKey, current);
  }

  return Array.from(groups.entries())
    .map(([chatId, rows]) => {
      const sorted = [...rows].sort(
        (a, b) => new Date(a.message_date).getTime() - new Date(b.message_date).getTime()
      );
      const lastMessage = sorted[sorted.length - 1];
      const lastIncoming = [...sorted].reverse().find((message) => message.sender_name !== "Me");
      const username = lastIncoming?.sender_username ?? sorted.find((message) => message.sender_username)?.sender_username;
      const fallbackChatId = lastIncoming?.chat_id ?? lastMessage.chat_id;

      return {
        chatId,
        title: lastIncoming?.sender_name || lastMessage.chat_title || chatId,
        username,
        peer: username ? `@${username}` : fallbackChatId,
        avatarColor: getAvatarColor(username || chatId),
        lastMessage,
        leadCount: sorted.filter((message) => message.processed_as_lead).length,
        messages: sorted
      };
    })
    .sort((a, b) => new Date(b.lastMessage.message_date).getTime() - new Date(a.lastMessage.message_date).getTime());
}

function formatChatTime(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getConversationKey(message: TelegramInboxMessage) {
  if (message.sender_name === "Me" && message.sender_username && !isPositiveChatId(message.chat_id)) {
    return `@${message.sender_username}`;
  }
  return message.chat_id;
}

function isPrivateProfileMessage(message: TelegramInboxMessage) {
  if (message.sender_name === "Me") {
    return Boolean(message.sender_username) || isPositiveChatId(message.chat_id);
  }

  if (message.chat_id.startsWith("-")) {
    return false;
  }

  if (isPositiveChatId(message.chat_id)) {
    return true;
  }

  if (message.chat_id.startsWith("@")) {
    const chatUsername = message.chat_id.slice(1).toLowerCase();
    return [message.chat_title, message.sender_username ?? ""].some((value) => value.toLowerCase() === chatUsername);
  }

  return false;
}

function isPositiveChatId(value: string) {
  return /^\d+$/.test(value);
}

function getInitials(value: string) {
  const parts = value
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  const initials = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0].slice(0, 2);
  return initials.toUpperCase();
}

function getAvatarColor(seed: string) {
  const colors = ["#0071e3", "#34c759", "#ff9500", "#af52de", "#ff2d55", "#5856d6", "#00a6a6", "#8e8e93"];
  const index = Array.from(seed).reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length;
  return colors[index];
}

function renderTemplate(template: string, conversation: Conversation) {
  return [
    ["{full_name}", conversation.title],
    ["{username}", conversation.username ? `@${conversation.username}` : ""],
    ["{service}", "xizmat"],
    ["{keyword}", "xizmat"],
    ["{group}", "Telegram"],
    ["{message}", conversation.lastMessage.text]
  ].reduce((text, [token, value]) => text.split(token).join(value), template);
}

function getErrorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : "Kutilmagan xato yuz berdi";
}
