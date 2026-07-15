import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  AtSign,
  BadgeDollarSign,
  Bell,
  BellOff,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Globe,
  Hash,
  Inbox,
  Mail,
  MailCheck,
  MessageCircle,
  MessageSquareText,
  Palette,
  Pencil,
  Phone,
  Save,
  Search,
  Send,
  Sparkles,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  UserRound,
  X,
  Zap
} from "lucide-react";
import { useMemo, useState } from "react";

import { clearLeadReminder, setLeadReminder, updateLead, updateLeadStatus } from "../lib/api";
import type { Keyword, Lead } from "../lib/types";

type Props = {
  leads: Lead[];
  keywords: Keyword[];
  onLeadUpdated?: () => void;
};

type SourceTypeFilter = "all" | "incoming" | "outreach";

const SORT_OPTIONS = [
  { value: "score", label: "Skor" },
  { value: "detected_at", label: "Vaqti" },
  { value: "sender_name", label: "Ism" },
  { value: "status", label: "Status" },
  { value: "matched_keyword", label: "Keyword" }
] as const;

const STATUS_FILTERS = [
  { value: "", label: "Barcha" },
  { value: "new", label: "Yangi" },
  { value: "contacted", label: "Kontakt qilindi" },
  { value: "qualified", label: "Saralangan" },
  { value: "won", label: "Kelishilgan" },
  { value: "lost", label: "Yo'qotilgan" }
] as const;

const SOURCE_TABS: { key: SourceTypeFilter; label: string; icon: typeof Inbox }[] = [
  { key: "all", label: "Barcha", icon: Inbox },
  { key: "incoming", label: "Mijoz yozgan", icon: Mail },
  { key: "outreach", label: "Reklama yuborilgan", icon: MailCheck },
];

const KEYWORD_GROUP_COLORS: Record<string, string> = {
  dizayn: "#af52de",
  dasturlash: "#1967d2",
  marketing: "#b06000",
};

const GROUP_TABS = [
  { key: "", label: "Barcha", icon: Inbox, color: "#6d685f" },
  { key: "dizayn", label: "Dizayn", icon: Palette, color: "#af52de" },
  { key: "dasturlash", label: "Dasturlash", icon: Terminal, color: "#1967d2" },
  { key: "marketing", label: "Marketing", icon: TrendingUp, color: "#b06000" },
];

// ── Scoring ──

function computeLeadScore(lead: Lead) {
  let score = 0;
  const budget = Number(lead.estimated_budget || 0);
  if (budget >= 500) score += 35;
  else if (budget >= 200) score += 25;
  else if (budget >= 50) score += 15;
  else score += 5;

  const hoursOld = (Date.now() - new Date(lead.detected_at).getTime()) / (1000 * 60 * 60);
  if (hoursOld < 24) score += 30;
  else if (hoursOld < 72) score += 15;
  else score += 5;

  if (lead.status === "new") score += 5;
  else if (lead.status === "contacted") score += 15;
  else if (lead.status === "qualified") score += 25;

  if (lead.matched_keyword.length > 10) score += 5;

  return Math.min(100, score);
}

function getScoreLevel(score: number) {
  if (score >= 70) return "high";
  if (score >= 40) return "medium";
  return "low";
}

