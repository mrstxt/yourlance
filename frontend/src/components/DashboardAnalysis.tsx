import {
  ArrowRight,
  BadgeDollarSign,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ContactRound,
  Flame,
  ListTodo,
  MessageSquareText,
  Sparkles,
  TrendingUp,
  Users
} from "lucide-react";
import { useMemo, useState } from "react";

import type { Lead, Project } from "../lib/types";

type Props = {
  leads: Lead[];
  projects: Project[];
};

type FocusKey = "clients" | "waitingDesigns" | "newClients" | "confirmed" | "tasks";

export function DashboardAnalysis({ leads, projects }: Props) {
  const [activeFocus, setActiveFocus] = useState<FocusKey>("newClients");

  const uniqueClients = useMemo(
    () => new Set(leads.map((lead) => lead.sender_username || lead.sender_name).filter(Boolean)).size,
    [leads]
  );
  const waitingDesigns = leads.filter((lead) => isDesignLead(lead) && lead.status !== "won");
  const newClients = leads.filter((lead) => ["new", "qualified"].includes(lead.status));
  const confirmedProjects = projects.filter((project) => ["in_progress", "review", "paid"].includes(project.status));
  const taskProjects = projects.filter((project) => !["paid", "done"].includes(project.status));
  const wonProjects = projects.filter((p) => p.status === "paid");

  const expectedRevenue = taskProjects.reduce(
    (sum, project) => sum + Math.max(0, Number(project.agreed_price) - Number(project.paid_amount)),
    0
  );
  const totalEarned = projects.reduce((sum, p) => sum + Number(p.paid_amount), 0);
  const totalAgreed = projects.reduce((sum, p) => sum + Number(p.agreed_price), 0);
  const conversionRate = leads.length > 0
    ? Math.round((confirmedProjects.length / Math.max(1, leads.length)) * 100)
    : 0;

  const topKeyword = mostCommon(leads.map((lead) => lead.matched_keyword));
  const priorityLead = newClients[0] ?? leads[0];
  const nextDeadline = projects
    .filter((project) => project.deadline)
    .sort((a, b) => new Date(a.deadline ?? "").getTime() - new Date(b.deadline ?? "").getTime())[0];

  // Stats summary bar
  const stats = [
    { label: "Jami lead", value: leads.length, icon: MessageSquareText, color: "#2e7d6b" },
    { label: "Aktiv loyiha", value: taskProjects.length, icon: ListTodo, color: "#1967d2" },
    { label: "Pipeline qiymati", value: `$${expectedRevenue.toFixed(0)}`, icon: BadgeDollarSign, color: "#b06000" },
    { label: "Konversiya", value: `${conversionRate}%`, icon: TrendingUp, color: "#167340" },
  ];

  const cards = [
    {
      key: "clients" as const,
      title: "Mijozlar soni",
      value: String(uniqueClients),
      hint: "CRMga tushgan unikal profillar",
      icon: Users
    },
    {
      key: "waitingDesigns" as const,
      title: "Kutilayotgan dizaynlar",
      value: String(waitingDesigns.length),
      hint: "Dizayn/logotip bo'yicha ochiq leadlar",
      icon: Sparkles
    },
    {
      key: "newClients" as const,
      title: "Gaplashish kerak",
      value: String(newClients.length),
      hint: "Yangi va saralanmagan mijozlar",
      icon: MessageSquareText
    },
    {
      key: "confirmed" as const,
      title: "Tasdiqlangan",
      value: String(confirmedProjects.length),
      hint: "Kelishilgan yoki to'lov olingan ishlar",
      icon: CheckCircle2
    },
    {
      key: "tasks" as const,
      title: "Qilish kerak",
      value: String(taskProjects.length),
      hint: "Jarayondagi buyurtmalar ro'yxati",
      icon: BriefcaseBusiness
    }
  ];

  return (
    <section className="dashboard-overview">
      {/* Stats summary bar */}
      <div className="stats-bar">
        {stats.map((stat) => {
          const StatIcon = stat.icon;
          return (
            <div className="stat-card" key={stat.label}>
              <div className="stat-icon" style={{ background: `${stat.color}18`, color: stat.color }}>
                <StatIcon size={18} />
              </div>
              <div className="stat-body">
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hero section */}
      <article className="workspace-hero">
        <div className="hero-glow" />
        <div className="hero-content">
          <span className="eyebrow">
            <Flame size={14} />
            Bugungi ish markazi
          </span>
          <h2>
            {priorityLead
              ? `${priorityLead.sender_name} bilan gaplashish kerak`
              : "Hozircha yangi action yo'q"}
          </h2>
          <p>
            {priorityLead
              ? `${priorityLead.matched_keyword} bo'yicha ${priorityLead.source_chat_title} manbasidan lead keldi.`
              : "Yangi lead kelganda keyingi qadam shu yerda chiqadi."}
          </p>
          <div className="hero-tags">
            {priorityLead && (
              <>
                <span className="hero-tag">
                  <ContactRound size={12} />
                  {priorityLead.sender_name}
                </span>
                <span className="hero-tag">
                  <MessageSquareText size={12} />
                  {priorityLead.matched_keyword}
                </span>
                <span className="hero-tag">
                  <BadgeDollarSign size={12} />
                  {priorityLead.estimated_budget ? `$${priorityLead.estimated_budget}` : "Budget noma'lum"}
                </span>
              </>
            )}
          </div>
        </div>
        <button className="hero-action">
          Chatni ochish
          <ArrowRight size={17} />
        </button>
      </article>

      {/* Workflow strip */}
      <div className="workflow-strip">
        {["Lead keldi", "Saralandi", "Draft tayyor", "Yuborish", "Follow-up"].map((step, index) => (
          <span className={index <= (priorityLead ? 2 : 0) ? "active" : ""} key={step}>
            {step}
          </span>
        ))}
      </div>

      {/* Analysis grid */}
      <div className="analysis-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              className={`analysis-item ${activeFocus === card.key ? "active" : ""}`}
              key={card.key}
              onClick={() => setActiveFocus(card.key)}
            >
              <Icon size={20} />
              <span>
                <strong>{card.value}</strong>
                <em>{card.title}</em>
                <small>{card.hint}</small>
              </span>
            </button>
          );
        })}
      </div>

      {/* Dashboard split */}
      <div className="dashboard-split">
        <article className="panel focus-panel">
          <div className="panel-header">
            <div>
              <h2>{focusTitle(activeFocus)}</h2>
              <p>{focusDescription(activeFocus)}</p>
            </div>
          </div>
          <FocusList focus={activeFocus} leads={leads} projects={projects} />
        </article>

        <article className="panel insight-panel">
          <div className="insight-header">
            <h3>Tezkor ma'lumotlar</h3>
          </div>
          <div className="insight-row">
            <Clock3 size={18} />
            <div>
              <span>Kutilayotgan to'lov</span>
              <strong>${expectedRevenue.toFixed(0)}</strong>
            </div>
          </div>
          <div className="insight-row">
            <BadgeDollarSign size={18} />
            <div>
              <span>Jami daromad</span>
              <strong>${totalEarned.toFixed(0)}</strong>
            </div>
          </div>
          <div className="insight-row">
            <CalendarClock size={18} />
            <div>
              <span>Yaqin deadline</span>
              <strong>{nextDeadline ? new Date(nextDeadline.deadline ?? "").toLocaleDateString() : "Yo'q"}</strong>
            </div>
          </div>
          <div className="insight-progress">
            <div className="insight-progress-header">
              <span>To'lov holati</span>
              <small>${totalEarned.toFixed(0)} / ${totalAgreed.toFixed(0)}</small>
            </div>
            <div className="progress">
              <span style={{ width: `${totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%` }} />
            </div>
          </div>
          <div className="insight-note">
            Eng ko'p so'ralayotgan xizmat: <strong>{topKeyword || "hali yo'q"}</strong>
          </div>
        </article>
      </div>
    </section>
  );
}

