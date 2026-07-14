import {
  BadgeDollarSign,
  BarChart3,
  CircleCheckBig,
  Clock3,
  Hash,
  Inbox,
  ListTodo,
  Palette,
  PieChart,
  Terminal,
  TrendingUp,
  Users
} from "lucide-react";
import { useMemo } from "react";

import type { Lead, Project } from "../lib/types";

type Props = {
  leads: Lead[];
  projects: Project[];
};

const GROUP_COLORS: Record<string, string> = {
  dizayn: "#af52de",
  dasturlash: "#1967d2",
  marketing: "#b06000",
};

const GROUP_ICONS: Record<string, typeof Hash> = {
  dizayn: Palette,
  dasturlash: Terminal,
  marketing: TrendingUp,
};

export function DashboardAnalysis({ leads, projects }: Props) {
  const newLeads = leads.filter((l) => ["new", "qualified"].includes(l.status));
  const contactedLeads = leads.filter((l) => l.status === "negotiation");
  const wonProjects = projects.filter((p) => p.status === "paid");
  const activeProjects = projects.filter((p) => !["paid", "done"].includes(p.status));
  const lostLeads = leads.filter((l) => l.status === "lost");

  const totalEarned = projects.reduce((s, p) => s + Number(p.paid_amount), 0);
  const totalAgreed = projects.reduce((s, p) => s + Number(p.agreed_price), 0);
  const avgBudget = leads.length > 0
    ? leads.reduce((s, l) => s + Number(l.estimated_budget || 0), 0) / leads.length
    : 0;
  const conversionRate = leads.length > 0
    ? Math.round((wonProjects.length / leads.length) * 100)
    : 0;

  // Keyword group distribution
  const keywordGroupMap = useMemo(() => {
    // Map leads to groups based on matched_keyword
    // We'll group by common keyword patterns
    const map = new Map<string, Lead[]>();
    for (const lead of leads) {
      const kw = lead.matched_keyword.toLowerCase();
      let group = "boshqa";
      if (/dizayn|logo|logotip|brend|banner/.test(kw)) group = "dizayn";
      else if (/sayt|bot|backend|dastur|kod|telegram bot/.test(kw)) group = "dasturlash";
      else if (/smm|target|reklama|marketing/.test(kw)) group = "marketing";

      const arr = map.get(group) ?? [];
      arr.push(lead);
      map.set(group, arr);
    }
    return map;
  }, [leads]);

  const groupEntries = Array.from(keywordGroupMap.entries()).sort(
    ([, a], [, b]) => b.length - a.length
  );

  // Revenue by group
  const revenueByGroup = useMemo(() => {
    const map = new Map<string, { agreed: number; paid: number; count: number }>();
    for (const p of projects) {
      const g = p.keyword_group || "boshqa";
      const cur = map.get(g) ?? { agreed: 0, paid: 0, count: 0 };
      cur.agreed += Number(p.agreed_price);
      cur.paid += Number(p.paid_amount);
      cur.count += 1;
      map.set(g, cur);
    }
    return map;
  }, [projects]);

  // Lead-to-project conversion by group
  const conversionByGroup = useMemo(() => {
    const map = new Map<string, { leads: number; projects: number }>();
    // Count leads per group
    for (const [group, leadsList] of keywordGroupMap) {
      const cur = map.get(group) ?? { leads: 0, projects: 0 };
      cur.leads += leadsList.length;
      map.set(group, cur);
    }
    // Count projects per group
    for (const p of projects) {
      const g = p.keyword_group || "boshqa";
      const cur = map.get(g) ?? { leads: 0, projects: 0 };
      cur.projects += 1;
      map.set(g, cur);
    }
    return map;
  }, [keywordGroupMap, projects]);

  // Monthly lead trend
  const monthlyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of leads) {
      const month = lead.detected_at.slice(0, 7); // "2026-03"
      map.set(month, (map.get(month) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [leads]);

  const maxMonthlyLeads = Math.max(...monthlyTrend.map(([, c]) => c), 1);

  // Top keywords (services)
  const keywordCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of leads) {
      map.set(lead.matched_keyword, (map.get(lead.matched_keyword) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort(([, a], [, b]) => b - a).slice(0, 8);
  }, [leads]);

  // Funnel stages
  const funnel = [
    { label: "Yangi leadlar", value: leads.length, icon: Inbox, color: "#6d685f" },
    { label: "Aloqaga chiqilgan", value: contactedLeads.length + newLeads.length, icon: Users, color: "#1967d2" },
    { label: "Muzokara", value: contactedLeads.length, icon: BarChart3, color: "#b06000" },
    { label: "Loyihaga aylandi", value: activeProjects.length + wonProjects.length, icon: ListTodo, color: "#2e7d6b" },
    { label: "Yopilgan (win)", value: wonProjects.length, icon: CircleCheckBig, color: "#167340" },
    { label: "Yo'qotilgan", value: lostLeads.length, icon: Clock3, color: "#d93025" },
  ];

  const maxFunnelValue = Math.max(...funnel.map((f) => f.value), 1);

  return (
    <section className="dashboard-overview">
      {/* KPI row — analytical, different from DashboardHome */}
      <div className="stats-bar">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#2e7d6b18", color: "#2e7d6b" }}>
            <Inbox size={18} />
          </div>
          <div className="stat-body">
            <strong>{leads.length}</strong>
            <span>Jami leadlar</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#16734018", color: "#167340" }}>
            <TrendingUp size={18} />
          </div>
          <div className="stat-body">
            <strong>{conversionRate}%</strong>
            <span>Konversiya</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#b0600018", color: "#b06000" }}>
            <BadgeDollarSign size={18} />
          </div>
          <div className="stat-body">
            <strong>${avgBudget.toFixed(0)}</strong>
            <span>O'rtacha budget</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#1967d218", color: "#1967d2" }}>
            <PieChart size={18} />
          </div>
          <div className="stat-body">
            <strong>{groupEntries.length}</strong>
            <span>Xizmat guruhlari</span>
          </div>
        </div>
      </div>

      {/* Keyword group distribution */}
      <div className="analysis-grid">
        {groupEntries.map(([group, leadsList]) => {
          const Icon = GROUP_ICONS[group] ?? Hash;
          const color = GROUP_COLORS[group] ?? "#6d685f";
          const rev = revenueByGroup.get(group);
          const conv = conversionByGroup.get(group);
          const convPct = conv && conv.leads > 0
            ? Math.round((conv.projects / conv.leads) * 100)
            : 0;
          const pct = leads.length > 0
            ? Math.round((leadsList.length / leads.length) * 100)
            : 0;

          return (
            <div className="kw-section" key={group} style={{ marginBottom: 0 }}>
              <div className="kw-section-header">
                <Icon size={14} style={{ color }} />
                <strong style={{ color }}>{groupLabel(group)}</strong>
                <span className="kw-section-count">{leadsList.length}</span>
              </div>
              <div className="analysis-group-stats">
                <div className="analysis-group-stat">
                  <span>Leadlar</span>
                  <strong>{leadsList.length}</strong>
                  <small>{pct}%</small>
                </div>
                <div className="analysis-group-stat">
                  <span>Daromad</span>
                  <strong>${rev?.paid.toFixed(0) ?? "0"}</strong>
                  <small>/ ${rev?.agreed.toFixed(0) ?? "0"}</small>
                </div>
                <div className="analysis-group-stat">
                  <span>Konversiya</span>
                  <strong>{convPct}%</strong>
                  <small>{conv?.projects ?? 0} loyiha</small>
                </div>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: `${pct}%`,
                    background: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Conversion funnel */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Lead konversiya voronkasi</h2>
            <p>Yangi leaddan to'liq to'langan loyihagacha</p>
          </div>
        </div>
        <div className="funnel-strip">
          {funnel.map((stage) => {
            const widthPct = Math.round((stage.value / maxFunnelValue) * 100);
            return (
              <div className="funnel-step" key={stage.label}>
                <div className="funnel-step-header">
                  <stage.icon size={14} style={{ color: stage.color }} />
                  <span>{stage.label}</span>
                  <strong>{stage.value}</strong>
                </div>
                <div className="funnel-bar-track">
                  <div
                    className="funnel-bar-fill"
                    style={{
                      width: `${Math.max(widthPct, 4)}%`,
                      background: stage.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Revenue by group + Monthly trend + Top keywords in a split */}
      <div className="dashboard-split">
        {/* Revenue by group */}
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Guruhlar bo'yicha daromad</h2>
              <p>Kelishilgan va to'langan summalar</p>
            </div>
          </div>
          <div className="compact-list">
            {Array.from(revenueByGroup.entries())
              .sort(([, a], [, b]) => b.agreed - a.agreed)
              .map(([group, rev]) => {
                const Icon = GROUP_ICONS[group] ?? Hash;
                const color = GROUP_COLORS[group] ?? "#6d685f";
                const paidPct = rev.agreed > 0
                  ? Math.round((rev.paid / rev.agreed) * 100)
                  : 0;
                return (
                  <div className="project-row" key={group}>
                    <div>
                      <strong style={{ color }}>
                        <Icon size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />
                        {groupLabel(group)}
                      </strong>
                      <span>{rev.count} loyiha</span>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <small>${rev.paid.toFixed(0)} / ${rev.agreed.toFixed(0)}</small>
                      <mark style={{ background: `${color}20`, color }}>{paidPct}%</mark>
                    </div>
                  </div>
                );
              })}
            {revenueByGroup.size === 0 && (
              <div className="empty-state">
                <strong>Hali loyiha yo'q</strong>
              </div>
            )}
          </div>
        </article>

        {/* Top keywords + Monthly trend */}
        <article className="panel insight-panel">
          <div className="insight-header">
            <h3>Eng ko'p so'ralgan xizmatlar</h3>
          </div>
          <div className="insight-rows">
            {keywordCounts.map(([kw, count], i) => {
              const pct = leads.length > 0
                ? Math.round((count / leads.length) * 100)
                : 0;
              return (
                <div className="insight-row" key={kw}>
                  <span className="insight-rank">#{i + 1}</span>
                  <div style={{ flex: 1 }}>
                    <span>{kw}</span>
                    <div className="progress" style={{ height: 6, marginTop: 4 }}>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <strong style={{ fontSize: 14 }}>{count}</strong>
                </div>
              );
            })}
            {keywordCounts.length === 0 && (
              <p className="empty-state" style={{ padding: "12px 0" }}>Hali leadlar yo'q</p>
            )}
          </div>

          {/* Monthly lead trend */}
          {monthlyTrend.length > 0 && (
            <>
              <div className="insight-header" style={{ marginTop: 16 }}>
                <h3>Oylik lead trendi</h3>
              </div>
              <div className="monthly-trend-strip">
                {monthlyTrend.map(([month, count]) => {
                  const heightPct = Math.max((count / maxMonthlyLeads) * 100, 8);
                  return (
                    <div className="monthly-trend-bar" key={month}>
                      <span className="monthly-trend-value">{count}</span>
                      <div
                        className="monthly-trend-fill"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="monthly-trend-label">
                        {monthToShort(month)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </article>
      </div>
    </section>
  );
}

function groupLabel(group: string) {
  const labels: Record<string, string> = {
    dizayn: "Dizayn",
    dasturlash: "Dasturlash",
    marketing: "Marketing",
    boshqa: "Boshqa",
  };
  return labels[group] ?? group;
}

function monthToShort(monthStr: string) {
  const [, m] = monthStr.split("-");
  const months: Record<string, string> = {
    "01": "Yan", "02": "Fev", "03": "Mar",
    "04": "Apr", "05": "May", "06": "Iyun",
    "07": "Iyul", "08": "Avg", "09": "Sen",
    "10": "Okt", "11": "Noy", "12": "Dek",
  };
  return months[m] ?? m;
}