export function LeadInbox({ leads, keywords, onLeadUpdated }: Props) {
  const keywordGroupMap = useMemo(() => {
    function detectGroup(phrase: string): string | null {
      const kw = phrase.toLowerCase();
      if (/dizayn|logo|logotip|brend|banner/.test(kw)) return "dizayn";
      if (/sayt|bot|backend|dastur|kod|telegram bot/.test(kw)) return "dasturlash";
      if (/smm|target|reklama|marketing/.test(kw)) return "marketing";
      return null;
    }
    const map = new Map<string, string>();
    for (const kw of keywords) {
      map.set(kw.phrase, kw.group ?? detectGroup(kw.phrase) ?? "");
    }
    return map;
  }, [keywords]);

  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [keywordFilter, setKeywordFilter] = useState("");
  const [sortBy, setSortBy] = useState("score");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [sourceType, setSourceType] = useState<SourceTypeFilter>("all");
  const [keywordGroup, setKeywordGroup] = useState("");
  const [changingStatus, setChangingStatus] = useState<string | null>(null);
  const [error, setLocalError] = useState("");
  const [expandedLead, setExpandedLead] = useState<string | null>(null);
  const [editingLead, setEditingLead] = useState<string | null>(null);
  const [editBudget, setEditBudget] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Reminder state
  const [showReminderPicker, setShowReminderPicker] = useState<string | null>(null);
  const [reminderDate, setReminderDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");

  // Only show non-lost/won leads with reminders due
  const [showRemindersOnly, setShowRemindersOnly] = useState(false);

  function startEditing(lead: Lead) {
    setEditingLead(lead.id);
    setEditBudget(lead.estimated_budget ?? "");
    setEditPhone(lead.phone ?? "");
    setEditEmail(lead.email ?? "");
    setEditNotes(lead.notes ?? "");
  }

  function cancelEditing() {
    setEditingLead(null);
    setEditBudget("");
    setEditPhone("");
    setEditEmail("");
    setEditNotes("");
  }

  async function saveEditing(leadId: string) {
    setSaving(true);
    setLocalError("");
    try {
      const data: { estimated_budget?: number | null; phone?: string | null; email?: string | null; notes?: string | null } = {};
      if (editBudget.trim()) data.estimated_budget = Number(editBudget.trim());
      else data.estimated_budget = null;
      data.phone = editPhone.trim() || null;
      data.email = editEmail.trim() || null;
      data.notes = editNotes.trim() || null;
      await updateLead(leadId, data);
      cancelEditing();
      onLeadUpdated?.();
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "Saqlab bo'lmadi");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(leadId: string, newStatus: string) {
    setChangingStatus(leadId);
    setLocalError("");
    try {
      await updateLeadStatus(leadId, newStatus);
      onLeadUpdated?.();
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "Statusni o'zgartirib bo'lmadi");
    } finally {
      setChangingStatus(null);
    }
  }

  async function handleSetReminder(leadId: string) {
    if (!reminderDate) return;
    try {
      setLocalError("");
      const reminderAt = `${reminderDate}T${reminderTime || "09:00"}:00`;
      await setLeadReminder(leadId, reminderAt);
      setShowReminderPicker(null);
      setReminderDate("");
      setReminderTime("");
      onLeadUpdated?.();
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "Reminder belgilanmadi");
    }
  }

  async function handleClearReminder(leadId: string) {
    try {
      setLocalError("");
      await clearLeadReminder(leadId);
      onLeadUpdated?.();
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "Reminder o'chirilmadi");
    }
  }

  const uniqueKeywords = useMemo(
    () => [...new Set(leads.map((lead) => lead.matched_keyword))].sort(),
    [leads]
  );

  // Scored + filtered leads
  const filteredLeads = useMemo(() => {
    let result = leads
      .map((lead) => ({ ...lead, _score: computeLeadScore(lead) }));

    if (showRemindersOnly) {
      result = result.filter((lead) => lead.reminder_at);
    }

    if (sourceType !== "all") {
      result = result.filter((lead) => lead.source_type === sourceType);
    }

    if (keywordGroup) {
      result = result.filter((lead) => {
        const group = keywordGroupMap.get(lead.matched_keyword);
        return group === keywordGroup;
      });
    }

    if (statusFilter) {
      result = result.filter((lead) => lead.status === statusFilter);
    }

    if (keywordFilter) {
      result = result.filter((lead) => lead.matched_keyword === keywordFilter);
    }

    if (searchText.trim()) {
      const query = searchText.trim().toLowerCase();
      result = result.filter(
        (lead) =>
          lead.sender_name.toLowerCase().includes(query) ||
          (lead.sender_username ?? "").toLowerCase().includes(query) ||
          lead.message_text.toLowerCase().includes(query) ||
          lead.matched_keyword.toLowerCase().includes(query)
      );
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case "score":
          cmp = (a._score || 0) - (b._score || 0);
          break;
        case "sender_name":
          cmp = a.sender_name.localeCompare(b.sender_name);
          break;
        case "status":
          cmp = a.status.localeCompare(b.status);
          break;
        case "matched_keyword":
          cmp = a.matched_keyword.localeCompare(b.matched_keyword);
          break;
        case "detected_at":
        default:
          cmp = new Date(a.detected_at).getTime() - new Date(b.detected_at).getTime();
          break;
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    return result;
  }, [leads, showRemindersOnly, keywordGroup, keywordGroupMap, statusFilter, keywordFilter, searchText, sortBy, sortOrder, sourceType]);

  const toggleSortOrder = () => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));

  const hasActiveFilters = statusFilter || keywordFilter || searchText.trim() || sourceType !== "all" || keywordGroup !== "" || showRemindersOnly;
  const activeCount = filteredLeads.length;
  const incomingCount = leads.filter((l) => l.source_type === "incoming").length;
  const outreachCount = leads.filter((l) => l.source_type === "outreach").length;
  const reminderCount = leads.filter((l) => l.reminder_at).length;

  function getReminderInfo(lead: Lead) {
    if (!lead.reminder_at) return null;
    const reminderTime = new Date(lead.reminder_at);
    const now = Date.now();
    const diff = reminderTime.getTime() - now;
    const isOverdue = diff < 0;
    const hoursLeft = Math.round(Math.abs(diff) / (1000 * 60 * 60));
    return { reminderTime, isOverdue, hoursLeft };
  }

  return (
    <section className="panel lead-panel">
      <div className="panel-header">
        <div>
          <h2>Tushayotgan leadlar</h2>
          <p>Mijozlardan kelgan murojaatlar ({activeCount} ta)</p>
        </div>
        <div className="panel-header-actions" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {reminderCount > 0 && (
            <button
              className={`board-card-action-btn ${showRemindersOnly ? "active" : ""}`}
              onClick={() => setShowRemindersOnly(!showRemindersOnly)}
              title="Reminderlar"
              style={showRemindersOnly ? { background: "rgba(0,113,227,0.1)", color: "#0071e3" } : {}}
            >
              <Bell size={14} />
              {reminderCount}
            </button>
          )}
        </div>
      </div>

      <div className="source-tabs">
        {SOURCE_TABS.map((tab) => {
          const Icon = tab.icon;
          const count = tab.key === "all" ? leads.length : tab.key === "incoming" ? incomingCount : outreachCount;
          return (
            <button
              key={tab.key}
              className={`source-tab ${sourceType === tab.key ? "active" : ""}`}
              onClick={() => setSourceType(tab.key)}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
              <span className="source-tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="source-tabs kw-group-tabs">
        {GROUP_TABS
          .filter((tab) => {
            if (tab.key === "") return true;
            return leads.filter((lead) => keywordGroupMap.get(lead.matched_keyword) === tab.key).length > 0;
          })
          .map((tab) => {
          const Icon = tab.icon;
          const count = tab.key
            ? leads.filter((lead) => keywordGroupMap.get(lead.matched_keyword) === tab.key).length
            : leads.length;
          return (
            <button
              key={tab.key}
              className={`source-tab ${keywordGroup === tab.key ? "active" : ""}`}
              onClick={() => setKeywordGroup(keywordGroup === tab.key ? "" : tab.key)}
              style={keywordGroup === tab.key ? { borderColor: tab.color, background: `${tab.color}12` } : {}}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              <span className="source-tab-count" style={keywordGroup === tab.key ? { background: tab.color, color: "#fff" } : {}}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="lead-filter-bar">
        <div className="lead-filter-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Ism, xabar yoki keyword bo'yicha"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            name="lead_search"
          />
          {searchText && (
            <button className="filter-clear" onClick={() => setSearchText("")}>
              <X size={16} />
            </button>
          )}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="lead-filter-select"
          name="status_filter"
        >
          {STATUS_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          value={keywordFilter}
          onChange={(e) => setKeywordFilter(e.target.value)}
          className="lead-filter-select"
          name="keyword_filter"
        >
          <option value="">Barcha keyword'lar</option>
          {uniqueKeywords.map((kw) => (
            <option key={kw} value={kw}>{kw}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="lead-filter-select"
          name="sort_by"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <button className="icon-button sort-order-btn" onClick={toggleSortOrder} title={sortOrder === "asc" ? "O'sish" : "Kamayish"}>
          {sortOrder === "asc" ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
        </button>
        {hasActiveFilters && (
          <button
            className="filter-reset"
            onClick={() => {
              setSearchText(""); setStatusFilter(""); setKeywordFilter("");
              setSortBy("score"); setSortOrder("desc");
              setSourceType("all"); setKeywordGroup(""); setShowRemindersOnly(false);
            }}
          >
            <X size={14} />
            Filterni tozalash
          </button>
        )}
      </div>

      {error && <div className="error-banner" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="lead-list">
        {!filteredLeads.length && (
          <div className="empty-state empty-state-tall">
            <strong>{hasActiveFilters ? "Hech narsa topilmadi" : "Hozircha lead yo'q"}</strong>
            <span>{hasActiveFilters ? "Filter sozlamalarini o'zgartirib ko'ring." : "Telegram worker yoqilganda keywordga mos xabarlar shu yerga tushadi."}</span>
          </div>
        )}
        {filteredLeads.map((lead) => {
          const isExpanded = expandedLead === lead.id;
          const leadGroup = keywordGroupMap.get(lead.matched_keyword);
          const leadColor = leadGroup ? KEYWORD_GROUP_COLORS[leadGroup] : undefined;
          const score = lead._score || 0;
          const scoreLevel = getScoreLevel(score);
          const reminderInfo = getReminderInfo(lead);

          return (
            <article className="lead-card" key={lead.id} style={leadColor ? { borderLeft: `3px solid ${leadColor}` } : undefined}>
              {/* Reminder banner */}
              {reminderInfo && (
                <div
                  className={`lead-reminder-banner ${reminderInfo.isOverdue ? "overdue" : ""}`}
                  onClick={() => handleClearReminder(lead.id)}
                  title="Reminderni o'chirish"
                >
                  <Bell size={12} />
                  <span>
                    {reminderInfo.isOverdue
                      ? `Muddati o'tgan! ${reminderInfo.hoursLeft}h oldin`
                      : `${reminderInfo.hoursLeft}h dan keyin`}
                  </span>
                  <BellOff size={12} />
                </div>
              )}

              {/* Card header: sender + badges + score */}
              <div className="lead-card-header">
                <div className="lead-sender">
                  <div className="lead-avatar">
                    {lead.sender_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="lead-sender-info">
                    <strong>{lead.sender_name}</strong>
                    <span className="lead-group-name">{lead.source_chat_title}</span>
                  </div>
                </div>
                <div className="lead-badges">
                  <div className="lead-score-header">
                    <span className={`lead-score-badge ${scoreLevel}`}>
                      <Zap size={11} />
                      {score}
                    </span>
                  </div>
                  <SourceBadge sourceType={lead.source_type} />
                  <StatusChanger
                    currentStatus={lead.status}
                    isChanging={changingStatus === lead.id}
                    onChange={(newStatus) => void handleStatusChange(lead.id, newStatus)}
                  />
                </div>
              </div>

              <div className="lead-topic-row">
                <div className="lead-topic">
                  <mark>{lead.matched_keyword}</mark>
                  <span className="lead-topic-label">Xizmat turi</span>
                </div>
                {lead.sender_username && (
                  <span className="lead-username-tag">@{lead.sender_username}</span>
                )}
              </div>

              <div className="lead-message">
                <p>{lead.message_text}</p>
              </div>

              {/* Expanded details */}
              {isExpanded && (
                <div className="lead-details">
                  {editingLead === lead.id ? (
                    <div className="lead-edit-form">
                      <div className="lead-edit-row">
                        <div className="lead-edit-field">
                          <label><BadgeDollarSign size={14} /> Byudjet</label>
                          <div className="lead-edit-budget-input">
                            <span className="lead-edit-currency">$</span>
                            <input type="number" min="0" step="0.01" placeholder="Masalan: 500" value={editBudget}
                              onChange={(e) => setEditBudget(e.target.value)} className="lead-edit-input" name="edit_budget" />
                          </div>
                        </div>
                        <div className="lead-edit-field">
                          <label><Phone size={14} /> Telefon</label>
                          <input type="tel" maxLength={32} placeholder="+998901234567" value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)} className="lead-edit-input" name="edit_phone" />
                        </div>
                      </div>
                      <div className="lead-edit-row">
                        <div className="lead-edit-field">
                          <label><Mail size={14} /> Email</label>
                          <input type="email" maxLength={255} placeholder="user@example.com" value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)} className="lead-edit-input" name="edit_email" />
                        </div>
                        <div className="lead-edit-field">
                          <label><MessageSquareText size={14} /> Izoh</label>
                          <input type="text" maxLength={2000} placeholder="Mijoz haqida eslatma..." value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)} className="lead-edit-input" name="edit_notes" />
                        </div>
                      </div>
                      <div className="lead-edit-actions">
                        <button className="lead-edit-cancel" onClick={cancelEditing} disabled={saving}>Bekor qilish</button>
                        <button className="lead-edit-save" onClick={() => void saveEditing(lead.id)} disabled={saving}>
                          <Save size={15} /> {saving ? "Saqlanmoqda..." : "Saqlash"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="lead-detail-row">
                        <span><UserRound size={14} /> To'liq ism: <strong>{lead.sender_name}</strong></span>
                        <span><AtSign size={14} /> Username: <strong>{lead.sender_username ? `@${lead.sender_username}` : "yo'q"}</strong></span>
                      </div>
                      <div className="lead-detail-row">
                        <span><Globe size={14} /> Guruh: <strong>{lead.source_chat_title}</strong></span>
                        <span><MessageCircle size={14} /> Mavzu: <strong>{makeSubject(lead.message_text, lead.matched_keyword)}</strong></span>
                      </div>
                      {(lead.phone || lead.email) && (
                        <div className="lead-contact-row">
                          {lead.phone && <span className="lead-contact-item"><Phone size={13} /> {lead.phone}</span>}
                          {lead.email && <span className="lead-contact-item"><Mail size={13} /> {lead.email}</span>}
                        </div>
                      )}
                      {lead.estimated_budget && (
                        <div className="lead-detail-info">
                          <strong className="lead-detail-budget">Byudjet: ${String(lead.estimated_budget)}</strong>
                        </div>
                      )}
                      {lead.notes && (
                        <div className="lead-detail-info lead-detail-notes">
                          <span>Izoh:</span>
                          <p>{lead.notes}</p>
                        </div>
                      )}
                      {lead.source_url && (
                        <a href={lead.source_url} target="_blank" rel="noreferrer" className="lead-source-link">
                          <ExternalLink size={14} /> Xabarni Telegram'da ochish
                        </a>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Edit button */}
              {isExpanded && editingLead !== lead.id && (
                <div className="lead-edit-trigger">
                  <button className="lead-edit-btn" onClick={() => startEditing(lead)}>
                    <Pencil size={14} />
                    {lead.estimated_budget || lead.phone || lead.email || lead.notes ? "Tahrirlash" : "Ma'lumot qo'shish"}
                  </button>
                </div>
              )}

              {/* Footer with reminder */}
              <div className="lead-card-footer">
                <div className="lead-time">
                  <span>{new Date(lead.detected_at).toLocaleString()}</span>
                  {/* Score breakdown */}
                  <span className="lead-score-hint">
                    <Sparkles size={10} />
                    {getScoreBreakdownText(lead)}
                  </span>
                </div>
                <div className="lead-card-actions">
                  {showReminderPicker === lead.id ? (
                    <div className="lead-reminder-form">
                      <input type="date" value={reminderDate}
                        onChange={(e) => setReminderDate(e.target.value)}
                        className="lead-reminder-input" name="reminder_date" />
                      <input type="time" value={reminderTime}
                        onChange={(e) => setReminderTime(e.target.value)}
                        className="lead-reminder-input lead-reminder-time" name="reminder_time" />
                      <button className="lead-reminder-set" onClick={() => void handleSetReminder(lead.id)}
                        disabled={!reminderDate}>
                        <Bell size={12} /> Set
                      </button>
                      <button className="lead-reminder-cancel" onClick={() => setShowReminderPicker(null)}>
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <button className="lead-reminder-btn"
                      onClick={() => setShowReminderPicker(lead.id)}
                      title="Reminder belgilash">
                      <AlarmClock size={14} />
                    </button>
                  )}
                  <button className="lead-expand-btn"
                    onClick={() => setExpandedLead(isExpanded ? null : lead.id)}>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    {isExpanded ? "Yig'ish" : "Batafsil"}
                  </button>
                  <button className="lead-reply-btn">
                    <Send size={16} /> Javob
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function getScoreBreakdownText(lead: Lead) {
  const parts: string[] = [];
  const budget = Number(lead.estimated_budget || 0);
  if (budget >= 200) parts.push("budget");
  const hoursOld = (Date.now() - new Date(lead.detected_at).getTime()) / (1000 * 60 * 60);
  if (hoursOld < 24) parts.push("yangi");
  else if (hoursOld < 72) parts.push("2-3 kun");
  if (lead.status === "contacted" || lead.status === "qualified") parts.push(lead.status);
  return parts.join(" · ") || "standart";
}

const STATUS_WORKFLOW: Record<string, { next: string[]; label: string; icon: typeof CheckCheck }> = {
  new: { next: ["contacted", "lost"], label: "Yangi", icon: CheckCheck },
  contacted: { next: ["qualified", "lost"], label: "Kontakt", icon: MessageCircle },
  qualified: { next: ["won", "lost"], label: "Saralangan", icon: ThumbsUp },
  won: { next: [], label: "Yopilgan", icon: ThumbsUp },
  lost: { next: ["new"], label: "Yo'qotilgan", icon: ThumbsDown },
};

function StatusChanger({ currentStatus, isChanging, onChange }: {
  currentStatus: string; isChanging: boolean; onChange: (status: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const statusInfo = STATUS_WORKFLOW[currentStatus] ?? { next: [], label: currentStatus, icon: CheckCheck };
  const nextStatuses = statusInfo.next;
  const StatusIcon = statusInfo.icon;
  if (isChanging) return <span className="status-badge badge-updating">...</span>;
  if (!nextStatuses.length) return <span className={`status-badge ${STATUS_CLASSES[currentStatus] ?? ""}`}>{statusInfo.label}</span>;
  return (
    <div className="status-changer">
      <button className={`status-badge status-clickable ${STATUS_CLASSES[currentStatus] ?? ""}`}
        onClick={() => setIsOpen(!isOpen)} title="Statusni o'zgartirish">
        <StatusIcon size={12} /> {statusInfo.label}
      </button>
      {isOpen && (
        <>
          <div className="status-backdrop" onClick={() => setIsOpen(false)} />
          <div className="status-popup">
            <div className="status-popup-header">
              <strong>Statusni o'zgartirish</strong>
              <small>{currentStatus === "new" ? "Yangi lead" : statusInfo.label}</small>
            </div>
            <div className="status-popup-actions">
              {nextStatuses.map((nextStatus) => {
                const nextInfo = STATUS_WORKFLOW[nextStatus];
                const NextIcon = nextInfo?.icon ?? CheckCheck;
                const label = STATUS_LABELS[nextStatus] ?? nextStatus;
                return (
                  <button key={nextStatus} className={`status-option ${STATUS_CLASSES[nextStatus] ?? ""}`}
                    onClick={() => { onChange(nextStatus); setIsOpen(false); }}>
                    <NextIcon size={16} />
                    <span><strong>{label}</strong><small>{STATUS_DESCRIPTIONS[nextStatus] ?? ""}</small></span>
                  </button>
                );
              })}
            </div>
            <button className="status-cancel" onClick={() => setIsOpen(false)}>Bekor qilish</button>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<string, string> = {
  new: "Yangi", contacted: "Kontakt qilindi", qualified: "Saralangan", won: "Yopilgan", lost: "Yo'qotilgan",
};
const STATUS_DESCRIPTIONS: Record<string, string> = {
  new: "Hali javob berilmagan", contacted: "Mijoz bilan bog'lanildi",
  qualified: "Loyiha muhokama qilindi", won: "Kelishuvga erishildi", lost: "Lead yopildi",
};
const STATUS_CLASSES: Record<string, string> = {
  new: "badge-new", contacted: "badge-contacted", qualified: "badge-qualified", won: "badge-won", lost: "badge-lost",
};

function SourceBadge({ sourceType }: { sourceType: "incoming" | "outreach" }) {
  if (sourceType === "incoming") {
    return <span className="source-badge source-incoming" title="Mijoz o'zi yozgan"><Mail size={12} /> Mijoz yozgan</span>;
  }
  return <span className="source-badge source-outreach" title="Reklama yuborilgan"><MailCheck size={12} /> Reklama</span>;
}

function makeSubject(text: string, keyword: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return keyword;
  return clean.length > 70 ? `${clean.slice(0, 70)}...` : clean;
}