function FocusList({ focus, leads, projects }: { focus: FocusKey; leads: Lead[]; projects: Project[] }) {
  if (focus === "clients") {
    return (
      <div className="compact-list">
        {uniqueLeadClients(leads).map((lead) => (
          <LeadMiniRow lead={lead} key={lead.id} />
        ))}
      </div>
    );
  }

  if (focus === "waitingDesigns" || focus === "newClients") {
    const rows = focus === "waitingDesigns" ? leads.filter(isDesignLead) : leads.filter((lead) => ["new", "qualified"].includes(lead.status));
    return (
      <div className="compact-list">
        {rows.slice(0, 8).map((lead) => (
          <LeadMiniRow lead={lead} key={lead.id} />
        ))}
      </div>
    );
  }

  const rows =
    focus === "confirmed"
      ? projects.filter((project) => ["in_progress", "review", "paid"].includes(project.status))
      : projects.filter((project) => !["paid", "done"].includes(project.status));

  return (
    <div className="compact-list">
      {rows.slice(0, 8).map((project) => (
        <div className="project-row" key={project.id}>
          <div>
            <strong>{project.title}</strong>
            <span>{project.client_name}</span>
          </div>
          <div>
            <small>{project.deadline ? new Date(project.deadline).toLocaleDateString() : "Deadline yo'q"}</small>
            <mark>{project.status}</mark>
          </div>
        </div>
      ))}
      {!rows.length && <p className="empty-state">Hozircha ro'yxatda buyurtma yo'q.</p>}
    </div>
  );
}

function LeadMiniRow({ lead }: { lead: Lead }) {
  return (
    <div className="lead-mini-row">
      <div>
        <strong>{lead.sender_name}</strong>
        <span>{lead.sender_username ? `@${lead.sender_username}` : lead.source_chat_title}</span>
      </div>
      <div>
        <small>{lead.matched_keyword}</small>
        <mark>{lead.status}</mark>
      </div>
    </div>
  );
}

function focusTitle(focus: FocusKey) {
  const titles: Record<FocusKey, string> = {
    clients: "Mijozlar",
    waitingDesigns: "Kutilayotgan dizaynlar",
    newClients: "Gaplashish kerak",
    confirmed: "Tasdiqlangan buyurtmalar",
    tasks: "Qilish kerak bo'lgan ishlar"
  };
  return titles[focus];
}

function focusDescription(focus: FocusKey) {
  const descriptions: Record<FocusKey, string> = {
    clients: "CRMga tushgan profillar va oxirgi murojaatlar",
    waitingDesigns: "Dizayn, logo va brendingga oid ochiq leadlar",
    newClients: "Javob kutayotgan yoki hali saralanmagan mijozlar",
    confirmed: "Kelishilgan, jarayonda yoki to'lov olingan ishlar",
    tasks: "Deadline va bajarilishi kerak bo'lgan buyurtmalar"
  };
  return descriptions[focus];
}

function isDesignLead(lead: Lead) {
  const haystack = `${lead.matched_keyword} ${lead.message_text}`.toLowerCase();
  return ["dizayn", "design", "logo", "logotip", "brend", "banner", "poster"].some((word) => haystack.includes(word));
}

function uniqueLeadClients(leads: Lead[]) {
  const seen = new Set<string>();
  return leads.filter((lead) => {
    const key = lead.sender_username || lead.sender_name;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mostCommon(values: string[]) {
  const counts = values.reduce<Record<string, number>>((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}
