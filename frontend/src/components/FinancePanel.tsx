import { PiggyBank, TrendingUp } from "lucide-react";

import type { Goal, Project } from "../lib/types";

type Props = {
  goals: Goal[];
  projects: Project[];
};

export function FinancePanel({ goals, projects }: Props) {
  const goal = goals[0];
  const saved = goal ? Number(goal.saved_amount) : 0;
  const target = goal ? Number(goal.target_amount) : 1;
  const percent = Math.min(100, Math.round((saved / target) * 100));
  const bestProject = projects
    .map((project) => ({
      ...project,
      hourly: Number(project.agreed_price) / Math.max(1, project.tracked_minutes / 60)
    }))
    .sort((a, b) => b.hourly - a.hourly)[0];

  return (
    <aside className="side-stack">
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
              <span style={{ width: `${percent}%` }} />
            </div>
            <small>{percent}% yig'ildi</small>
          </>
        ) : (
          <div className="empty-state">
            <strong>Maqsad yo'q</strong>
            <span>Moliyaviy maqsad qo'shilsa progress shu yerda chiqadi.</span>
          </div>
        )}
      </section>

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
