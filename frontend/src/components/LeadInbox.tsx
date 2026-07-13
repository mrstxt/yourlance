import {
  ArrowDown,
  ArrowUp,
  AtSign,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Inbox,
  Mail,
  MailCheck,
  MessageCircle,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  UserRound,
  X
} from "lucide-react";
import { useMemo, useState } from "react";

import { updateLeadStatus } from "../lib/api";
import type { Lead } from "../lib/types";

type Props = {
  leads: Lead[];
  onLeadUpdated?: () => void;
};

type SourceTypeFilter = "all" | "incoming" | "outreach";

const SORT_OPTIONS = [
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

export function LeadInbox({ leads, onLeadUpdated }: Props) {
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [keywordFilter, setKeywordFilter] = useState("");
  const [sortBy, setSortBy] = useState("detected_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [sourceType, setSourceType] = useState<SourceTypeFilter>("all");
  const [changingStatus, setChangingStatus] = useState<string | null>(null);
  const [error, setLocalError] = useState("");
  const [expandedLead, setExpandedLead] = useState<string | null>(null);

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

  const uniqueKeywords = useMemo(
    () => [...new Set(leads.map((lead) => lead.matched_keyword))].sort(),
    [leads]
  );

  const filteredLeads = useMemo(() => {
    let result = [...leads];

    if (sourceType !== "all") {
      result = result.filter((lead) => lead.source_type === sourceType);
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
  }, [leads, statusFilter, keywordFilter, searchText, sortBy, sortOrder, sourceType]);

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  const hasActiveFilters = statusFilter || keywordFilter || searchText.trim() || sourceType !== "all";
  const activeCount = filteredLeads.length;
  const incomingCount = leads.filter((l) => l.source_type === "incoming").length;
  const outreachCount = leads.filter((l) => l.source_type === "outreach").length;

  return (
    <section className="panel lead-panel">
      <div className="panel-header">
        <div>
          <h2>Tushayotgan leadlar</h2>
          <p>Mijozlardan kelgan murojaatlar ({activeCount} ta)</p>
        </div>
        <button className="icon-button" title="Yangi javob shabloni">
          <MessageCircle size={18} />
        </button>
      </div>

      {/* Source type tabs */}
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

      {/* Filter bar */}
      <div className="lead-filter-bar">
        <div className="lead-filter-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Ism, xabar yoki keyword bo'yicha"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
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
        >
          {STATUS_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={keywordFilter}
          onChange={(e) => setKeywordFilter(e.target.value)}
          className="lead-filter-select"
        >
          <option value="">Barcha keyword'lar</option>
          {uniqueKeywords.map((kw) => (
            <option key={kw} value={kw}>
              {kw}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="lead-filter-select"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <button className="icon-button sort-order-btn" onClick={toggleSortOrder} title={sortOrder === "asc" ? "O'sish" : "Kamayish"}>
          {sortOrder === "asc" ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
        </button>
        {hasActiveFilters && (
          <button
            className="filter-reset"
            onClick={() => {
              setSearchText("");
              setStatusFilter("");
              setKeywordFilter("");
              setSortBy("detected_at");
              setSortOrder("desc");
              setSourceType("all");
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
            <strong>
              {hasActiveFilters
                ? "Hech narsa topilmadi"
                : "Hozircha lead yo'q"}
            </strong>
            <span>
              {hasActiveFilters
                ? "Filter sozlamalarini o'zgartirib ko'ring."
                : "Telegram worker yoqilganda keywordga mos xabarlar shu yerga tushadi."}
            </span>
          </div>
        )}
        {filteredLeads.map((lead) => {
          const isExpanded = expandedLead === lead.id;
          return (
            <article className="lead-card" key={lead.id}>
              {/* Card header: sender + badges */}
              <div className="lead-card-header">
                <div className="lead-sender">
                  <div className="lead-avatar">
                    {lead.sender_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="lead-sender-info">
                    <strong>{lead.sender_name}</strong>
                    <span>
                      {lead.sender_username ? `@${lead.sender_username}` : lead.source_chat_title}
                    </span>
                  </div>
                </div>
                <div className="lead-badges">
                  <SourceBadge sourceType={lead.source_type} />
                  <StatusChanger
                    currentStatus={lead.status}
                    isChanging={changingStatus === lead.id}
                    onChange={(newStatus) => void handleStatusChange(lead.id, newStatus)}
                  />
                </div>
              </div>

              {/* Service topic - prominent */}
              <div className="lead-topic">
                <mark>{lead.matched_keyword}</mark>
                <span className="lead-topic-label">Xizmat turi</span>
              </div>

              {/* Message text - hero of the card */}
              <div className="lead-message">
                <p>{lead.message_text}</p>
              </div>

              {/* Expanded details */}
              {isExpanded && (
                <div className="lead-details">
                  <div className="lead-detail-row">
                    <span>
                      <UserRound size={14} />
                      To'liq ism: <strong>{lead.sender_name}</strong>
                    </span>
                    <span>
                      <AtSign size={14} />
                      Username: <strong>{lead.sender_username ? `@${lead.sender_username}` : "yo'q"}</strong>
                    </span>
                  </div>
                  <div className="lead-detail-row">
                    <span>
                      <Globe size={14} />
                      Guruh: <strong>{lead.source_chat_title}</strong>
                    </span>
                    <span>
                      <MessageCircle size={14} />
                      Mavzu: <strong>{makeSubject(lead.message_text, lead.matched_keyword)}</strong>
                    </span>
                  </div>
                  {lead.source_url && (
                    <a href={lead.source_url} target="_blank" rel="noreferrer" className="lead-source-link">
                      <ExternalLink size={14} />
                      Xabarni Telegram'da ochish
                    </a>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="lead-card-footer">
                <div className="lead-time">
                  <span>{new Date(lead.detected_at).toLocaleString()}</span>
                </div>
                <div className="lead-card-actions">
                  <button
                    className="lead-expand-btn"
                    onClick={() => setExpandedLead(isExpanded ? null : lead.id)}
                  >
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    {isExpanded ? "Yig'ish" : "Batafsil"}
                  </button>
                  <button className="lead-reply-btn">
                    <Send size={16} />
                    Javob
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

const STATUS_WORKFLOW: Record<string, { next: string[]; label: string; icon: typeof CheckCheck }> = {
  new: { next: ["contacted", "lost"], label: "Yangi", icon: CheckCheck },
  contacted: { next: ["qualified", "lost"], label: "Kontakt", icon: MessageCircle },
  qualified: { next: ["won", "lost"], label: "Saralangan", icon: ThumbsUp },
  won: { next: [], label: "Yopilgan", icon: ThumbsUp },
  lost: { next: ["new"], label: "Yo'qotilgan", icon: ThumbsDown },
};

function StatusChanger({ currentStatus, isChanging, onChange }: {
  currentStatus: string;
  isChanging: boolean;
  onChange: (status: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const statusInfo = STATUS_WORKFLOW[currentStatus] ?? { next: [], label: currentStatus, icon: CheckCheck };
  const nextStatuses = statusInfo.next;
  const StatusIcon = statusInfo.icon;

  if (isChanging) {
    return <span className="status-badge badge-updating">...</span>;
  }

  if (!nextStatuses.length) {
    return (
      <span className={`status-badge ${STATUS_CLASSES[currentStatus] ?? ""}`}>
        {statusInfo.label}
      </span>
    );
  }

  return (
    <div className="status-changer">
      <button
        className={`status-badge status-clickable ${STATUS_CLASSES[currentStatus] ?? ""}`}
        onClick={() => setIsOpen(!isOpen)}
        title="Statusni o'zgartirish"
      >
        <StatusIcon size={12} />
        {statusInfo.label}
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
                  <button
                    key={nextStatus}
                    className={`status-option ${STATUS_CLASSES[nextStatus] ?? ""}`}
                    onClick={() => {
                      onChange(nextStatus);
                      setIsOpen(false);
                    }}
                  >
                    <NextIcon size={16} />
                    <span>
                      <strong>{label}</strong>
                      <small>{STATUS_DESCRIPTIONS[nextStatus] ?? ""}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button className="status-cancel" onClick={() => setIsOpen(false)}>
              Bekor qilish
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<string, string> = {
  new: "Yangi",
  contacted: "Kontakt qilindi",
  qualified: "Saralangan",
  won: "Yopilgan",
  lost: "Yo'qotilgan",
};

const STATUS_DESCRIPTIONS: Record<string, string> = {
  new: "Hali javob berilmagan",
  contacted: "Mijoz bilan bog'lanildi",
  qualified: "Loyiha muhokama qilindi",
  won: "Kelishuvga erishildi",
  lost: "Lead yopildi",
};

const STATUS_CLASSES: Record<string, string> = {
  new: "badge-new",
  contacted: "badge-contacted",
  qualified: "badge-qualified",
  won: "badge-won",
  lost: "badge-lost",
};

function SourceBadge({ sourceType }: { sourceType: "incoming" | "outreach" }) {
  if (sourceType === "incoming") {
    return (
      <span className="source-badge source-incoming" title="Mijoz o'zi yozgan">
        <Mail size={12} />
        Mijoz yozgan
      </span>
    );
  }
  return (
    <span className="source-badge source-outreach" title="Reklama yuborilgan">
      <MailCheck size={12} />
      Reklama
    </span>
  );
}

function makeSubject(text: string, keyword: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return keyword;
  return clean.length > 70 ? `${clean.slice(0, 70)}...` : clean;
}
