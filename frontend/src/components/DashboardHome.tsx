import {
  ArrowRight,
  BadgeDollarSign,
  BriefcaseBusiness,
  CalendarClock,
  Clock3,
  Flame,
  Hourglass,
  Inbox,
  ListTodo,
  MessageSquareText,
  Sparkles,
  TrendingUp,
  Users
} from "lucide-react";
import { useEffect, useState } from "react";

import { getCurrentUser, type UserInfo } from "../lib/api";
import type { Lead, Project } from "../lib/types";

type Props = {
  leads: Lead[];
  projects: Project[];
  onNavTo?: (view: string) => void;
};

export function DashboardHome({ leads, projects, onNavTo }: Props) {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  useEffect(() => {
    getCurrentUser()
      .then((data) => setUserInfo(data))
      .catch(() => {});
  }, []);
  const newLeads = leads.filter((l) => ["new", "qualified"].includes(l.status));
  const activeProjects = projects.filter((p) => !["paid", "done"].includes(p.status));
  const wonProjects = projects.filter((p) => p.status === "paid");
  const uniqueClients = new Set(leads.map((l) => l.sender_username || l.sender_name).filter(Boolean)).size;

  const expectedRevenue = activeProjects.reduce(
    (sum, p) => sum + Math.max(0, Number(p.agreed_price) - Number(p.paid_amount)), 0
  );
  const totalEarned = projects.reduce((sum, p) => sum + Number(p.paid_amount), 0);
  const totalAgreed = projects.reduce((sum, p) => sum + Number(p.agreed_price), 0);
  const conversionRate = leads.length > 0
    ? Math.round((wonProjects.length / Math.max(1, leads.length)) * 100) : 0;

  const priorityLead = newLeads[0] ?? leads[0];
  const nextDeadline = projects
    .filter((p) => p.deadline)
    .sort((a, b) => new Date(a.deadline ?? "").getTime() - new Date(b.deadline ?? "").getTime())[0];

  const stats = [
    { label: "Jami lead", value: leads.length, icon: Inbox, color: "#2e7d6b", view: "leads" },
    { label: "Aktiv loyiha", value: activeProjects.length, icon: ListTodo, color: "#1967d2", view: "board" },
    { label: "Pipeline qiymati", value: `$${expectedRevenue.toFixed(0)}`, icon: BadgeDollarSign, color: "#b06000", view: "payments" },
    { label: "Konversiya", value: `${conversionRate}%`, icon: TrendingUp, color: "#167340", view: "" },
  ];

  return (
    <section className="dashboard-overview">
      {/* Trial status banner */}
      {userInfo && (
        <div className={`trial-banner ${userInfo.trial_expired ? "expired" : ""}`}>
          <div className="trial-banner-icon">
            <Hourglass size={18} />
          </div>
          <div className="trial-banner-body">
            {userInfo.trial_expired ? (
              <>
                <strong>Sinov muddati tugadi</strong>
                <span>CRM dan foydalanishni davom ettirish uchun tarifni yangilang.</span>
              </>
            ) : (
              <>
                <strong>Bepul sinov muddati: {userInfo.trial_remaining_days} kun qoldi</strong>
                <span>14 kundan iborat sinov muddatidan foydalanmoqdasiz. Tarifni keyinroq tanlashingiz mumkin.</span>
              </>
            )}
          </div>
        </div>
      )}
      {/* Stats summary bar */}
      <div className="stats-bar">
        {stats.map((stat) => {
          const StatIcon = stat.icon;
          return (
            <button
              className="stat-card"
              key={stat.label}
              onClick={() => stat.view && onNavTo?.(stat.view)}
              title={stat.view ? `${stat.label} bo'limiga o'tish` : undefined}
              style={{ cursor: stat.view ? "pointer" : "default" }}
            >
              <div className="stat-icon" style={{ background: `${stat.color}18`, color: stat.color }}>
                <StatIcon size={18} />
              </div>
              <div className="stat-body">
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Hero: priority action */}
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
              : activeProjects.length > 0
                ? `${activeProjects.length} ta aktiv loyiha bor`
                : "Hozircha yangi action yo'q"}
          </h2>
          <p>
            {priorityLead
              ? `${priorityLead.matched_keyword} bo'yicha ${priorityLead.source_chat_title} manbasidan lead keldi.`
              : activeProjects.length > 0
                ? "Loyihalarni Ishlar doskasida boshqaring."
                : "Yangi lead kelganda keyingi qadam shu yerda chiqadi."}
          </p>
          <div className="hero-tags">
            {priorityLead ? (
              <>
                <span className="hero-tag">
                  <MessageSquareText size={12} />
                  {priorityLead.matched_keyword}
                </span>
                <span className="hero-tag">
                  <BadgeDollarSign size={12} />
                  {priorityLead.estimated_budget ? `$${priorityLead.estimated_budget}` : "Budget noma'lum"}
                </span>
              </>
            ) : activeProjects.length > 0 ? (
              <>
                <span className="hero-tag">
                  <BriefcaseBusiness size={12} />
                  {activeProjects.length} aktiv
                </span>
                <span className="hero-tag">
                  <Users size={12} />
                  {uniqueClients} mijoz
                </span>
              </>
            ) : null}
          </div>
        </div>
        <button
          className="hero-action"
          onClick={() => priorityLead ? onNavTo?.("leads") : onNavTo?.("board")}
        >
          {priorityLead ? "Leadlarni ochish" : "Ishlar doskasi"}
          <ArrowRight size={17} />
        </button>
      </article>

      {/* Double panel: priority items + insights */}
      <div className="dashboard-split">
        {/* Left: Priority items */}
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Bugungi prioritet</h2>
              <p>Eng muhim vazifalar</p>
            </div>
            <Flame size={18} style={{ color: "#ff9f0a" }} />
          </div>
          <div className="compact-list">
            {newLeads.slice(0, 5).map((lead) => (
              <div
                className="lead-mini-row"
                key={lead.id}
                style={{ cursor: "pointer" }}
                onClick={() => onNavTo?.("leads")}
              >
                <div>
                  <strong>{lead.sender_name}</strong>
                  <span>{lead.matched_keyword}</span>
                </div>
                <div>
                  <small>{lead.source_chat_title}</small>
                  <mark>{lead.status}</mark>
                </div>
              </div>
            ))}
            {!newLeads.length && activeProjects.slice(0, 5).map((project) => (
              <div
                className="project-row"
                key={project.id}
                style={{ cursor: "pointer" }}
                onClick={() => onNavTo?.("board")}
              >
                <div>
                  <strong>{project.title}</strong>
                  <span>{project.client_name}</span>
                </div>
                <div>
                  <small>{project.deadline ? new Date(project.deadline).toLocaleDateString() : "—"}</small>
                  <mark>{project.status}</mark>
                </div>
              </div>
            ))}
            {!newLeads.length && !activeProjects.length && (
              <div className="empty-state">
                <strong>Bugungi vazifalar yo'q</strong>
                <span>Yangi lead yoki loyiha kelganda shu yerda ko'rinadi.</span>
              </div>
            )}
          </div>
        </article>

        {/* Right: Key insights */}
        <article className="panel insight-panel">
          <div className="insight-header">
            <h3>Tezkor ma'lumotlar</h3>
          </div>
          <div className="insight-row">
            <CalendarClock size={18} />
            <div>
              <span>Yaqin deadline</span>
              <strong>{nextDeadline ? new Date(nextDeadline.deadline ?? "").toLocaleDateString() : "Yo'q"}</strong>
            </div>
          </div>
          <div className="insight-row">
            <Users size={18} />
            <div>
              <span>Unikal mijozlar</span>
              <strong>{uniqueClients}</strong>
            </div>
          </div>
          <div className="insight-row">
            <Clock3 size={18} />
            <div>
              <span>Kutilayotgan to'lov</span>
              <strong>${expectedRevenue.toFixed(0)}</strong>
            </div>
          </div>
          <div className="insight-progress">
            <div className="insight-progress-header">
              <span>To'lov holati</span>
              <small>${totalEarned.toFixed(0)} / ${totalAgreed.toFixed(0)}</small>
            </div>
            <div className="progress">
              <span
                style={{
                  width: `${totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%`
                }}
              />
            </div>
          </div>
          <div className="insight-note">
            <Sparkles size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />
            Eng ko'p so'ralayotgan xizmat: <strong>{mostCommon(leads.map((l) => l.matched_keyword)) || "hali yo'q"}</strong>
          </div>
        </article>
      </div>
    </section>
  );
}

function mostCommon(values: string[]) {
  const counts = values.reduce<Record<string, number>>((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}
