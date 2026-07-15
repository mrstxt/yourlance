import {
  Activity,
  Ban,
  Bot,
  Brain,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Hash,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  MailCheck,
  MessageSquareText,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  TrendingUp,
  UserPlus,
  VolumeX
} from "lucide-react";

import { updateKeywordGroup } from "../lib/api";
import { useEffect, useMemo, useState } from "react";

import {
  addAdFilter,
  addKeyword,
  createAdmin,
  createTariff,
  deleteAdFilter,
  deleteInboxMessage,
  deleteKeyword,
  deleteTariff,
  getAdFilters,
  getAdminList,
  getAdminTelegramConfig,
  getBotConversationMessages,
  getBotConversations,
  getBotMemoryStats,
  getKeywords,
  getOutreachSettings,
  getProfileInbox,
  getReplySuggestion,
  getTariffs,
  saveAdminTelegramConfig,
  saveOutreachSettings,
  sendProfileReply,
  testAdminTelegramConfig,
  toggleAdminStatus,
  updateTariff,
  getBotSettings,
  saveBotSettings,
} from "../lib/api";
import type { AdFilterWord, Keyword, OutreachSettings, TelegramInboxMessage } from "../lib/types";
import type {
  AdminTelegramConfig,
  TelegramTestResult,
  AdminProfile,
  TariffPlan,
  BotMemoryStats,
  BotConversation,
  BotConversationMessage,
  BotSettings,
} from "../lib/api";

type Props = {
  view?: "all" | "admin" | "chat";
};

type AdminTab = "keywords" | "templates" | "filters" | "stats" | "telegram" | "admins" | "tariffs" | "bot_memory";

const KEYWORD_GROUPS: { key: string; label: string; icon: typeof Hash }[] = [
  { key: "", label: "Guruhsiz", icon: Hash },
  { key: "dizayn", label: "Dizayn", icon: Palette },
  { key: "dasturlash", label: "Dasturlash", icon: Terminal },
  { key: "marketing", label: "Marketing", icon: TrendingUp },
];

const KEYWORD_GROUP_COLORS: Record<string, string> = {
  dizayn: "#af52de",
  dasturlash: "#1967d2",
  marketing: "#b06000",
};

