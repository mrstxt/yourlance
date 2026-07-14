import {
  BadgeDollarSign,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Clock,
  CreditCard,
  Hash,
  Landmark,
  LoaderCircle,
  Palette,
  Percent,
  PiggyBank,
  Target,
  Terminal,
  Timer,
  TrendingUp,
  Wallet,
  Zap
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getPaymentBreakdown } from "../lib/api";
import type { PaymentBreakdown } from "../lib/types";

const GROUP_CONFIG: Record<string, { label: string; icon: typeof Hash; color: string; bg: string }> = {
  dizayn: { label: "Dizayn", icon: Palette, color: "#af52de", bg: "rgba(175,82,222,0.08)" },
  dasturlash: { label: "Dasturlash", icon: Terminal, color: "#1967d2", bg: "rgba(25,103,210,0.08)" },
  marketing: { label: "Marketing", icon: TrendingUp, color: "#d97706", bg: "rgba(217,119,6,0.08)" },
  nomalum: { label: "Guruhsiz", icon: Hash, color: "#6d685f", bg: "rgba(109,104,95,0.08)" },
};

const MONTH_NAMES = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

function getGroupConfig(group: string | null | undefined) {
  return GROUP_CONFIG[group ?? "nomalum"] ?? GROUP_CONFIG["nomalum"];
}

function formatCurrency(n: number) {
  if (n >= 1000) {
    return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + "k";
  }
  return n.toFixed(0);
}

