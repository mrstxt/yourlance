import {
  Award,
  BadgeDollarSign,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Hash,
  LoaderCircle,
  Palette,
  PiggyBank,
  Star,
  Terminal,
  ThumbsUp,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";

import { getPortfolio } from "../lib/api";
import type { PortfolioItem } from "../lib/types";

type Props = {
  onRefetch?: () => void;
};

const GROUP_COLORS: Record<string, string> = {
  dizayn: "#af52de",
  dasturlash: "#1967d2",
  marketing: "#d97706",
};

const GROUP_ICONS: Record<string, typeof Palette> = {
  dizayn: Palette,
  dasturlash: Terminal,
  marketing: TrendingUp,
};

const PAYMENT_TYPE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  "to'liq": { label: "To'liq", color: "#248a3d", bg: "#e8f8ee" },
  "oldindan": { label: "Oldindan", color: "#0071e3", bg: "#e8f0fe" },
  "bosqichma-bosqich": { label: "Bosqichma-bosqich", color: "#d97706", bg: "#fef3c7" },
};

function getPaymentConfig(paymentType: string) {
  return PAYMENT_TYPE_CONFIG[paymentType.toLowerCase()] ?? { label: paymentType, color: "#6e6e73", bg: "rgba(0,0,0,0.04)" };
}