const ADMIN_TABS: { key: AdminTab; label: string; icon: any }[] = [
  { key: "keywords", label: "Kalit so'zlar", icon: Hash },
  { key: "templates", label: "Xabarlar", icon: MessageSquareText },
  { key: "filters", label: "Filtrlar", icon: VolumeX },
  { key: "stats", label: "Statistika", icon: TrendingUp },
  { key: "telegram", label: "Botni sozlash", icon: Settings2 },
  { key: "admins", label: "Adminlar", icon: ShieldCheck },
  { key: "tariffs", label: "Tariflar", icon: LayoutDashboard },
  { key: "bot_memory", label: "Bot xotirasi", icon: Brain },
];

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
  const [selectedGroup, setSelectedGroup] = useState("");
  const [editingKwGroup, setEditingKwGroup] = useState<string | null>(null);
  const [adFilters, setAdFilters] = useState<AdFilterWord[]>([]);
  const [adFilterPhrase, setAdFilterPhrase] = useState("");
  const [adminTab, setAdminTab] = useState<AdminTab>("keywords");
  const [outreach, setOutreach] = useState<OutreachSettings>({ enabled: false, template: "", templates: {} });
  const [activeTemplateType, setActiveTemplateType] = useState("first_contact");
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [selectedChatId, setSelectedChatId] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  // ── Telegram Config State ──
  const [tgConfig, setTgConfig] = useState<AdminTelegramConfig | null>(null);
  const [botToken, setBotToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [botUsername, setBotUsername] = useState("");
  const [testResult, setTestResult] = useState<TelegramTestResult | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConfig, setTestingConfig] = useState(false);

  // ── Bot Settings State ──
  const [botSettings, setBotSettings] = useState<BotSettings | null>(null);
  const [botName, setBotName] = useState("");
  const [botDescription, setBotDescription] = useState("");
  const [botShortDescription, setBotShortDescription] = useState("");
  const [botStartMessage, setBotStartMessage] = useState("");
  const [botCommands, setBotCommands] = useState("");
  const [savingBotSettings, setSavingBotSettings] = useState(false);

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
      const [keywordData, inboxData, outreachData, adFilterData, tgConfigData, botSettingsData] = await Promise.all([
        getKeywords(),
        getProfileInbox(),
        getOutreachSettings(),
        getAdFilters(),
        getAdminTelegramConfig(),
        getBotSettings().catch(() => null),
      ]);
      setKeywords(keywordData);
      setMessages(inboxData);
      setOutreach(outreachData);
      setAdFilters(adFilterData);
      setTgConfig(tgConfigData);
      setBotSettings(botSettingsData);
      // Fill form with masked values (empty to avoid accidental overwrite)
      setBotToken("");
      setWebhookSecret("");
      setOwnerUserId("");
      setBotUsername(tgConfigData?.bot_username || "");
      // Fill bot settings form
      if (botSettingsData) {
        setBotName(botSettingsData.bot_name || "");
        setBotDescription(botSettingsData.bot_description || "");
        setBotShortDescription(botSettingsData.bot_short_description || "");
        setBotStartMessage(botSettingsData.start_message || "");
        setBotCommands(botSettingsData.bot_commands || "[]");
      }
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
      await addKeyword(phrase.trim(), selectedGroup || null);
      setPhrase("");
      setSelectedGroup("");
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

  async function handleAddAdFilter() {
    if (!adFilterPhrase.trim()) return;
    try {
      setError("");
      await addAdFilter(adFilterPhrase.trim());
      setAdFilterPhrase("");
      await refresh();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleDeleteAdFilter(id: string) {
    try {
      setError("");
      await deleteAdFilter(id);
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

  async function handleChangeKeywordGroup(keywordId: string, group: string | null) {
    try {
      setError("");
      await updateKeywordGroup(keywordId, group);
      setEditingKwGroup(null);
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

  // ── Telegram Config Handlers ──
  async function handleSaveTelegramConfig() {
    setSavingConfig(true);
    setError("");
    setTestResult(null);
    try {
      const result = await saveAdminTelegramConfig({
        bot_token: botToken,
        webhook_secret: webhookSecret,
        owner_user_id: ownerUserId,
        bot_username: botUsername,
      });
      setTgConfig(result);
      setBotToken("");
      setWebhookSecret("");
      setOwnerUserId("");
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleTestTelegramConfig() {
    setTestingConfig(true);
    setError("");
    setTestResult(null);
    try {
      const result = await testAdminTelegramConfig();
      setTestResult(result);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setTestingConfig(false);
    }
  }

  async function handleSaveBotSettings() {
    setSavingBotSettings(true);
    setError("");
    try {
      const result = await saveBotSettings({
        bot_name: botName,
        bot_description: botDescription,
        bot_short_description: botShortDescription,
        start_message: botStartMessage,
        bot_commands: botCommands,
      });
      setBotSettings(result);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSavingBotSettings(false);
    }
  }

  return (
    <section className={`admin-grid ${view === "chat" ? "chat-only" : ""} ${view === "admin" ? "admin-only" : ""}`}>
      {error && <div className="error-banner">{error}</div>}

      {view !== "chat" && (
        <div className="admin-stack">
          {/* Admin hero summary — hidden on stats tab (already shown inside) */}
          {adminTab !== "stats" && (
          <div className="admin-hero-summary">
            <div className="admin-hero-card">
              <div className="admin-hero-icon" style={{ background: "#e8f0fe" }}>
                <Hash size={20} />
              </div>
              <div className="admin-hero-body">
                <span>Kalit so'zlar</span>
                <strong>{keywords.length}</strong>
              </div>
            </div>
            <div className="admin-hero-card">
              <div className="admin-hero-icon" style={{ background: "#fce8e6" }}>
                <VolumeX size={20} />
              </div>
              <div className="admin-hero-body">
                <span>Filtr so'zlar</span>
                <strong>{adFilters.length}</strong>
              </div>
            </div>
            <div className="admin-hero-card">
              <div className="admin-hero-icon" style={{ background: "#e8f8ee" }}>
                <MailCheck size={20} />
              </div>
              <div className="admin-hero-body">
                <span>Kelgan xabarlar</span>
                <strong>{messages.filter((m) => m.sender_name !== "Me").length}</strong>
              </div>
            </div>
            <div className="admin-hero-card">
              <div className="admin-hero-icon" style={{ background: outreach.enabled ? "#e8f8ee" : "#f5f5f7" }}>
                <CheckCircle2 size={20} />
              </div>
              <div className="admin-hero-body">
                <span>Avtomatik xabar</span>
                <strong style={{ color: outreach.enabled ? "#248a3d" : "#6e6e73" }}>
                  {outreach.enabled ? "Faol" : "O'chiq"}
                </strong>
              </div>
            </div>
          </div>
          )}

          {/* Admin tabs */}
          <div className="source-tabs admin-tabs">
            {ADMIN_TABS.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.key}
                  className={`source-tab ${adminTab === tab.key ? "active" : ""}`}
                  onClick={() => setAdminTab(tab.key)}
                >
                  <TabIcon size={15} />
                  <span>{tab.label}</span>
                  <span className="source-tab-count">
                    {tab.key === "keywords" && keywords.length}
                    {tab.key === "filters" && adFilters.length}
                    {tab.key === "templates" && Object.keys(outreach.templates).length}
                    {tab.key === "stats" && messages.filter((m) => m.sender_name !== "Me").length}
                  </span>
                </button>
              );
            })}
            <div style={{ flex: 1 }} />
            <button className="icon-button" title="Yangilash" onClick={() => void refresh()} disabled={isRefreshing}>
              <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
            </button>
          </div>

          {/* Keywords tab */}
          {adminTab === "keywords" && (
            <div className="panel admin-tab-content">
              <div className="panel-header">
                <div>
                  <h2>Kalit so'zlar</h2>
                  <p>Guruhlarga ajratib boshqaring (dizayn, dasturlash, marketing)</p>
                </div>
              </div>
              <div className="admin-keyword-input">
                <Hash size={16} />
                <input
                  value={phrase}
                  onChange={(event) => setPhrase(event.target.value)}
                  placeholder="Masalan: sayt kerak"
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleAddKeyword(); }}
                  name="keyword_phrase"
                />
                <div className="admin-keyword-group-select">
                  {KEYWORD_GROUPS.map((g) => {
                    const GroupIcon = g.icon;
                    return (
                      <button
                        key={g.key}
                        className={`kw-group-btn ${selectedGroup === g.key ? "active" : ""}`}
                        onClick={() => setSelectedGroup(selectedGroup === g.key ? "" : g.key)}
                        title={g.label}
                      >
                        <GroupIcon size={14} />
                      </button>
                    );
                  })}
                </div>
                <button onClick={handleAddKeyword} disabled={!phrase.trim()}>
                  <Plus size={16} />
                  Qo'shish
                </button>
              </div>
              <div className="kw-group-tag">
                {selectedGroup && (
                  <span className="kw-group-label" style={{ color: KEYWORD_GROUP_COLORS[selectedGroup] ?? "#6d685f" }}>
                    {KEYWORD_GROUPS.find((g) => g.key === selectedGroup)?.label || selectedGroup}
                  </span>
                )}
              </div>
              {keywords.length > 0 ? (
                <div className="keyword-groups">
                  {renderKeywordGroup(keywords, "", "Guruhsiz", "#6d685f", 1, handleDeleteKeyword, handleChangeKeywordGroup, editingKwGroup, setEditingKwGroup)}
                  {renderKeywordGroup(keywords, "dizayn", "Dizayn", "#af52de", 2, handleDeleteKeyword, handleChangeKeywordGroup, editingKwGroup, setEditingKwGroup)}
                  {renderKeywordGroup(keywords, "dasturlash", "Dasturlash", "#1967d2", 3, handleDeleteKeyword, handleChangeKeywordGroup, editingKwGroup, setEditingKwGroup)}
                  {renderKeywordGroup(keywords, "marketing", "Marketing", "#b06000", 4, handleDeleteKeyword, handleChangeKeywordGroup, editingKwGroup, setEditingKwGroup)}
                </div>
              ) : (
                <div className="empty-state" style={{ marginTop: 16 }}>
                  <Hash size={24} style={{ opacity: 0.3, marginBottom: 4 }} />
                  <strong>Hozircha kalit so'z yo'q</strong>
                  <span>Yuqoriga kalit so'z qo'shing. Misol uchun: <em>sayt kerak</em>, <em>logotip</em>, <em>bot kerak</em>. Har bir so'zni guruhga ajratishingiz mumkin (dizayn, dasturlash, marketing).</span>
                </div>
              )}
            </div>
          )}

          {/* Templates tab */}
          {adminTab === "templates" && (
            <div className="panel admin-tab-content">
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
                name="outreach_enabled"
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
                    <MessageSquareText size={15} />
                    <strong>{type.label}</strong>
                    <span>{type.hint}</span>
                  </button>
                ))}
              </div>
              <div className="admin-template-editor">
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
                  name="template"
                />
                <div className="template-vars">
                  <span>O'zgaruvchilar:</span>
                  <code>{"{full_name}"}</code>
                  <code>{"{username}"}</code>
                  <code>{"{service}"}</code>
                  <code>{"{group}"}</code>
                  <code>{"{message}"}</code>
                </div>
              </div>
              <p className="template-note">
                <Lightbulb size={14} />
                Avtomatik yuborish faqat <strong>Birinchi yozish</strong> turidan foydalanadi. Qolgan turlar profilga o'zingiz
                yozayotganda tayyor matn sifatida ishlatish uchun.
              </p>
            </div>
          )}

          {/* Filters tab */}
          {adminTab === "filters" && (
            <div className="panel admin-tab-content">
              <div className="panel-header">
                <div>
                  <h2>Reklama filtr so'zlari</h2>
                  <p>Kalit so'z bilan birga kelsa, lead EMAS deb hisoblanadi</p>
                </div>
              </div>
              <div className="admin-keyword-input">
                <VolumeX size={16} style={{ color: "#d70015" }} />
                <input
                  value={adFilterPhrase}
                  onChange={(event) => setAdFilterPhrase(event.target.value)}
                  placeholder="Masalan: arzon, sotiladi, taklif"
                  onKeyDown={(e) => { if (e.key === 'Enter') void handleAddAdFilter(); }}
                  name="ad_filter_phrase"
                />
                <button onClick={handleAddAdFilter} disabled={!adFilterPhrase.trim()}>
                  <Plus size={16} />
                  Qo'shish
                </button>
              </div>
              <div className="admin-filter-info">
                <VolumeX size={14} />
                <div>
                  <strong>Qanday ishlaydi?</strong>
                  <p>Agar xabarda kalit so'z <strong>BILAN BIRGA</strong> filtr so'zlari kelsa, bu xabar lead emas (xizmat taklifi/reklama) deb hisoblanadi va avtomatik ravishda o'tkazib yuboriladi.</p>
                </div>
              </div>
              {adFilters.length > 0 ? (
                <div className="keyword-list admin-filter-list">
                  {adFilters.map((f) => (
                    <span className="keyword-chip admin-filter-chip" key={f.id}>
                      <VolumeX size={12} />
                      {f.phrase}
                      <button title="O'chirish" onClick={() => void handleDeleteAdFilter(f.id)}>
                        <Trash2 size={14} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="empty-state" style={{ marginTop: 16 }}>
                  <Ban size={24} style={{ opacity: 0.3, marginBottom: 4 }} />
                  <strong>Filtr so'zlari yo'q</strong>
                  <span>Reklama va xizmat takliflarini filtr qilish uchun so'zlar qo'shing. Masalan: <em>arzon</em>, <em>sotiladi</em>, <em>chegirma</em>, <em>bepul</em>.</span>
                </div>
              )}
            </div>
          )}

          {/* Stats tab */}
          {adminTab === "stats" && (
            <div className="panel admin-tab-content">
              <div className="panel-header">
                <div>
                  <h2>Telegram statistika</h2>
                  <p>Profil orqali kelgan xabarlar, leadlar va tizim holati</p>
                </div>
              </div>

              {/* Hero row */}
              <div className="finance-hero" style={{ marginBottom: 0 }}>
                <div className="finance-hero-card">
                  <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
                    <MailCheck size={24} />
                  </div>
                  <div>
                    <span>Yuborilgan xabarlar</span>
                    <strong>{messages.filter((m) => m.sender_name === "Me").length}</strong>
                  </div>
                </div>
                <div className="finance-hero-card">
                  <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
                    <MessageSquareText size={24} />
                  </div>
                  <div>
                    <span>Qabul qilingan</span>
                    <strong>{messages.filter((m) => m.sender_name !== "Me").length}</strong>
                  </div>
                </div>
                <div className="finance-hero-card">
                  <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
                    <Settings2 size={24} />
                  </div>
                  <div>
                    <span>Kalit so'zlar</span>
                    <strong>{keywords.length}</strong>
                  </div>
                </div>
                <div className="finance-hero-card">
                  <div className="finance-hero-icon" style={{ background: "#fce8e6" }}>
                    <VolumeX size={24} />
                  </div>
                  <div>
                    <span>Reklama filtrlari</span>
                    <strong>{adFilters.length}</strong>
                  </div>
                </div>
              </div>

              {/* Ad filter stats */}
              <div className="admin-stats-extra" style={{ marginTop: 14 }}>
                <div className="admin-stats-section">
                  <div className="admin-stats-section-title">
                    <VolumeX size={15} />
                    <span>Filtrlash statistikasi</span>
                  </div>
                  <div className="admin-stats-metrics">
                    <div className="admin-stats-metric">
                      <span>Reklama deb topilgan</span>
                      <strong style={{ color: "#d70015" }}>
                        {messages.filter((m) => m.filtered_as_ad).length}
                      </strong>
                    </div>
                    <div className="admin-stats-metric">
                      <span>Lead bo'lgan</span>
                      <strong style={{ color: "#0071e3" }}>
                        {messages.filter((m) => m.processed_as_lead).length}
                      </strong>
                    </div>
                    <div className="admin-stats-metric">
                      <span>Filtrlash effekti</span>
                      <strong style={{ color: "#b06000" }}>
                        {(() => {
                          const filtered = messages.filter((m) => m.filtered_as_ad).length;
                          const leads = messages.filter((m) => m.processed_as_lead).length;
                          const total = filtered + leads;
                          if (total === 0) return "—";
                          return `${Math.round((filtered / total) * 100)}% filtrlandi`;
                        })()}
                      </strong>
                    </div>
                    <div className="admin-stats-metric">
                      <span>Lead konversiyasi</span>
                      <strong style={{ color: "#248a3d" }}>
                        {(() => {
                          const filtered = messages.filter((m) => m.filtered_as_ad).length;
                          const leads = messages.filter((m) => m.processed_as_lead).length;
                          const total = filtered + leads;
                          if (total === 0) return "—";
                          return `${Math.round((leads / total) * 100)}%`;
                        })()}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Response rate & engagement */}
              {messages.length > 0 && (
                <div className="admin-stats-extra" style={{ marginTop: 14 }}>
                  <div className="admin-stats-section">
                    <div className="admin-stats-section-title">
                      <MessageSquareText size={15} />
                      <span>Xabar almashinuvi</span>
                    </div>
                    <div className="admin-stats-metrics">
                      <div className="admin-stats-metric">
                        <span>Jami xabarlar</span>
                        <strong>{messages.length}</strong>
                      </div>
                      <div className="admin-stats-metric">
                        <span>Javob olish foizi</span>
                        <strong style={{ color: "#248a3d" }}>
                          {(() => {
                            const sent = messages.filter((m) => m.sender_name === "Me").length;
                            const received = messages.filter((m) => m.sender_name !== "Me").length;
                            if (sent === 0) return "0%";
                            const rate = Math.round((received / sent) * 100);
                            return `${rate > 100 ? 100 : rate}%`;
                          })()}
                        </strong>
                      </div>
                      <div className="admin-stats-metric">
                        <span>Suhbatlar soni</span>
                        <strong>{conversations.length}</strong>
                      </div>
                      <div className="admin-stats-metric">
                        <span>O'rtacha xabar/suhbat</span>
                        <strong>
                          {conversations.length > 0
                            ? Math.round(messages.length / conversations.length)
                            : 0}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Keywords by group */}
              {keywords.length > 0 && (
                <div className="admin-stats-extra">
                  <div className="admin-stats-section">
                    <div className="admin-stats-section-title">
                      <Hash size={15} />
                      <span>Kalit so'zlar guruhlar bo'yicha</span>
                    </div>
                    <div className="admin-stats-bars">
                      {KEYWORD_GROUPS.filter((g) => g.key !== "").map((g) => {
                        const count = keywords.filter((k) => k.group === g.key).length;
                        const pct = keywords.length > 0 ? (count / keywords.length) * 100 : 0;
                        const color = KEYWORD_GROUP_COLORS[g.key] || "#6d685f";
                        return (
                          <div className="admin-stats-bar-row" key={g.key}>
                            <div className="admin-stats-bar-label">
                              <g.icon size={13} style={{ color }} />
                              <span>{g.label}</span>
                            </div>
                            <div className="admin-stats-bar-track">
                              <div
                                className="admin-stats-bar-fill"
                                style={{ width: `${pct}%`, background: color }}
                              />
                            </div>
                            <span className="admin-stats-bar-value">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Lead stats */}
              {messages.filter((m) => m.processed_as_lead).length > 0 && (
                <div className="admin-stats-extra">
                  <div className="admin-stats-section">
                    <div className="admin-stats-section-title">
                      <TrendingUp size={15} />
                      <span>Lead konversiyasi</span>
                    </div>
                    <div className="admin-stats-metrics">
                      <div className="admin-stats-metric">
                        <span>Lead sifatida belgilangan</span>
                        <strong style={{ color: "#0071e3" }}>
                          {messages.filter((m) => m.processed_as_lead).length}
                        </strong>
                      </div>
                      <div className="admin-stats-metric">
                        <span>Lead konversiya stavkasi</span>
                        <strong>
                          {messages.length > 0
                            ? `${Math.round((messages.filter((m) => m.processed_as_lead).length / messages.length) * 100)}%`
                            : "0%"}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Botni sozlash Tab */}
          {adminTab === "telegram" && (
            <div className="panel admin-tab-content">
              <div className="panel-header">
                <div>
                  <h2>🤖 Botni sozlash</h2>
                  <p>Bot token, nomi, tavsifi, start xabari va boshqa sozlamalar</p>
                </div>
                <button className="icon-button" title="Yana yangilash" onClick={() => void refresh()} disabled={isRefreshing}>
                  <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
                </button>
              </div>

              {/* ── Telegram Connection Status ── */}
              <div className="bot-settings-section">
                <div className="bot-settings-section-title">
                  <Bot size={16} />
                  <span>Telegram ulanish</span>
                </div>
                <div className="bot-settings-subsection">
                  {tgConfig && (
                    <div className="bot-settings-status">
                      <div className={`bot-settings-status-dot ${tgConfig.bot_token_configured ? "ok" : "no"}`} />
                      <span>
                        <strong>Bot token:</strong>{' '}
                        {tgConfig.bot_token_configured ? tgConfig.bot_token_preview : "Sozlanmagan"}
                      </span>
                    </div>
                  )}

                  <div className="bot-settings-field">
                    <label>
                      <KeyRound size={14} />
                      <span>Bot token</span>
                    </label>
                    <div className="tg-config-input-row">
                      <input
                        type="password"
                        value={botToken}
                        onChange={(e) => { setBotToken(e.target.value); setTestResult(null); }}
                        placeholder={tgConfig?.bot_token_configured ? "Yangi token yoki bo'sh qoldiring" : "123456:ABCdef..."}
                        name="tg_bot_token"
                      />
                      <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="tg-config-help-btn" title="BotFather orqali token olish">
                        <ExternalLink size={14} />
                      </a>
                    </div>
                  </div>
                  <div className="bot-settings-field">
                    <label>
                      <Fingerprint size={14} />
                      <span>Webhook secret</span>
                    </label>
                    <input type="text" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)}
                      placeholder={tgConfig?.webhook_secret_configured ? "Yangi secret yoki bo'sh qoldiring" : "Secret kalit"}
                      name="tg_webhook_secret" />
                  </div>
                  <div className="bot-settings-field">
                    <label>
                      <Smartphone size={14} />
                      <span>Owner user ID</span>
                    </label>
                    <input type="text" value={ownerUserId} onChange={(e) => setOwnerUserId(e.target.value)}
                      placeholder={tgConfig?.owner_user_id_configured ? "Yangi ID yoki bo'sh qoldiring" : "123456789"}
                      name="tg_owner_id" />
                    <span className="bot-settings-hint">Botga /id yozib oling. Lead topilganda sizga xabar keladi</span>
                  </div>

                  {/* Test result */}
                  {testResult && (
                    <div className={`tg-config-test-result ${testResult.success ? "success" : "error"}`}>
                      <div className="tg-config-test-icon">
                        {testResult.success ? <CheckCircle2 size={18} /> : <Ban size={18} />}
                      </div>
                      <div className="tg-config-test-body">
                        <strong>{testResult.success ? "Ulanish muvaffaqiyatli!" : "Ulanishda xatolik"}</strong>
                        <span>{testResult.message}</span>
                        {testResult.bot_username && <span className="tg-config-test-bot">Bot: @{testResult.bot_username}</span>}
                      </div>
                    </div>
                  )}

                  <div className="bot-settings-actions">
                    <button className="bot-settings-btn-outline" onClick={() => void handleTestTelegramConfig()}
                      disabled={testingConfig || !tgConfig?.bot_token_configured}>
                      {testingConfig ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}
                      {testingConfig ? "Tekshirilmoqda..." : "Tokenni tekshirish"}
                    </button>
                    <button className="bot-settings-btn" onClick={() => void handleSaveTelegramConfig()}
                      disabled={savingConfig || (!botToken && !webhookSecret && !ownerUserId)}>
                      {savingConfig ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
                      {savingConfig ? "Saqlanmoqda..." : "Ulanishni saqlash"}
                    </button>
                  </div>
                </div>
              </div>

              {/* ── Bot Nom va Tavsif ── */}
              <div className="bot-settings-section">
                <div className="bot-settings-section-title">
                  <Settings2 size={16} />
                  <span>Bot nomi va tavsifi</span>
                </div>
                <div className="bot-settings-subsection">
                  <div className="bot-settings-field">
                    <label>
                      <Bot size={14} />
                      <span>Bot nomi (first name)</span>
                    </label>
                    <input type="text" value={botName}
                      onChange={(e) => setBotName(e.target.value)}
                      placeholder={botSettings?.bot_name || "Yourlance CRM Bot"}
                      name="bot_name" />
                    <span className="bot-settings-hint">Botning asosiy nomi. @BotFather orqali ham o'zgartirish mumkin</span>
                  </div>
                  <div className="bot-settings-field">
                    <label>
                      <MessageSquareText size={14} />
                      <span>Bot tavsifi (description)</span>
                    </label>
                    <textarea className="bot-settings-textarea" value={botDescription}
                      onChange={(e) => setBotDescription(e.target.value)}
                      placeholder="Foydalanuvchi botni ochganda ko'rinadigan matn"
                      rows={3} name="bot_description" />
                    <span className="bot-settings-hint">Foydalanuvchi bot bilan suhbatni boshlaganda ko'rinadi (BotFather'dagi description)</span>
                  </div>
                  <div className="bot-settings-field">
                    <label>
                      <Fingerprint size={14} />
                      <span>Qisqa tavsif (short description)</span>
                    </label>
                    <input type="text" value={botShortDescription}
                      onChange={(e) => setBotShortDescription(e.target.value)}
                      placeholder="CRM ga ulanish uchun bot"
                      name="bot_short_desc" />
                    <span className="bot-settings-hint">Bot profili ostida ko'rinadigan qisqa matn</span>
                  </div>
                  <div className="bot-settings-field">
                    <label>
                      <ExternalLink size={14} />
                      <span>Bot link (username)</span>
                    </label>
                    <div className="tg-config-input-row">
                      <span className="tg-config-prefix">@</span>
                      <input type="text" value={botUsername}
                        onChange={(e) => setBotUsername(e.target.value.replace(/^@/, ''))}
                        placeholder={tgConfig?.bot_username || "yourlance_bot"}
                        name="tg_bot_username" />
                    </div>
                    {botUsername && (
                      <span className="bot-settings-link-preview">
                        🔗 <a href={`https://t.me/${botUsername}`} target="_blank" rel="noreferrer">t.me/{botUsername}</a>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Start xabari ── */}
              <div className="bot-settings-section">
                <div className="bot-settings-section-title">
                  <MessageSquareText size={16} />
                  <span>/start komandasi — welcome xabar</span>
                </div>
                <div className="bot-settings-subsection">
                  <div className="bot-settings-field">
                    <textarea className="bot-settings-start-msg" value={botStartMessage}
                      onChange={(e) => setBotStartMessage(e.target.value)}
                      placeholder="👋 Xush kelibsiz!..." rows={8} name="bot_start_message" />
                    <div className="bot-settings-vars">
                      <span>O'zgaruvchilar:</span>
                      <code>{'{user_id}'}</code>
                      <code>{'{username}'}</code>
                      <code>{'{bot_link}'}</code>
                      <code>{'{crm_url}'}</code>
                    </div>
                    <span className="bot-settings-hint">Botga /start bosgan foydalanuvchilarga yuboriladigan xabar. Bo'sh qoldirilsa standart xabar ishlatiladi</span>
                  </div>
                </div>
              </div>

              {/* ── Bot komandalari ── */}
              <div className="bot-settings-section">
                <div className="bot-settings-section-title">
                  <Terminal size={16} />
                  <span>Bot komandalari</span>
                </div>
                <div className="bot-settings-subsection">
                  <div className="bot-settings-field">
                    <textarea className="bot-settings-commands-json" value={botCommands}
                      onChange={(e) => setBotCommands(e.target.value)}
                      placeholder={'[{"command":"start","description":"Bosh sahifa"}]'}
                      rows={5} name="bot_commands" />
                    <span className="bot-settings-hint">
                      JSON format: command:start description:Bosh sahifa; command:help description:Yordam
                    </span>
                  </div>
                </div>
              </div>

              {/* Save bot settings button */}
              <div className="bot-settings-section">
                <div className="bot-settings-actions" style={{ justifyContent: 'flex-end', marginTop: 0 }}>
                  <button className="bot-settings-btn-primary" onClick={() => void handleSaveBotSettings()}
                    disabled={savingBotSettings}>
                    {savingBotSettings ? <LoaderCircle size={16} className="spin" /> : <Save size={16} />}
                    {savingBotSettings ? "Saqlanmoqda..." : "Bot sozlamalarini saqlash va Telegram API ga yuborish"}
                  </button>
                </div>
                <p className="bot-settings-note">
                  <Lightbulb size={14} />
                  Bot nomi, tavsifi va komandalar Telegram API orqali avtomatik yangilanadi.
                  Token, webhook va owner ID sozlamalari saqlanadi va qayta yuklanganda saqlanib qoladi.
                </p>
              </div>

              {/* Integration guide */}
              <div className="tg-config-guide">
                <div className="tg-config-guide-header">
                  <KeyRound size={16} />
                  <strong>Botni qanday ulash mumkin?</strong>
                </div>
                <ol className="tg-config-guide-steps">
                  <li><strong>Bot yaratish:</strong> @BotFather ga yozing va <code>/newbot</code> buyrug'ini yuboring</li>
                  <li><strong>Token olish:</strong> BotFather sizga token beradi — yuqoridagi maydonga joylang va saqlang</li>
                  <li><strong>Tokenni tekshirish:</strong> "Tokenni tekshirish" tugmasi orqali bot ishlashini sinab ko'ring</li>
                  <li><strong>Bot nomini sozlash:</strong> "Bot nomi va tavsifi" bo'limida botnigiz nomini o'zgartiring</li>
                  <li><strong>Start xabari:</strong> /start bosgan foydalanuvchilarga qanday xabar ketishini sozlang</li>
                  <li><strong>Owner ID:</strong> Botga /id yozib Telegram ID ingizni oling — lead topilganda sizga xabar boradi</li>
                </ol>
              </div>
            </div>
          )}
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
          <aside className="chat-list-panel">              <label className="chat-search">
                <Search size={16} />
                <input
                  value={chatSearch}
                  onChange={(event) => setChatSearch(event.target.value)}
                  placeholder="Chat qidirish"
                  name="chat_search"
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
                    name="reply_message"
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

function renderKeywordGroup(
  keywords: Keyword[],
  groupKey: string,
  groupLabel: string,
  color: string,
  orderNumber: number,
  onDelete: (id: string) => void,
  onGroupChange: (id: string, group: string | null) => void,
  editingId: string | null,
  setEditingId: (id: string | null) => void
) {
  const items = keywords.filter((k) => (k.group || "") === groupKey);
  if (!items.length) return null;

  const GroupIcon = KEYWORD_GROUPS.find((g) => g.key === groupKey)?.icon ?? Hash;

  return (
    <div className="kw-section">
      <div className="kw-section-header">
        <span className="kw-order-num" style={{ background: color === '#6d685f' ? '#f1ece3' : color, color: color === '#6d685f' ? '#6d685f' : '#ffffff' }}>{orderNumber}</span>
        <GroupIcon size={14} style={{ color }} />
        <strong style={{ color }}>{groupLabel}</strong>
        <span className="kw-section-count">{items.length}</span>
      </div>
      <div className="keyword-list">
        {items.map((keyword) => (
          <div className="kw-chip-wrapper" key={keyword.id}>
            <span
              className="keyword-chip kw-chip-colored"
              style={{ borderLeftColor: KEYWORD_GROUP_COLORS[keyword.group ?? ""] || "transparent" }}
            >
              <Hash size={11} />
              {keyword.phrase}
              <button
                className="kw-chip-group-btn"
                title="Guruhni o'zgartirish"
                onClick={() => setEditingId(editingId === keyword.id ? null : keyword.id)}
              >
                <Pencil size={11} />
              </button>
              <button className="kw-chip-delete" title="O'chirish" onClick={() => void onDelete(keyword.id)}>
                <Trash2 size={13} />
              </button>
            </span>
            {editingId === keyword.id && (
              <>
                <div className="status-backdrop" onClick={() => setEditingId(null)} />
                <div className="kw-group-popup">
                  <div className="kw-group-popup-header">
                    <strong>Guruhni o'zgartirish</strong>
                    <small>{keyword.phrase}</small>
                  </div>
                  <div className="kw-group-popup-options">
                    {KEYWORD_GROUPS.map((g) => {
                      const GIcon = g.icon;
                      const isActive = (keyword.group || "") === g.key;
                      return (
                        <button
                          key={g.key}
                          className={`kw-group-option ${isActive ? "active" : ""}`}
                          onClick={() => {
                            void onGroupChange(keyword.id, g.key || null);
                            setEditingId(null);
                          }}
                        >
                          <GIcon size={15} style={{ color: KEYWORD_GROUP_COLORS[g.key] || "#6d685f" }} />
                          <span>
                            <strong>{g.label}</strong>
                            <small>{isActive ? "Hozirgi guruh" : g.key ? `${g.key} guruhiga o'tkazish` : "Guruhdan chiqarish"}</small>
                          </span>
                          {isActive && <span className="kw-check">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function getErrorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : "Kutilmagan xato yuz berdi";
}
