import {
  BadgeDollarSign,
  Clock3,
  PiggyBank,
  TrendingUp
} from "lucide-react";

import type { Goal, Project } from "../lib/types";

type Props = {
  goals: Goal[];
  projects: Project[];
  full?: boolean;
};

export function FinancePanel({ goals, projects, full }: Props) {
  const goal = goals[0];
  const saved = goal ? Number(goal.saved_amount) : 0;
  const target = goal ? Number(goal.target_amount) : 1;
  const percent = Math.min(100, Math.round((saved / target) * 100));

  const totalEarned = projects.reduce((sum, p) => sum + Number(p.paid_amount), 0);
  const totalAgreed = projects.reduce((sum, p) => sum + Number(p.agreed_price), 0);
  const totalHours = projects.reduce((sum, p) => sum + Math.round(p.tracked_minutes / 60), 0);
  const avgRate = totalHours > 0 ? totalEarned / totalHours : 0;

  const bestProject = projects
    .map((project) => ({
      ...project,
      hourly: Number(project.agreed_price) / Math.max(1, project.tracked_minutes / 60)
    }))
    .sort((a, b) => b.hourly - a.hourly)[0];

  return (
    <aside className="side-stack">
      {/* Financial summary */}
      <section className="panel finance-summary">
        <div className="panel-header compact">
          <h2>Moliyaviy ko'rsatkich</h2>
          <BadgeDollarSign size={20} />
        </div>
        <div className="finance-stats">
          <div className="finance-stat">
            <span>Jami shartnoma</span>
            <strong>${totalAgreed.toFixed(0)}</strong>
          </div>
          <div className="finance-stat">
            <span>To'langan</span>
            <strong className="text-green">${totalEarned.toFixed(0)}</strong>
          </div>
          <div className="finance-stat">
            <span>Qarzdorlik</span>
            <strong className="text-amber">${Math.max(0, totalAgreed - totalEarned).toFixed(0)}</strong>
          </div>
        </div>
        <div className="insight-progress">
          <div className="insight-progress-header">
            <span>To'lov ko'rsatkichi</span>
            <small>{totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%</small>
          </div>
          <div className="progress">
            <span style={{
              width: `${totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%`,
              background: totalEarned >= totalAgreed ? "#167340" : "#b06000"
            }} />
          </div>
        </div>
        {totalHours > 0 && (
          <div className="finance-footnote">
            <Clock3 size={14} />
            <span>O'rtacha ${avgRate.toFixed(0)}/soat ({totalHours} soat)</span>
          </div>
        )}
      </section>

      {/* Goal */}
      <section className="panel">
        <div className="panel-header compact">
          <h2>Maqsad</h2>
          <PiggyBank size={20} />
        </div>
        {goal ? (
          <>
            <div className="goal-row">
              <strong>{goal.title}</strong>
              <span>
                ${goal.saved_amount} / ${goal.target_amount}
              </span>
            </div>
            <div className="progress">
              <span style={{ width: `${percent}%`, background: percent >= 80 ? "#167340" : percent >= 50 ? "#b06000" : "#1967d2" }} />
            </div>
            <div className="goal-footer">
              <small>{percent}% yig'ildi</small>
              <small>{percent >= 100 ? "✅ Maqsadga erishildi!" : `$${(target - saved).toFixed(0)} qoldi`}</small>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <strong>Maqsad yo'q</strong>
            <span>Moliyaviy maqsad qo'shilsa progress shu yerda chiqadi.</span>
          </div>
        )}
      </section>

      {/* AI advice */}
      <section className="panel">
        <div className="panel-header compact">
          <h2>AI maslahat</h2>
          <TrendingUp size={20} />
        </div>
        <p className="advice">
          {bestProject
            ? `${bestProject.title} hozircha eng foydali yo'nalish: taxminan $${bestProject.hourly.toFixed(
                0
              )}/soat. Shunga o'xshash leadlarga tezroq javob bering.`
            : "Yetarli loyiha ma'lumoti yig'ilgach, tizim foydali yo'nalishlarni ko'rsatadi."}
        </p>
      </section>
    </aside>
  );
}

function FullFinancePanel({
  goal, saved, target, percent,
  totalEarned, totalAgreed, totalHours, avgRate, bestProject
}: {
  goal: Goal | undefined;
  saved: number;
  target: number;
  percent: number;
  totalEarned: number;
  totalAgreed: number;
  totalHours: number;
  avgRate: number;
  bestProject: { title: string; hourly: number } | undefined;
}) {
  return (
    <>
      {/* Hero stats */}
      <div className="finance-hero">
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#eaf7ee" }}>
            <BadgeDollarSign size={24} />
          </div>
          <div>
            <span>Jami shartnoma</span>
            <strong>${totalAgreed.toFixed(0)}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e6ff6a" }}>
            <BadgeDollarSign size={24} />
          </div>
          <div>
            <span>To'langan</span>
            <strong className="text-green">${totalEarned.toFixed(0)}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#fce8e6" }}>
            <BadgeDollarSign size={24} />
          </div>
          <div>
            <span>Qarzdorlik</span>
            <strong className="text-amber">${Math.max(0, totalAgreed - totalEarned).toFixed(0)}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
            <Clock3 size={24} />
          </div>
          <div>
            <span>O'rtacha soatlik</span>
            <strong>${avgRate.toFixed(0)}/soat</strong>
          </div>
        </div>
      </div>

      <div className="finance-full-grid">
        {/* Payment progress */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>To'lov progressi</h2>
            <BadgeDollarSign size={20} />
          </div>
          <div className="finance-large-stat">
            <div>
              <span>To'langan</span>
              <strong className="text-green">${totalEarned.toFixed(0)}</strong>
            </div>
            <div>
              <span>Jami</span>
              <strong>${totalAgreed.toFixed(0)}</strong>
            </div>
          </div>
          <div className="insight-progress">
            <div className="insight-progress-header">
              <span>To'lov ko'rsatkichi</span>
              <small>{totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%</small>
            </div>
            <div className="progress progress-lg">
              <span style={{
                width: `${totalAgreed > 0 ? Math.round((totalEarned / totalAgreed) * 100) : 0}%`,
                background: totalEarned >= totalAgreed ? "#167340" : "#b06000"
              }} />
            </div>
          </div>
          {totalHours > 0 && (
            <div className="finance-footnote">
              <Clock3 size={14} />
              <span>{totalHours} soat ishlangan, o'rtacha ${avgRate.toFixed(0)}/soat</span>
            </div>
          )}
        </section>

        {/* Goal */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>Maqsad</h2>
            <PiggyBank size={20} />
          </div>
          {goal ? (
            <>
              <div className="goal-row">
                <strong>{goal.title}</strong>
                <span>
                  ${goal.saved_amount} / ${goal.target_amount}
                </span>
              </div>
              <div className="progress progress-lg">
                <span style={{ width: `${percent}%`, background: percent >= 80 ? "#167340" : percent >= 50 ? "#b06000" : "#1967d2" }} />
              </div>
              <div className="goal-footer">
                <small>{percent}% yig'ildi</small>
                <small>{percent >= 100 ? "✅ Maqsadga erishildi!" : `$${(target - saved).toFixed(0)} qoldi`}</small>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <strong>Maqsad yo'q</strong>
              <span>Moliyaviy maqsad qo'shilsa progress shu yerda chiqadi.</span>
            </div>
          )}
        </section>

        {/* AI advice */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>AI tahlil</h2>
            <TrendingUp size={20} />
          </div>
          <p className="advice">
            {bestProject
              ? `${bestProject.title} hozircha eng foydali yo'nalish: taxminan $${bestProject.hourly.toFixed(
                  0
                )}/soat. Shunga o'xshash leadlarga tezroq javob bering.`
              : "Yetarli loyiha ma'lumoti yig'ilgach, tizim foydali yo'nalishlarni ko'rsatadi."}
          </p>
        </section>
      </div>
    </>
  );
}