export function PortfolioView({ onRefetch }: Props) {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPortfolio()
      .then((data) => { if (active) setItems(data); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) {
    return (
      <section className="panel" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 300 }}>
        <div className="loading-state">
          <LoaderCircle className="spin" size={22} />
          <span>Yuklanmoqda...</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel">
        <div className="error-banner">{error}</div>
      </section>
    );
  }

  // Stats
  const totalEarned = items.reduce((s, i) => s + i.paid_amount, 0);
  const totalAgreed = items.reduce((s, i) => s + i.agreed_price, 0);
  const totalUpfront = items.reduce((s, i) => s + i.paid_upfront, 0);
  const totalRemaining = items.reduce((s, i) => s + i.remaining, 0);
  const totalProjects = items.length;
  const fullyPaid = items.filter((i) => i.remaining <= 0).length;
  const avgRating = items.filter((i) => i.client_rating).reduce((s, i) => s + (i.client_rating ?? 0), 0) / Math.max(1, items.filter((i) => i.client_rating).length);
  const avgDays = items.filter((i) => i.days_taken).reduce((s, i) => s + (i.days_taken ?? 0), 0) / Math.max(1, items.filter((i) => i.days_taken).length);
  const totalHours = items.reduce((s, i) => s + i.hours_tracked, 0);
  const overallPct = totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0;

  // Group breakdown
  const groups = new Map<string, { count: number; revenue: number; hours: number; agreed: number; paid: number }>();
  for (const item of items) {
    const g = item.keyword_group || "unknown";
    const cur = groups.get(g) ?? { count: 0, revenue: 0, hours: 0, agreed: 0, paid: 0 };
    cur.count++;
    cur.revenue += item.paid_amount;
    cur.agreed += item.agreed_price;
    cur.paid += item.paid_amount;
    cur.hours += item.hours_tracked;
    groups.set(g, cur);
  }

  // Payment type distribution
  const paymentTypeCount = new Map<string, number>();
  for (const item of items) {
    const pt = item.payment_type?.toLowerCase() || "to'liq";
    paymentTypeCount.set(pt, (paymentTypeCount.get(pt) || 0) + 1);
  }

  return (
    <div className="portfolio-shell">
      {/* Hero stats */}
      <div className="portfolio-hero">
        <div className="portfolio-hero-card">
          <div className="portfolio-hero-icon" style={{ background: "#e8f0fe" }}>
            <Award size={22} />
          </div>
          <div>
            <strong>{totalProjects}</strong>
            <span>Bajarilgan loyihalar</span>
          </div>
        </div>
        <div className="portfolio-hero-card">
          <div className="portfolio-hero-icon" style={{ background: "#e8f8ee" }}>
            <BadgeDollarSign size={22} />
          </div>
          <div>
            <strong>${totalEarned.toFixed(0)}</strong>
            <span>Jami daromad</span>
          </div>
        </div>
        <div className="portfolio-hero-card">
          <div className="portfolio-hero-icon" style={{ background: "#f3e8ff" }}>
            <Banknote size={22} />
          </div>
          <div>
            <strong>${totalUpfront.toFixed(0)}</strong>
            <span>Avans to'lovlar</span>
          </div>
        </div>
        <div className="portfolio-hero-card">
          <div className="portfolio-hero-icon" style={{ background: "#fef3c7" }}>
            <PiggyBank size={22} />
          </div>
          <div>
            <strong>{fullyPaid}/{totalProjects}</strong>
            <span>To'liq to'langan</span>
            <small style={{ color: "#6e6e73", fontSize: 11 }}>{overallPct}% umumiy</small>
          </div>
        </div>
      </div>

      {/* Payment progress bar */}
      {totalAgreed > 0 && (
        <div className="payment-donut-bar">
          <div className="payment-donut-bar-track" style={{ height: 14 }}>
            <div
              className="payment-donut-bar-fill"
              style={{ width: `${overallPct}%`, background: "linear-gradient(90deg, #248a3d, #30d158)" }}
            />
          </div>
          <div className="payment-donut-bar-labels">
            <span>
              <span style={{ color: "#248a3d" }}>●</span>
              To'langan: ${totalEarned.toFixed(0)}
            </span>
            <span>
              <span style={{ color: "#d97706" }}>●</span>
              Qarzdorlik: ${totalRemaining.toFixed(0)}
            </span>
            <span>
              <span style={{ color: "#6e6e73" }}>●</span>
              Shartnoma: ${totalAgreed.toFixed(0)}
            </span>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="panel">
          <div className="empty-state empty-state-tall">
            <Award size={36} style={{ opacity: 0.3, marginBottom: 8 }} />
            <strong>Portfolioda ish yo'q</strong>
            <span>To'liq topshirilgan va tasdiqlangan loyihalar bu yerda ko'rinadi.</span>
          </div>
        </div>
      ) : (
        <div className="portfolio-content">
          {/* Group breakdown */}
          <div className="panel portfolio-group-summary">
            <div className="panel-header compact">
              <h2>Yo'nalishlar bo'yicha</h2>
            </div>
            <div className="portfolio-group-grid">
              {Array.from(groups.entries()).map(([group, data]) => {
                const Icon = GROUP_ICONS[group] ?? Hash;
                const color = GROUP_COLORS[group] ?? "#6d685f";
                const pct = totalProjects > 0 ? Math.round((data.count / totalProjects) * 100) : 0;
                const grpPct = data.agreed > 0 ? Math.round((data.paid / data.agreed) * 100) : 0;
                return (
                  <div key={group} className="portfolio-group-card" style={{ borderTopColor: color }}>
                    <div className="portfolio-group-top">
                      <Icon size={16} style={{ color }} />
                      <strong style={{ color }}>{group === "unknown" ? "Boshqa" : group}</strong>
                      <span className="portfolio-group-pct">{pct}%</span>
                    </div>
                    <div className="portfolio-group-stats">
                      <span><strong>{data.count}</strong> loyiha</span>
                      <span><strong>${data.agreed.toFixed(0)}</strong> shartnoma</span>
                      <span><strong>${data.paid.toFixed(0)}</strong> to'lov</span>
                    </div>
                    <div className="portfolio-group-stats">
                      <span><strong>{data.hours.toFixed(0)}</strong> soat</span>
                      <span><strong>${grpPct}%</strong> to'langan</span>
                    </div>
                    <div className="progress">
                      <span style={{ width: `${grpPct}%`, background: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment type distribution */}
          {paymentTypeCount.size > 1 && (
            <div className="panel" style={{ padding: "14px 18px" }}>
              <div className="panel-header compact">
                <h2>To'lov turlari</h2>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {Array.from(paymentTypeCount.entries()).map(([type, count]) => {
                  const config = getPaymentConfig(type);
                  return (
                    <div
                      key={type}
                      style={{
                        background: config.bg,
                        color: config.color,
                        borderRadius: 999,
                        padding: "6px 14px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      <span style={{ fontWeight: 800 }}>{count}</span>
                      {config.label}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Portfolio grid */}
          <div className="portfolio-grid">
            {items.map((item) => {
              const GroupIcon = GROUP_ICONS[item.keyword_group ?? ""] ?? Hash;
              const groupColor = GROUP_COLORS[item.keyword_group ?? ""] ?? "#6d685f";
              const isFullyPaid = item.remaining <= 0;
              const payConfig = getPaymentConfig(item.payment_type);

              return (
                <article key={item.id} className="portfolio-card" style={{ borderTopColor: groupColor }}>
                  {/* Card header */}
                  <div className="portfolio-card-header">
                    <div className="portfolio-card-title">
                      <strong>{item.title}</strong>
                      <span>{item.client_name}</span>
                    </div>
                    <div className="portfolio-card-group" style={{ background: `${groupColor}15`, color: groupColor }}>
                      <GroupIcon size={13} />
                      {item.keyword_group || "Boshqa"}
                    </div>
                  </div>

                  {/* Payment status row */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span
                      style={{
                        background: payConfig.bg,
                        color: payConfig.color,
                        borderRadius: 999,
                        padding: "3px 10px",
                        fontSize: 11,
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <BadgeDollarSign size={11} />
                      {payConfig.label}
                    </span>
                    {item.paid_upfront > 0 && (
                      <span
                        style={{
                          background: "#f3e8ff",
                          color: "#af52de",
                          borderRadius: 999,
                          padding: "3px 10px",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Banknote size={11} />
                        Avans ${item.paid_upfront.toFixed(0)}
                      </span>
                    )}
                    {isFullyPaid && (
                      <span
                        style={{
                          background: "#e8f8ee",
                          color: "#248a3d",
                          borderRadius: 999,
                          padding: "3px 10px",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <CheckCircle2 size={11} />
                        To'liq to'langan
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  {item.description && (
                    <p className="portfolio-card-desc">{item.description}</p>
                  )}

                  {/* Payment progress bar */}
                  <div style={{ marginTop: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                      <span style={{ color: "#248a3d", fontWeight: 600 }}>${item.paid_amount.toFixed(0)}</span>
                      <span style={{ color: isFullyPaid ? "#248a3d" : "#d97706", fontWeight: 600 }}>
                        {isFullyPaid ? "✅" : `$${item.remaining.toFixed(0)} qoldi`}
                      </span>
                    </div>
                    <div className="progress progress-lg">
                      <span
                        style={{
                          width: `${item.payment_pct}%`,
                          background: isFullyPaid ? "#248a3d" : item.payment_pct > 50 ? "#d97706" : "#0071e3",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                      <span style={{ color: "#6e6e73" }}>${item.agreed_price.toFixed(0)} shartnoma</span>
                      <span style={{ color: "#6e6e73", fontWeight: 600 }}>{item.payment_pct}%</span>
                    </div>
                  </div>

                  {/* Stats row */}
                  <div className="portfolio-card-stats">
                    {item.days_taken != null && (
                      <div className="portfolio-stat">
                        <CalendarDays size={13} />
                        <strong>{item.days_taken}</strong>
                        <small>kun</small>
                      </div>
                    )}
                    {item.hours_tracked > 0 && (
                      <div className="portfolio-stat">
                        <Clock3 size={13} />
                        <strong>{item.hours_tracked.toFixed(0)}</strong>
                        <small>soat</small>
                      </div>
                    )}
                    {item.hours_tracked > 0 && item.paid_amount > 0 && (
                      <div className="portfolio-stat">
                        <BadgeDollarSign size={13} />
                        <strong>${(item.paid_amount / Math.max(1, item.hours_tracked)).toFixed(0)}</strong>
                        <small>/soat</small>
                      </div>
                    )}
                    {item.client_rating != null && item.client_rating > 0 && (
                      <div className="portfolio-stat portfolio-stat-rating">
                        <Star size={13} />
                        <strong>{item.client_rating}</strong>
                        <small>/ 5</small>
                      </div>
                    )}
                  </div>

                  {/* Client feedback */}
                  {item.client_feedback && (
                    <div className="portfolio-feedback">
                      <ThumbsUp size={13} />
                      <q>{item.client_feedback}</q>
                    </div>
                  )}

                  {/* Footer */}
                  <div className="portfolio-card-footer">
                    <div className="portfolio-card-meta">
                      <UserRound size={12} />
                      <span>{item.client_name}</span>
                    </div>
                    <span className="portfolio-date">
                      {item.completed_at
                        ? new Date(item.completed_at).toLocaleDateString("uz-UZ", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })
                        : item.delivery_date
                          ? new Date(item.delivery_date).toLocaleDateString("uz-UZ", {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })
                          : ""}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Timeline section */}
          <div className="panel">
            <div className="panel-header compact">
              <h2>Vaqt chizig'i</h2>
              <CalendarDays size={20} />
            </div>
            <div className="portfolio-timeline">
              {items
                .sort((a, b) => {
                  const da = a.completed_at ?? a.delivery_date ?? "";
                  const db = b.completed_at ?? b.delivery_date ?? "";
                  return db.localeCompare(da);
                })
                .slice(0, 20)
                .map((item, index) => {
                  const GroupIcon = GROUP_ICONS[item.keyword_group ?? ""] ?? Hash;
                  const groupColor = GROUP_COLORS[item.keyword_group ?? ""] ?? "#6d685f";
                  const dateStr = item.completed_at ?? item.delivery_date;
                  return (
                    <div key={item.id} className="portfolio-timeline-row">
                      <div className="portfolio-timeline-marker" style={{ borderColor: groupColor }}>
                        <span className="portfolio-timeline-num">{index + 1}</span>
                      </div>
                      <div className="portfolio-timeline-body">
                        <div className="portfolio-timeline-top">
                          <strong>{item.title}</strong>
                          <mark style={{ background: `${groupColor}15`, color: groupColor }}>
                            <GroupIcon size={11} />
                            {item.keyword_group || "Boshqa"}
                          </mark>
                        </div>
                        <div className="portfolio-timeline-meta">
                          <span>
                            <UserRound size={12} />
                            {item.client_name}
                          </span>
                          <span>
                            <BadgeDollarSign size={12} />
                            ${item.paid_amount.toFixed(0)}
                            {item.remaining > 0 && (
                              <small style={{ color: "#d97706" }}> (${item.remaining.toFixed(0)} qoldi)</small>
                            )}
                          </span>
                          {item.paid_upfront > 0 && (
                            <span>
                              <Banknote size={12} />
                              Avans ${item.paid_upfront.toFixed(0)}
                            </span>
                          )}
                          {item.days_taken != null && (
                            <span>
                              <CalendarDays size={12} />
                              {item.days_taken} kun
                            </span>
                          )}
                          {item.hours_tracked > 0 && (
                            <span>
                              <Clock3 size={12} />
                              {item.hours_tracked.toFixed(0)} soat
                            </span>
                          )}
                          {item.client_rating != null && item.client_rating > 0 && (
                            <span>
                              <Star size={12} />
                              {item.client_rating}/5
                            </span>
                          )}
                        </div>
                        {dateStr && (
                          <small className="portfolio-timeline-date">
                            {new Date(dateStr).toLocaleDateString("uz-UZ", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                          </small>
                        )}
                        {item.client_feedback && (
                          <div className="portfolio-timeline-feedback">
                            <q>{item.client_feedback}</q>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* AI summary */}
      {items.length >= 2 && (
        <div className="panel portfolio-insights">
          <div className="panel-header compact">
            <h2>Portfolio tahlili</h2>
            <TrendingUp size={20} />
          </div>
          <div className="portfolio-insight-grid">
            <div className="portfolio-insight-card">
              <strong>O'rtacha vaqt</strong>
              <span>{avgDays > 0 ? `${avgDays.toFixed(0)} kun` : "Ma'lumot yo'q"}</span>
              <small>Loyihani yakunlash</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>{totalProjects > 0 ? `$${(totalEarned / totalProjects).toFixed(0)}` : "—"}</strong>
              <span>O'rtacha loyiha narxi</span>
              <small>{totalHours > 0 ? `$${(totalEarned / totalHours).toFixed(0)}/soat` : ""}</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>{avgRating > 0 ? `${avgRating.toFixed(1)} ⭐` : "—"}</strong>
              <span>Mijozlar reytingi</span>
              <small>{items.filter((i) => i.client_feedback).length} ta fikr</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>{items.filter((i) => i.days_taken != null && i.days_taken <= 7).length}</strong>
              <span>1 haftada topshirilgan</span>
              <small>{totalProjects > 0 ? `${Math.round((items.filter(i => i.days_taken != null && i.days_taken <= 7).length / totalProjects) * 100)}% tez yetkazish` : ""}</small>
            </div>
          </div>
          {/* Payment insight */}
          <div className="portfolio-insight-grid" style={{ marginTop: 10 }}>
            <div className="portfolio-insight-card">
              <strong>{overallPct}%</strong>
              <span>To'lov ko'rsatkichi</span>
              <small>${totalEarned.toFixed(0)} / ${totalAgreed.toFixed(0)}</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>${totalUpfront.toFixed(0)}</strong>
              <span>Avans</span>
              <small>{totalAgreed > 0 ? `${Math.round(totalUpfront / totalAgreed * 100)}% shartnomadan` : ""}</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>${totalRemaining.toFixed(0)}</strong>
              <span>Qarzdorlik</span>
              <small>{items.filter(i => i.remaining > 0).length} ta loyihada</small>
            </div>
            <div className="portfolio-insight-card">
              <strong>{totalProjects > 0 ? `${(fullyPaid / totalProjects * 100).toFixed(0)}%` : "—"}</strong>
              <span>To'liq to'langan</span>
              <small>{fullyPaid} / {totalProjects} loyiha</small>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