export function PaymentBreakdownView({ onRefetch }: { onRefetch?: () => void }) {
  const [data, setData] = useState<PaymentBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPaymentBreakdown()
      .then((d) => { if (active) setData(d); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Xato"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const toggleProject = (id: string) => {
    setExpandedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const sortedByPaid = useMemo(() => {
    if (!data) return [];
    return [...data.projects].sort((a, b) => b.paid_amount - a.paid_amount);
  }, [data]);

  const sortedByDebt = useMemo(() => {
    if (!data) return [];
    return [...data.projects].filter((p) => p.remaining > 0).sort((a, b) => b.remaining - a.remaining);
  }, [data]);

  const donutData = useMemo(() => {
    if (!data || data.total_agreed === 0) return { earnedPct: 0, debtPct: 0 };
    const earnedPct = Math.round((data.total_paid / data.total_agreed) * 100);
    return { earnedPct, debtPct: 100 - earnedPct };
  }, [data]);

  if (loading) {
    return (
      <div className="panel">
        <div className="chart-loading"><LoaderCircle className="spin" size={18} /></div>
      </div>
    );
  }

  if (error) {
    return <div className="error-banner">{error}</div>;
  }

  if (!data || data.projects.length === 0) {
    return (
      <div className="panel">
        <div className="panel-header compact">
          <h2>To'lovlar tahlili</h2>
          <BadgeDollarSign size={20} />
        </div>
        <div className="empty-state">
          <strong>Loyihalar yo'q</strong>
          <span>Loyiha qo'shilgandan so'ng to'lov tahlili ko'rinadi</span>
        </div>
      </div>
    );
  }

  return (
    <div className="payment-dashboard">
      {/* ===== HERO: Donut + Key Metrics ===== */}
      <div className="payment-hero">
        <div className="payment-hero-donut-wrap">
          <PaymentDonutChart
            totalEarned={data.total_paid}
            totalDebt={data.total_debt}
            totalAgreed={data.total_agreed}
          />
        </div>
        <div className="payment-hero-metrics">
          <div className="payment-hero-metric prime">
            <span>Jami shartnoma</span>
            <strong>${formatCurrency(data.total_agreed)}</strong>
            <small>{data.total_projects} loyiha</small>
          </div>
          <div className="payment-hero-metric earned">
            <span>To'langan</span>
            <strong>${formatCurrency(data.total_paid)}</strong>
            <small>{data.paid_project_count} loyihadan</small>
          </div>
          <div className="payment-hero-metric debt">
            <span>Qarzdorlik</span>
            <strong>${formatCurrency(data.total_debt)}</strong>
            <small>{data.debt_project_count} loyihada</small>
          </div>
          <div className="payment-hero-metric done">
            <span>To'liq to'langan</span>
            <strong>{data.fully_paid_count}</strong>
            <small>{data.total_projects} loyihadan</small>
          </div>
        </div>
      </div>

      {/* ===== DONUT LEGEND + Overall % ===== */}
      <div className="payment-donut-bar">
        <div className="payment-donut-bar-track">
          <span className="payment-donut-bar-fill" style={{ width: `${donutData.earnedPct}%` }} />
        </div>
        <div className="payment-donut-bar-labels">
          <span style={{ color: "#248a3d" }}>
            <CheckCircle2 size={12} />
            {donutData.earnedPct}% to'langan
          </span>
          <span style={{ color: "#d97706" }}>
            <Timer size={12} />
            {donutData.debtPct}% qarzdorlik
          </span>
        </div>
      </div>

      {/* ===== GROUP BREAKDOWN ===== */}
      {data.group_totals.length > 0 && (
        <div className="panel">
          <div className="panel-header compact">
            <h2>Guruhlar bo'yicha</h2>
            <BarChart3 size={18} />
          </div>
          <div className="payment-groups">
            {data.group_totals.map((gt) => {
              const cfg = getGroupConfig(gt.group);
              const GIcon = cfg.icon;
              return (
                <div key={gt.group} className="payment-group-card" style={{ borderTopColor: cfg.color }}>
                  <div className="payment-group-header">
                    <GIcon size={16} style={{ color: cfg.color }} />
                    <strong>{cfg.label}</strong>
                    <span className="payment-group-count">{gt.project_count}</span>
                  </div>
                  <div className="payment-group-stats">
                    <div className="payment-group-stat">
                      <span>Shartnoma</span>
                      <strong>${formatCurrency(gt.total_agreed)}</strong>
                    </div>
                    <div className="payment-group-stat">
                      <span>To'langan</span>
                      <strong style={{ color: "#248a3d" }}>${formatCurrency(gt.total_paid)}</strong>
                    </div>
                    <div className="payment-group-stat">
                      <span>Qarzdorlik</span>
                      <strong style={{ color: "#d97706" }}>${formatCurrency(gt.total_remaining)}</strong>
                    </div>
                  </div>
                  <div className="payment-group-progress-wrap">
                    <div className="payment-group-progress">
                      <span style={{ width: `${gt.paid_pct}%`, background: cfg.color }} />
                    </div>
                    <span className="payment-group-pct">{gt.paid_pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== PROJECT LIST ===== */}
      <div className="panel">
        <div className="panel-header compact">
          <div>
            <h2>Loyihalar kesimida</h2>
            <p>Barcha loyihalar to'lov holati bilan</p>
          </div>
          <Wallet size={18} />
        </div>

        {sortedByPaid.length === 0 ? (
          <div className="empty-state empty-state-tall">
            <strong>Loyihalar yo'q</strong>
            <span>Hali hech qanday loyiha qo'shilmagan</span>
          </div>
        ) : (
          <div className="payment-project-list">
            {sortedByPaid.map((p) => {
              const cfg = getGroupConfig(p.keyword_group);
              const GIcon = cfg.icon;
              const isExpanded = expandedProjects.has(p.project_id);

              return (
                <div key={p.project_id} className="payment-project-card">
                  <button className="payment-project-main" onClick={() => toggleProject(p.project_id)}>
                    <div className="payment-project-left">
                      <div className="payment-project-icon" style={{ background: cfg.bg, color: cfg.color }}>
                        <GIcon size={16} />
                      </div>
                      <div className="payment-project-info">
                        <strong>{p.project_title}</strong>
                        <span>{p.client_name}</span>
                      </div>
                    </div>
                    <div className="payment-project-right">
                      <div className="payment-project-amounts">
                        <span className="payment-project-paid-text">+${p.paid_amount.toFixed(0)}</span>
                        {p.remaining > 0 && (
                          <span className="payment-project-debt-text">${p.remaining.toFixed(0)} qoldi</span>
                        )}
                      </div>
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </button>

                  {/* Compact progress bar */}
                  <div className="payment-project-progress">
                    <div className="payment-project-progress-bar">
                      <span style={{
                        width: `${p.payment_pct}%`,
                        background: p.remaining === 0 ? "#248a3d" : p.payment_pct > 50 ? "#d97706" : "#d70015"
                      }} />
                    </div>
                  </div>

                  {/* Expandable details */}
                  {isExpanded && (
                    <div className="payment-project-details">
                      <div className="payment-project-detail-grid">
                        <div className="payment-project-detail-item">
                          <CreditCard size={13} />
                          <span>To'lov turi</span>
                          <strong>{p.payment_type}</strong>
                        </div>
                        <div className="payment-project-detail-item">
                          <Landmark size={13} />
                          <span>Avans</span>
                          <strong>${p.paid_upfront.toFixed(0)}</strong>
                        </div>
                        <div className="payment-project-detail-item">
                          <Percent size={13} />
                          <span>To'lov foizi</span>
                          <strong>{p.client_payment_pct}%</strong>
                        </div>
                        <div className="payment-project-detail-item">
                          <Timer size={13} />
                          <span>Soat</span>
                          <strong>{p.tracked_hours}h</strong>
                        </div>
                      </div>
                      <div className="payment-project-status-row">
                        <span className={`payment-status-tag ${p.remaining === 0 ? "paid" : p.payment_pct > 0 ? "partial" : "pending"}`}>
                          {p.remaining === 0 ? "✅ To'liq to'langan" : p.payment_pct > 0 ? "🔄 Qisman" : "⏳ To'lanmagan"}
                        </span>
                        <span className="payment-project-agreed">Shartnoma: ${p.agreed_price.toFixed(0)}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== DEBT FOCUS ===== */}
      {sortedByDebt.length > 0 && (
        <div className="panel">
          <div className="panel-header compact">
            <div>
              <h2>Qarzdorlik fokusi</h2>
              <p>Eng katta qarzdor loyihalar</p>
            </div>
            <Target size={18} />
          </div>
          <div className="payment-focus-list">
            {sortedByDebt.slice(0, 5).map((p) => {
              const cfg = getGroupConfig(p.keyword_group);
              return (
                <div key={`debt-${p.project_id}`} className="payment-focus-row">
                  <div className="payment-focus-info">
                    <strong>{p.project_title}</strong>
                    <span>{p.client_name}</span>
                  </div>
                  <div className="payment-focus-amounts">
                    <div className="payment-focus-bar">
                      <span className="payment-focus-bar-fill" style={{ width: `${p.payment_pct}%` }} />
                    </div>
                    <div className="payment-focus-values">
                      <span className="payment-focus-paid">+${p.paid_amount.toFixed(0)}</span>
                      <span className="payment-focus-debt" style={{ color: cfg.color }}>${p.remaining.toFixed(0)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== MONTHLY TIMELINE ===== */}
      {data.monthly.length > 0 && (
        <div className="panel">
          <div className="panel-header compact">
            <div>
              <h2>Oylik tushumlar</h2>
              <p>Kirim va chiqim dinamikasi</p>
            </div>
            <TrendingUp size={18} />
          </div>
          <div className="payment-monthly-timeline">
            {data.monthly.filter(m => m.income > 0 || m.expense > 0).map((m, idx) => {
              const [year, monthNum] = m.month.split("-");
              const monthName = MONTH_NAMES[parseInt(monthNum) - 1];
              const maxIncome = Math.max(...data.monthly.map((x) => x.income), 1);
              const incomePct = (m.income / maxIncome) * 100;
              const balance = m.income - m.expense;

              return (
                <div key={m.month} className="payment-month-timeline-item">
                  <div className="payment-month-timeline-marker">
                    <span className="payment-month-timeline-num">{parseInt(monthNum)}</span>
                  </div>
                  <div className="payment-month-timeline-body">
                    <div className="payment-month-timeline-top">
                      <strong>{monthName}</strong>
                      <span className="payment-month-timeline-year">{year}</span>
                    </div>
                    <div className="payment-month-timeline-bars">
                      <div className="payment-month-timeline-bar-row">
                        <div className="payment-month-timeline-bar-label">
                          <BadgeDollarSign size={11} />
                          <span>Kirim</span>
                        </div>
                        <div className="payment-month-timeline-bar-track">
                          <span className="payment-month-timeline-bar-fill income" style={{ width: `${Math.max(4, incomePct)}%` }} />
                        </div>
                        <strong className="payment-month-timeline-value income">+${m.income.toFixed(0)}</strong>
                      </div>
                      {m.expense > 0 && (
                        <div className="payment-month-timeline-bar-row">
                          <div className="payment-month-timeline-bar-label">
                            <CircleDollarSign size={11} />
                            <span>Chiqim</span>
                          </div>
                          <div className="payment-month-timeline-bar-track">
                            <span className="payment-month-timeline-bar-fill expense" style={{ width: `${Math.max(4, (m.expense / maxIncome) * 100)}%` }} />
                          </div>
                          <strong className="payment-month-timeline-value expense">-${m.expense.toFixed(0)}</strong>
                        </div>
                      )}
                    </div>
                    <div className="payment-month-timeline-footer">
                      <span className={`payment-month-balance ${balance >= 0 ? "positive" : "negative"}`}>
                        {balance >= 0 ? "+" : ""}${balance.toFixed(0)} balans
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== INSIGHT CARDS ===== */}
      <div className="payment-insight-strip">
        <div className="payment-insight-card">
          <PiggyBank size={18} style={{ color: "#248a3d" }} />
          <div>
            <span>Eng katta loyiha</span>
            <strong>${data.projects.sort((a, b) => b.agreed_price - a.agreed_price)[0]?.agreed_price.toFixed(0)}</strong>
            <small>{data.projects.sort((a, b) => b.agreed_price - a.agreed_price)[0]?.project_title}</small>
          </div>
        </div>
        <div className="payment-insight-card">
          <Zap size={18} style={{ color: "#1967d2" }} />
          <div>
            <span>O'rtacha to'lov</span>
            <strong>${(data.total_paid / Math.max(1, data.paid_project_count)).toFixed(0)}</strong>
            <small>to'langan loyiha uchun</small>
          </div>
        </div>
        <div className="payment-insight-card">
          <Clock size={18} style={{ color: "#d97706" }} />
          <div>
            <span>To'liq to'langan</span>
            <strong>{data.fully_paid_count}/{data.total_projects}</strong>
            <small>{data.total_projects > 0 ? Math.round((data.fully_paid_count / data.total_projects) * 100) : 0}% loyiha</small>
          </div>
        </div>
        <div className="payment-insight-card">
          <Percent size={18} style={{ color: "#af52de" }} />
          <div>
            <span>Umumiy progress</span>
            <strong>{data.overall_pct}%</strong>
            <small>${formatCurrency(data.total_paid)} / ${formatCurrency(data.total_agreed)}</small>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Donut Chart Sub-component ──

function PaymentDonutChart({
  totalEarned,
  totalDebt,
  totalAgreed,
}: {
  totalEarned: number;
  totalDebt: number;
  totalAgreed: number;
}) {
  if (totalAgreed === 0) {
    return (
      <div className="payment-donut-shell">
        <div className="chart-empty">
          <span>Ma'lumot yo'q</span>
        </div>
      </div>
    );
  }

  const earnedPct = Math.round((totalEarned / totalAgreed) * 100);
  const debtPct = 100 - earnedPct;
  const size = 140;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const earnedOffset = circumference - (earnedPct / 100) * circumference;
  const debtOffset = circumference - ((earnedPct + debtPct) / 100) * circumference;

  return (
    <div className="payment-donut-shell">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Debt arc (background) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f1ece3"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={debtOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        {/* Earned arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#248a3d"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={earnedOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="payment-donut-arc"
        />
        <text
          x={size / 2}
          y={size / 2 - 6}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={28}
          fontWeight={800}
          fill="#248a3d"
        >
          {earnedPct}%
        </text>
        <text
          x={size / 2}
          y={size / 2 + 14}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={11}
          fill="#6d685f"
          fontWeight={600}
        >
          To'langan
        </text>
      </svg>
      <div className="payment-donut-shell-legend">
        <div className="payment-donut-shell-row">
          <span className="payment-donut-dot" style={{ background: "#248a3d" }} />
          <span>To'langan</span>
          <strong>${totalEarned.toFixed(0)}</strong>
        </div>
        <div className="payment-donut-shell-row">
          <span className="payment-donut-dot" style={{ background: "#f1ece3" }} />
          <span>Qarzdorlik</span>
          <strong style={{ color: "#d97706" }}>${totalDebt.toFixed(0)}</strong>
        </div>
      </div>
    </div>
  );
}
