import {
  ArrowRight,
  BadgeDollarSign,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Clock3,
  DollarSign,
  Flame,
  Hourglass,
  Inbox,
  ListTodo,
  MessageSquareText,
  PlusCircle,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Zap
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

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

  // ── CRM Metrics ──
  const newLeads = leads.filter((l) => ["new", "qualified"].includes(l.status));
  const activeProjects = projects.filter((p) => !["paid", "done"].includes(p.status));
  const wonProjects = projects.filter((p) => p.status === "paid");
  const reviewProjects = projects.filter((p) => p.status === "review");
  const backlogProjects = projects.filter((p) => p.status === "backlog");
  const uniqueClients = useMemo(
    () => new Set(leads.map((l) => l.sender_username || l.sender_name).filter(Boolean)).size,
    [leads]
  );

  const totalEarned = useMemo(() => projects.reduce((sum, p) => sum + Number(p.paid_amount), 0), [projects]);
  const totalAgreed = useMemo(() => projects.reduce((sum, p) => sum + Number(p.agreed_price), 0), [projects]);
  const expectedRevenue = useMemo(
    () => activeProjects.reduce((sum, p) => sum + Math.max(0, Number(p.agreed_price) - Number(p.paid_amount)), 0),
    [activeProjects]
  );
  const conversionRate = leads.length > 0
    ? Math.round((wonProjects.length / Math.max(1, leads.length)) * 100) : 0;

  // ── Pipeline Value by Stage ──
  const pipelineByStage = useMemo(() => [
    { label: "Yangi lead", value: leads.filter(l => l.status === "new").length, color: "#0071e3", amount: leads.filter(l => l.status === "new").reduce((s, l) => s + Number(l.estimated_budget || 0), 0) },
    { label: "Aloqada", value: leads.filter(l => l.status === "contacted").length, color: "#5856d6", amount: leads.filter(l => l.status === "contacted").reduce((s, l) => s + Number(l.estimated_budget || 0), 0) },
    { label: "Saralangan", value: leads.filter(l => l.status === "qualified").length, color: "#d97706", amount: leads.filter(l => l.status === "qualified").reduce((s, l) => s + Number(l.estimated_budget || 0), 0) },
    { label: "Jarayonda", value: activeProjects.length, color: "#1967d2", amount: expectedRevenue },
    { label: "Yopilgan", value: wonProjects.length, color: "#248a3d", amount: totalEarned },
    { label: "Yo'qotilgan", value: leads.filter(l => l.status === "lost").length, color: "#d70015", amount: 0 },
  ], [leads, activeProjects, wonProjects, totalEarned, expectedRevenue]);

  const maxPipelineValue = Math.max(...pipelineByStage.map(s => s.amount), 1);

  // ── Lead Scoring ──
  const scoredLeads = useMemo(() => {
    return leads
      .filter(l => ["new", "contacted", "qualified"].includes(l.status))
      .map(lead => {
        let score = 0;
        // Budget score
        const budget = Number(lead.estimated_budget || 0);
        if (budget > 500) score += 30;
        else if (budget > 200) score += 20;
        else if (budget > 50) score += 10;
        // Freshness score
        const hoursOld = (Date.now() - new Date(lead.detected_at).getTime()) / (1000 * 60 * 60);
        if (hoursOld < 24) score += 30;
        else if (hoursOld < 72) score += 15;
        else score += 5;
        // Status score
        if (lead.status === "new") score += 5;
        else if (lead.status === "contacted") score += 15;
        else if (lead.status === "qualified") score += 25;
        // Keyword match length
        if (lead.matched_keyword.length > 10) score += 5;
        return { ...lead, score: Math.min(100, score) };
      })
      .sort((a, b) => b.score - a.score);
  }, [leads]);

  // ── Activity Feed (computed from leads + projects) ──
  const activities = useMemo(() => {
    const items: { id: string; type: "lead" | "project"; title: string; detail: string; time: string; color: string }[] = [];
    for (const lead of leads.slice(0, 8)) {
      items.push({
        id: `lead-${lead.id}`,
        type: "lead",
        title: `${lead.sender_name} — ${lead.matched_keyword}`,
        detail: lead.source_chat_title,
        time: lead.detected_at,
        color: lead.status === "new" ? "#0071e3" : lead.status === "qualified" ? "#d97706" : "#6d685f",
      });
    }
    for (const project of projects.slice(0, 6)) {
      items.push({
        id: `project-${project.id}`,
        type: "project",
        title: project.title,
        detail: `${project.client_name} — $${Number(project.paid_amount).toFixed(0)} / $${Number(project.agreed_price).toFixed(0)}`,
        time: project.deadline ?? "",
        color: project.status === "paid" ? "#248a3d" : project.status === "review" ? "#d97706" : "#1967d2",
      });
    }
    return items.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 10);
  }, [leads, projects]);

  const priorityLead = scoredLeads[0] ?? leads[0];
  const nextDeadline = projects
    .filter((p) => p.deadline)
    .sort((a, b) => new Date(a.deadline ?? "").getTime() - new Date(b.deadline ?? "").getTime())[0];

  const stats = [
    { label: "Jami lead", value: leads.length, icon: Inbox, color: "#2e7d6b", view: "leads" },
    { label: "Aktiv loyiha", value: activeProjects.length, icon: ListTodo, color: "#1967d2", view: "board" },
    { label: "Pipeline qiymati", value: `$${expectedRevenue.toFixed(0)}`, icon: BadgeDollarSign, color: "#b06000", view: "payments" },
    { label: "Konversiya", value: `${conversionRate}%`, icon: TrendingUp, color: "#167340", view: "" },
  ];

  const getScoreLevel = useCallback((score: number) => {
    if (score >= 70) return "high";
    if (score >= 40) return "medium";
    return "low";
  }, []);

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
                <span>14 kundan iborat sinov muddatidan foydalanmoqdasiz.</span>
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

      {/* Hero: priority lead with score */}
      <article className="workspace-hero">
        <div className="hero-glow" />
        <div className="hero-content">
          <span className="eyebrow">
            <Flame size={14} />
            CRM ish markazi
          </span>
          <h2>
            {priorityLead
              ? `${priorityLead.sender_name} — eng yuqori priority lead`
              : activeProjects.length > 0
                ? `${activeProjects.length} ta aktiv loyiha`
                : "CRM ga xush kelibsiz!"}
          </h2>
          <p>
            {priorityLead
              ? `Skor: ${(priorityLead as any).score || "—"}/100 · ${priorityLead.matched_keyword} bo'yicha lead`
              : activeProjects.length > 0
                ? "Loyihalarni Ishlar doskasida boshqaring."
                : "Yangi lead yoki loyiha qo'shing va CRM ni ishga tushiring."}
          </p>
          <div className="hero-tags">
            {priorityLead ? (
              <>
                {priorityLead.estimated_budget && (
                  <span className="hero-tag">
                    <BadgeDollarSign size={12} />
                    ${priorityLead.estimated_budget}
                  </span>
                )}
                <span className={`score-badge ${getScoreLevel((priorityLead as any).score || 0)}`}>
                  <Zap size={11} />
                  {(priorityLead as any).score || "—"}/100
                </span>
              </>
            ) : (
              <span className="hero-tag">
                <Sparkles size={12} />
                CRM faol
              </span>
            )}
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

      {/* ── CRM Pipeline by Stage ── */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>CRM Pipeline</h2>
            <p>Leadlardan to'liq to'langan loyihalargacha bo'lgan bosqichlar</p>
          </div>
          <Target size={20} />
        </div>
        <div className="pipeline-strip">
          {pipelineByStage.map((stage) => {
            const pct = maxPipelineValue > 0 ? Math.round((stage.amount / maxPipelineValue) * 100) : 0;
            return (
              <div className="pipeline-card" key={stage.label} style={{ borderLeft: `3px solid ${stage.color}` }}>
                <div className="pipeline-info">
                  <div className="pipeline-header">
                    <strong>{stage.label}</strong>
                    <span className="pipeline-amount" style={{ color: stage.color }}>${stage.amount.toFixed(0)}</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: stage.color }}>{stage.value}</span>
                    <span style={{ fontSize: 11, color: "#6e6e73" }}>element</span>
                  </div>
                  {stage.amount > 0 && (
                    <div className="progress pipeline-bar">
                      <span style={{ width: `${pct}%`, background: stage.color }} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Feed + Lead Scoring */}
      <div className="dashboard-split">
        {/* Activity Timeline */}
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>CRM faoliyat oqimi</h2>
              <p>Leadlar va loyihalar bo'yicha so'nggi harakatlar</p>
            </div>
            <Zap size={18} style={{ color: "#0071e3" }} />
          </div>
          <div className="activity-timeline">
            {activities.length === 0 && (
              <div className="empty-state">
                <strong>Faoliyat yo'q</strong>
                <span>Lead yoki loyiha qo'shilganda bu yerda ko'rinadi.</span>
              </div>
            )}
            {activities.map((activity) => (
              <div key={activity.id} className="activity-item" style={{ cursor: "pointer" }} onClick={() => onNavTo?.(activity.type === "lead" ? "leads" : "board")}>
                <div className={`activity-dot ${activity.color === "#248a3d" ? "green" : activity.color === "#d97706" ? "amber" : ""}`} />
                <div className="activity-body">
                  <strong>{activity.title}</strong>
                  <span>{activity.detail}</span>
                  <small>{new Date(activity.time).toLocaleString()}</small>
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Lead Scoring & Priority Queue */}
        <article className="panel insight-panel">
          <div className="insight-header">
            <h3>Lead skoring (priority)</h3>
          </div>
          {scoredLeads.length === 0 && (
            <div className="empty-state" style={{ marginBottom: 12 }}>
              <strong>Leadlar yo'q</strong>
              <span>Lead kelganda avtomatik skor qilinadi.</span>
            </div>
          )}
          {scoredLeads.slice(0, 5).map((lead) => {
            const score = (lead as any).score || 0;
            const level = getScoreLevel(score);
            return (
              <div
                key={lead.id}
                className="insight-row"
                style={{ cursor: "pointer" }}
                onClick={() => onNavTo?.("leads")}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0, flex: 1 }}>
                  <span className={`priority-indicator ${level}`} />
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 14 }}>{lead.sender_name}</strong>
                    <span style={{ fontSize: 12 }}>{lead.matched_keyword}</span>
                  </div>
                </div>
                <span className={`score-badge ${level}`}>
                  {score}
                </span>
              </div>
            );
          })}

          {/* Quick insights */}
          <div style={{ marginTop: 12, borderTop: "1px solid rgba(0,0,0,0.05)", paddingTop: 12, display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "#6e6e73" }}>Yangi leadlar</span>
              <strong>{newLeads.length}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "#6e6e73" }}>Ko'rib chiqilmoqda</span>
              <strong>{reviewProjects.length}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "#6e6e73" }}>Boshlanmagan</span>
              <strong>{backlogProjects.length}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span style={{ color: "#6e6e73" }}>Unikal mijozlar</span>
              <strong>{uniqueClients}</strong>
            </div>
          </div>

          {/* Payment progress */}
          <div className="insight-progress" style={{ marginTop: 12 }}>
            <div className="insight-progress-header">
              <span>To'lov progressi</span>
              <small>
                <DollarSign size={12} style={{ verticalAlign: "middle" }} />
                {totalEarned.toFixed(0)} / {totalAgreed.toFixed(0)}
              </small>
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
            Eng ko'p so'ralayotgan: <strong>{mostCommon(leads.map((l) => l.matched_keyword)) || "hali yo'q"}</strong>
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
