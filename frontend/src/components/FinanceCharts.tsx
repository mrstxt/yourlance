import { PiggyBank, TrendingDown, TrendingUp } from "lucide-react";

import type { MonthlySummary } from "../lib/types";

// ── Monthly Income/Expense Bar Chart ──

type BarChartProps = {
  data: MonthlySummary[];
};

export function MonthlyBarChart({ data }: BarChartProps) {
  if (!data.length) {
    return (
      <div className="chart-empty">
        <span>Oylik ma'lumot yetarli emas</span>
      </div>
    );
  }

  const allValues = data.flatMap((d) => [d.income, d.expense]);
  const maxVal = Math.max(...allValues, 1);
  const chartHeight = 180;
  const barWidth = Math.max(20, Math.min(36, 320 / data.length - 8));

  return (
    <div className="monthly-chart">
      <div className="chart-legend">
        <span className="chart-legend-item">
          <span className="legend-dot income" />
          Kirim
        </span>
        <span className="chart-legend-item">
          <span className="legend-dot expense" />
          Chiqim
        </span>
      </div>
      <svg
        viewBox={`0 0 ${data.length * (barWidth + 8) + 20} ${chartHeight + 30}`}
        className="chart-svg"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Y axis labels */}
        <text x="4" y="14" className="chart-y-label">{maxVal.toFixed(0)}$</text>
        <text x="4" y={chartHeight / 2 + 4} className="chart-y-label">{(maxVal / 2).toFixed(0)}$</text>
        <text x="4" y={chartHeight + 4} className="chart-y-label">0</text>

        {data.map((d, i) => {
          const x = i * (barWidth + 8) + 14;
          const incomeH = (d.income / maxVal) * chartHeight;
          const expenseH = (d.expense / maxVal) * chartHeight;
          const label = d.month.slice(5); // "MM" part only

          return (
            <g key={d.month}>
              {/* Income bar */}
              <rect
                x={x}
                y={chartHeight - incomeH}
                width={barWidth / 2 - 1}
                height={incomeH}
                rx={3}
                className="chart-bar-income"
              >
                <title>${d.income.toFixed(0)} (Kirim)</title>
              </rect>
              {/* Expense bar */}
              <rect
                x={x + barWidth / 2 + 1}
                y={chartHeight - expenseH}
                width={barWidth / 2 - 1}
                height={expenseH}
                rx={3}
                className="chart-bar-expense"
              >
                <title>${d.expense.toFixed(0)} (Chiqim)</title>
              </rect>
              {/* Month label */}
              <text x={x + barWidth / 2} y={chartHeight + 18} textAnchor="middle" className="chart-month-label">
                {label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Goal Circular Progress Ring ──

type RingChartProps = {
  title: string;
  saved: number;
  target: number;
  size?: number;
};

export function GoalRingChart({ title, saved, target, size = 80 }: RingChartProps) {
  const percent = Math.min(100, Math.round((saved / target) * 100));
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  const ringColor = percent >= 100 ? "#059669" : percent >= 50 ? "#b06000" : "#1967d2";
  const label = percent >= 100 ? "✅" : `${percent}%`;

  return (
    <div className="goal-ring-wrapper">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f0f4f8"
          strokeWidth={strokeWidth}
        />
        {/* Progress ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="goal-ring-progress"
        />
        {/* Center text */}
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          className="goal-ring-text"
          fontSize={percent >= 100 ? 16 : 14}
          fontWeight={800}
          fill={ringColor}
        >
          {label}
        </text>
      </svg>
      <div className="goal-ring-info">
        <strong className="goal-ring-title">{title}</strong>
        <span className="goal-ring-amount">
          <PiggyBank size={12} />
          ${saved.toFixed(0)} / ${target.toFixed(0)}
        </span>
      </div>
    </div>
  );
}

// ── Payment Distribution Donut ──

type PaymentDonutProps = {
  totalEarned: number;
  totalDebt: number;
  totalAgreed: number;
};

export function PaymentDonutChart({ totalEarned, totalDebt, totalAgreed }: PaymentDonutProps) {
  if (totalAgreed === 0) {
    return (
      <div className="chart-empty">
        <span>Loyiha ma'lumoti yo'q</span>
      </div>
    );
  }

  const earnedPct = Math.round((totalEarned / totalAgreed) * 100);
  const debtPct = 100 - earnedPct;
  const size = 140;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Earned arc
  const earnedOffset = circumference - (earnedPct / 100) * circumference;
  // Debt arc
  const debtOffset = circumference - ((earnedPct + debtPct) / 100) * circumference;

  return (
    <div className="payment-donut">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Debt arc (background) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f0f4f8"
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
          stroke="#059669"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={earnedOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="goal-ring-progress"
        />
        {/* Center text */}
        <text
          x={size / 2}
          y={size / 2 - 6}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={26}
          fontWeight={800}
          fill="#059669"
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
      <div className="payment-donut-legend">
        <div className="donut-legend-row">
          <span className="donut-dot" style={{ background: "#059669" }} />
          <span>To'langan</span>
          <strong>${totalEarned.toFixed(0)}</strong>
        </div>
        <div className="donut-legend-row">
          <span className="donut-dot" style={{ background: "#f1ece3" }} />
          <span>Qarzdorlik</span>
          <strong className="text-amber">${totalDebt.toFixed(0)}</strong>
        </div>
      </div>
    </div>
  );
}

// ── Mini stat trend ──

type TrendProps = {
  label: string;
  value: string;
  icon: typeof TrendingUp;
  up?: boolean;
};

export function MiniTrendCard({ label, value, icon: Icon, up = true }: TrendProps) {
  return (
    <div className="mini-trend">
      <div className="mini-trend-icon" style={{ background: up ? "#dbeafe" : "#fef2f2" }}>
        <Icon size={16} color={up ? "#2563eb" : "#dc2626"} />
      </div>
      <div className="mini-trend-body">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
