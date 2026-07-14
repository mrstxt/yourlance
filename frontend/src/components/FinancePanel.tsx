import {
  BadgeDollarSign,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock3,
  Download,
  Hash,
  LoaderCircle,
  Palette,
  Plus,
  Pencil,
  PiggyBank,
  Save,
  Target,
  Terminal,
  Trash2,
  TrendingDown,
  TrendingUp,
  X
} from "lucide-react";
import { useEffect, useState } from "react";

import { applyAllocations, createGoal, createGoalAllocation, deleteGoal, deleteGoalAllocation, downloadFinanceReport, getMonthlySummary, updateGoal } from "../lib/api";
import type { AllocationResult, ApplyAllocationsResponse, Goal, MonthlySummary, Project } from "../lib/types";
import { GoalRingChart, MiniTrendCard, MonthlyBarChart, PaymentDonutChart } from "./FinanceCharts";

type Props = {
  goals: Goal[];
  projects: Project[];
  full?: boolean;
  onRefetch?: () => void;
};

const KEYWORD_GROUPS = [
  { key: "", label: "Barcha buyurtmalar" },
  { key: "dizayn", label: "Dizayn" },
  { key: "dasturlash", label: "Dasturlash" },
  { key: "marketing", label: "Marketing" },
];

const KEYWORD_GROUP_COLORS: Record<string, string> = {
  dizayn: "#af52de",
  dasturlash: "#1967d2",
  marketing: "#d97706",
};

export function FinancePanel({ goals, projects, full, onRefetch }: Props) {
  const [downloadError, setDownloadError] = useState("");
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

  async function handleDownload() {
    try {
      setDownloadError("");
      await downloadFinanceReport();
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    }
  }

  if (!full) {
    return (
      <aside className="side-stack">
        {downloadError && <div className="error-banner">{downloadError}</div>}
        <section className="panel finance-summary">
          <div className="panel-header compact">
            <div>
              <h2>Moliyaviy ko'rsatkich</h2>
            </div>
            <div className="panel-header-actions">
              <button className="icon-button-sm" title="Hisobot yuklab olish" onClick={() => void handleDownload()}>
                <Download size={15} />
              </button>
              <BadgeDollarSign size={20} />
            </div>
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
                background: totalEarned >= totalAgreed ? "#0071e3" : "#d97706"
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

        {/* Goals list compact */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>Maqsadlar</h2>
            <PiggyBank size={20} />
          </div>
          {goals.length > 0 ? (
            <div className="goal-list-compact">
              {goals.map((goal) => {
                const saved = Number(goal.saved_amount);
                const target = Number(goal.target_amount);
                const percent = Math.min(100, Math.round((saved / target) * 100));
                const hasAllocs = goal.allocations.length > 0;
                return (
                  <div key={goal.id} className="goal-card-compact">
                    <div className="goal-card-head">
                      <strong>{goal.title}</strong>
                      <span className="goal-amount">${saved.toFixed(0)} / ${target.toFixed(0)}</span>
                    </div>
                    <div className="progress">
                      <span style={{
                        width: `${percent}%`,
                        background: percent >= 80 ? "#0071e3" : percent >= 50 ? "#d97706" : "#1967d2"
                      }} />
                    </div>
                    {hasAllocs && (
                      <div className="goal-alloc-strip">
                        {goal.allocations.map((a) => {
                          const pct = Number(a.percentage);
                          return (
                            <span
                              key={a.id}
                              className="goal-alloc-strip-seg"
                              style={{
                                width: `${pct}%`,
                                background: KEYWORD_GROUP_COLORS[a.keyword_group ?? ""] || "#6d685f",
                              }}
                              title={`${KEYWORD_GROUPS.find(g => g.key === a.keyword_group)?.label || a.keyword_group || "Barcha"}: ${pct}%`}
                            />
                          );
                        })}
                      </div>
                    )}
                    <div className="goal-card-footer">
                      <small>{percent}% yig'ildi</small>
                      {goal.deadline && <small className="goal-deadline">📅 {goal.deadline}</small>}
                    </div>
                    {hasAllocs && (
                      <div className="goal-alloc-tags">
                        {goal.allocations.map((a) => (
                          <span
                            key={a.id}
                            className="goal-alloc-tag"
                            style={{ color: KEYWORD_GROUP_COLORS[a.keyword_group ?? ""] || "#6d685f" }}
                          >
                            {a.keyword_group === "dizayn" && "🎨"}
                            {a.keyword_group === "dasturlash" && "💻"}
                            {a.keyword_group === "marketing" && "📈"}
                            {!a.keyword_group && "📦"}
                            {a.percentage}%
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <strong>Maqsad yo'q</strong>
              <span>Maqsad qo'shish uchun Moliya bo'limiga o'ting.</span>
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

  return <FullFinancePanel goals={goals} projects={projects} totalEarned={totalEarned} totalAgreed={totalAgreed} totalHours={totalHours} avgRate={avgRate} bestProject={bestProject} onRefetch={onRefetch} downloadError={downloadError} onDownload={handleDownload} />;
}

function FullFinancePanel({
  goals, projects, totalEarned, totalAgreed, totalHours, avgRate, bestProject, onRefetch, downloadError, onDownload
}: {
  goals: Goal[];
  projects: Project[];
  totalEarned: number;
  totalAgreed: number;
  totalHours: number;
  avgRate: number;
  bestProject: { title: string; hourly: number } | undefined;
  onRefetch?: () => void;
  downloadError: string;
  onDownload: () => Promise<void>;
}) {
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [monthlyData, setMonthlyData] = useState<MonthlySummary[]>([]);
  const [chartLoading, setChartLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setChartLoading(true);
    getMonthlySummary()
      .then((data) => { if (active) setMonthlyData(data); })
      .catch(() => {})
      .finally(() => { if (active) setChartLoading(false); });
    return () => { active = false; };
  }, []);

  // Add goal form
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [newDeadline, setNewDeadline] = useState("");

  // Edit goal form
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editSaved, setEditSaved] = useState("");
  const [editDeadline, setEditDeadline] = useState("");

  // Allocation form
  const [addingAllocGoalId, setAddingAllocGoalId] = useState<string | null>(null);
  const [allocGroup, setAllocGroup] = useState<string>("");
  const [allocPercent, setAllocPercent] = useState("");
  const [allocResult, setAllocResult] = useState<ApplyAllocationsResponse | null>(null);
  const [allocating, setAllocating] = useState(false);

  function resetAddForm() {
    setNewTitle("");
    setNewDescription("");
    setNewTarget("");
    setNewDeadline("");
    setShowAddGoal(false);
  }

  async function handleAddGoal() {
    if (!newTitle.trim() || !newTarget.trim()) return;
    setError("");
    try {
      await createGoal({
        title: newTitle.trim(),
        description: newDescription.trim() || null,
        target_amount: Number(newTarget.trim()),
        deadline: newDeadline || null,
      });
      resetAddForm();
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Qo'shib bo'lmadi");
    }
  }

  function startEdit(goal: Goal) {
    setEditingGoalId(goal.id);
    setEditTitle(goal.title);
    setEditDescription(goal.description ?? "");
    setEditTarget(goal.target_amount);
    setEditSaved(goal.saved_amount);
    setEditDeadline(goal.deadline ?? "");
  }

  function cancelEdit() {
    setEditingGoalId(null);
  }

  async function handleUpdateGoal(goalId: string) {
    if (!editTitle.trim() || !editTarget.trim()) return;
    setError("");
    try {
      await updateGoal(goalId, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        target_amount: Number(editTarget.trim()),
        saved_amount: Number(editSaved.trim()),
        deadline: editDeadline || null,
      });
      setEditingGoalId(null);
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo'lmadi");
    }
  }

  async function handleDeleteGoal(goalId: string) {
    if (!confirm("Bu maqsadni o'chirishni xohlaysizmi?")) return;
    setError("");
    try {
      await deleteGoal(goalId);
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O'chirib bo'lmadi");
    }
  }

  function resetAllocForm() {
    setAllocGroup("");
    setAllocPercent("");
    setAddingAllocGoalId(null);
  }

  async function handleAddAllocation(goalId: string) {
    if (!allocPercent.trim()) return;
    setError("");
    try {
      await createGoalAllocation(goalId, {
        keyword_group: allocGroup || null,
        percentage: Number(allocPercent.trim()),
      });
      resetAllocForm();
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Qo'shib bo'lmadi");
    }
  }

  async function handleDeleteAllocation(goalId: string, allocId: string) {
    setError("");
    try {
      await deleteGoalAllocation(goalId, allocId);
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O'chirib bo'lmadi");
    }
  }

  async function handleApplyAllocations() {
    setError("");
    setAllocResult(null);
    setAllocating(true);
    try {
      const result = await applyAllocations();
      setAllocResult(result);
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ajratmani hisoblashda xato");
    } finally {
      setAllocating(false);
    }
  }

  return (
    <>
      {(error || downloadError) && <div className="error-banner">{error || downloadError}</div>}

      {/* Report download button */}
      <div className="finance-report-actions">
        <button className="report-download-btn" onClick={() => void onDownload()}>
          <Download size={16} />
          Hisobot yuklab olish (CSV)
        </button>
      </div>

      {/* Hero stats */}
      <div className="finance-hero">
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#dbeafe" }}>
            <BadgeDollarSign size={24} />
          </div>
          <div>
            <span>Jami shartnoma</span>
            <strong>${totalAgreed.toFixed(0)}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#dbeafe" }}>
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

      {/* Monthly trend stats */}
      <div className="chart-trend-strip">
        <MiniTrendCard label="Jami shartnoma" value={`$${totalAgreed.toFixed(0)}`} icon={BadgeDollarSign} up={true} />
        <MiniTrendCard label="To'langan" value={`$${totalEarned.toFixed(0)}`} icon={TrendingUp} up={true} />
        <MiniTrendCard
          label="Qarzdorlik"
          value={`$${Math.max(0, totalAgreed - totalEarned).toFixed(0)}`}
          icon={TrendingDown}
          up={false}
        />
        <MiniTrendCard label="O'rtacha soatlik" value={`$${avgRate.toFixed(0)}/soat`} icon={Clock3} up={true} />
      </div>

      <div className="finance-full-grid">
        {/* Payment progress with donut chart */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>To'lov progressi</h2>
            <BadgeDollarSign size={20} />
          </div>
          <PaymentDonutChart
            totalEarned={totalEarned}
            totalDebt={Math.max(0, totalAgreed - totalEarned)}
            totalAgreed={totalAgreed}
          />
          {totalHours > 0 && (
            <div className="finance-footnote" style={{ marginTop: 8 }}>
              <Clock3 size={14} />
              <span>{totalHours} soat ishlangan, o'rtacha ${avgRate.toFixed(0)}/soat</span>
            </div>
          )}
        </section>

        {/* Monthly income/expense chart */}
        <section className="panel">
          <div className="panel-header compact">
            <h2>Oylik daromad</h2>
            <TrendingUp size={20} />
          </div>
          {chartLoading ? (
            <div className="chart-loading">
              <LoaderCircle className="spin" size={18} />
            </div>
          ) : (
            <MonthlyBarChart data={monthlyData} />
          )}
          {monthlyData.length >= 2 && (() => {
            const last = monthlyData[monthlyData.length - 1];
            const prev = monthlyData[monthlyData.length - 2];
            const change = prev.income > 0 ? ((last.income - prev.income) / prev.income) * 100 : 0;
            return (
              <div className="chart-trend-row">
                <MiniTrendCard
                  label="Oxirgi oy"
                  value={`${last.month.slice(5)}: $${last.income.toFixed(0)}`}
                  icon={TrendingUp}
                  up={change >= 0}
                />
                <MiniTrendCard
                  label={change >= 0 ? "O'sish" : "Kamayish"}
                  value={`${Math.abs(change).toFixed(1)}%`}
                  icon={change >= 0 ? TrendingUp : TrendingDown}
                  up={change >= 0}
                />
              </div>
            );
          })()}
        </section>

        {/* Auto-allocation panel */}
        <section className="panel">
          <div className="panel-header compact">
            <div>
              <h2>Avtomatik ajratma</h2>
              <p>To'langan buyurtmalarni maqsadlarga taqsimlash</p>
            </div>
            <button
              className="icon-button"
              title="Ajratmani hisoblash"
              onClick={() => void handleApplyAllocations()}
              disabled={allocating}
            >
              {allocating ? <LoaderCircle className="spin" size={18} /> : <PiggyBank size={18} />}
            </button>
          </div>
          <p className="alloc-info">
            Tugmani bosish orqali barcha to'langan buyurtmalar bo'yicha maqsadlarga ajratma
            hisoblanadi. Tizim buyurtma nomi va mijoz ismidan kelib chiqib, qaysi guruhga
            tegishliligini aniqlaydi va ajratma foizlari bo'yicha maqsadlaringizga pul yig'adi.
          </p>
          {allocResult && (
            <div className="alloc-result">
              <div className="alloc-result-summary">
                <span>
                  <strong>${allocResult.total_allocated.toFixed(2)}</strong> taqsimlandi
                </span>
                <span>
                  <strong>{allocResult.goals_updated}</strong> maqsad yangilandi
                </span>
                <span>
                  <strong>{allocResult.allocations.length}</strong> ajratma
                </span>
              </div>
              {allocResult.allocations.length > 0 && (
                <div className="alloc-result-list">
                  {allocResult.allocations.map((a, i) => (
                    <div key={i} className="alloc-result-row">
                      <div className="alloc-result-info">
                        <strong>{a.goal_title}</strong>
                        <span>+${a.amount.toFixed(2)}</span>
                        <small>
                          {a.project} · {a.keyword_group} ({a.percentage}%)
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {!allocResult && !allocating && goals.some((g) => g.allocations.length > 0) && (
            <div className="alloc-ready">
              <span>✅ Ajratmalar sozlangan. Hisoblash uchun tugmani bosing.</span>
            </div>
          )}
          {!goals.some((g) => g.allocations.length > 0) && (
            <div className="alloc-ready">
              <span>Maqsadlarga ajratma foizlari qo'shilmagan. Avval ajratma foizlarini belgilang.</span>
            </div>
          )}
        </section>

        {/* Goals section */}
        <section className="panel goal-panel">
          <div className="panel-header compact">
            <div>
              <h2>Maqsadlar</h2>
              <p>Yig'ish maqsadlari va ajratma foizlari</p>
            </div>
            <button className="icon-button" title="Yangi maqsad" onClick={() => setShowAddGoal(true)}>
              <Plus size={20} />
            </button>
          </div>

          {/* Add goal form */}
          {showAddGoal && (
            <div className="goal-add-form">
              <div className="goal-add-header">
                <strong>Yangi maqsad qo'shish</strong>
                <button className="icon-button" onClick={resetAddForm}><X size={16} /></button>
              </div>
              <div className="goal-form-row">
                <label>
                  <span>Sarlavha *</span>
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Masalan: Yangi noutbuk"
                    name="new_goal_title"
                  />
                </label>
                <label>
                  <span>Maqsad miqdori *</span>
                  <div className="goal-amount-input">
                    <span className="goal-currency">$</span>
                    <input
                      type="number"
                      min="1"
                      value={newTarget}
                      onChange={(e) => setNewTarget(e.target.value)}
                      placeholder="1500"
                      style={{ paddingLeft: 28 }}
                      name="new_goal_target"
                    />
                  </div>
                </label>
              </div>
              <label>
                <span>Tavsif (nima uchun kerak)</span>
                <textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="16GB RAM, M1 yoki shunga o'xshash noutbuk..."
                  rows={2}
                  name="new_goal_description"
                />
              </label>
              <label>
                <span>Muddat (ixtiyoriy)</span>
                <input
                  type="date"
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  name="new_goal_deadline"
                />
              </label>
              <div className="goal-form-actions">
                <button className="goal-cancel" onClick={resetAddForm}>Bekor qilish</button>
                <button
                  className="goal-submit"
                  onClick={() => void handleAddGoal()}
                  disabled={!newTitle.trim() || !newTarget.trim()}
                >
                  <Plus size={16} />
                  Qo'shish
                </button>
              </div>
            </div>
          )}

          {/* Goals list */}
          {goals.length > 0 ? (
            <div className="goal-list-full">
              {goals.map((goal) => {
                const saved = Number(goal.saved_amount);
                const target = Number(goal.target_amount);
                const percent = Math.min(100, Math.round((saved / target) * 100));
                const isExpanded = expandedGoalId === goal.id;
                const isEditing = editingGoalId === goal.id;
                const isAddingAlloc = addingAllocGoalId === goal.id;
                const totalAllocPercent = goal.allocations.reduce((s, a) => s + Number(a.percentage), 0);

                return (
                  <div key={goal.id} className="goal-card-full">
                    {/* Edit mode */}
                    {isEditing ? (
                      <div className="goal-edit-form">
                        <div className="goal-edit-header">
                          <strong>Maqsadni tahrirlash</strong>
                          <button className="icon-button" onClick={cancelEdit}><X size={16} /></button>
                        </div>
                        <div className="goal-form-row">
                          <label>
                            <span>Sarlavha *</span>
                            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} name="edit_title" />
                          </label>
                          <label>
                            <span>Maqsad miqdori *</span>
                            <div className="goal-amount-input">
                              <span className="goal-currency">$</span>
                              <input type="number" min="1" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} style={{ paddingLeft: 28 }} name="edit_target" />
                            </div>
                          </label>
                        </div>
                        <div className="goal-form-row">
                          <label>
                            <span>Yig'ilgan</span>
                            <div className="goal-amount-input">
                              <span className="goal-currency">$</span>
                              <input type="number" min="0" value={editSaved} onChange={(e) => setEditSaved(e.target.value)} style={{ paddingLeft: 28 }} name="edit_saved" />
                            </div>
                          </label>
                          <label>
                            <span>Muddat</span>
                            <input type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} name="edit_deadline" />
                          </label>
                        </div>
                        <label>
                          <span>Tavsif</span>
                          <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={2} name="edit_description" />
                        </label>
                        <div className="goal-form-actions">
                          <button className="goal-cancel" onClick={cancelEdit}>Bekor qilish</button>
                          <button className="goal-submit" onClick={() => void handleUpdateGoal(goal.id)} disabled={!editTitle.trim() || !editTarget.trim()}>
                            <Save size={16} />
                            Saqlash
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Goal header */}
                        <div className="goal-card-header">
                          <div className="goal-card-title">
                            <Target size={18} style={{ color: percent >= 80 ? "#0071e3" : "#1967d2" }} />
                            <div>
                              <strong>{goal.title}</strong>
                              {goal.description && <span className="goal-desc">{goal.description}</span>}
                            </div>
                          </div>
                          <div className="goal-card-actions">
                            <button className="icon-button-sm" title="Tahrirlash" onClick={() => startEdit(goal)}>
                              <Pencil size={14} />
                            </button>
                            <button className="icon-button-sm danger" title="O'chirish" onClick={() => void handleDeleteGoal(goal.id)}>
                              <Trash2 size={14} />
                            </button>
                            <button className="icon-button-sm" title="Batafsil" onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}>
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                          </div>
                        </div>

                        {/* Goal progress with ring */}
                        <div className="goal-progress-with-ring">
                          <GoalRingChart title={goal.title} saved={saved} target={target} size={72} />
                          <div className="goal-progress-area">
                            <div className="goal-progress-header">
                              <span className="goal-progress-label">
                                <PiggyBank size={14} />
                                ${saved.toFixed(0)} / ${target.toFixed(0)}
                              </span>
                              <strong className={percent >= 80 ? "text-green" : percent >= 50 ? "text-amber" : ""}>{percent}%</strong>
                            </div>
                            <div className="progress">
                              <span style={{
                                width: `${percent}%`,
                                background: percent >= 80 ? "#0071e3" : percent >= 50 ? "#d97706" : "#1967d2"
                              }} />
                            </div>
                            {goal.deadline && (
                              <div className="goal-deadline-row">
                                <CalendarDays size={13} />
                                <span>Muddat: {goal.deadline}</span>
                              </div>
                            )}
                            {/* Allocation breakdown bar */}
                            {goal.allocations.length > 0 && (
                              <div className="goal-alloc-breakdown">
                                <div className="goal-alloc-breakdown-header">
                                  <span>Kirish manbai</span>
                                  <span>Foiz</span>
                                </div>
                                {goal.allocations.map((a) => {
                                  const pct = Number(a.percentage);
                                  const color = KEYWORD_GROUP_COLORS[a.keyword_group ?? ""] || "#6d685f";
                                  const label = KEYWORD_GROUPS.find(g => g.key === a.keyword_group)?.label || a.keyword_group || "Barcha buyurtmalar";
                                  return (
                                    <div key={a.id} className="goal-alloc-breakdown-row">
                                      <div className="goal-alloc-breakdown-label">
                                        <span className="goal-alloc-breakdown-dot" style={{ background: color }} />
                                        <span>{label}</span>
                                      </div>
                                      <div className="goal-alloc-breakdown-bar-wrap">
                                        <div className="goal-alloc-breakdown-bar">
                                          <span style={{ width: `${pct}%`, background: color }} />
                                        </div>
                                        <strong className="goal-alloc-breakdown-pct">{pct}%</strong>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Expanded: Allocations */}
                        {isExpanded && (
                          <div className="goal-alloc-section">
                            <div className="goal-alloc-header">
                              <strong>Ajratma foizlari</strong>
                              <span className="goal-alloc-hint">Buyurtma tushumidan necha foizi bu maqsadga ketadi</span>
                            </div>

                            {/* Existing allocations */}
                            {goal.allocations.length > 0 ? (
                              <div className="goal-alloc-list">
                                {goal.allocations.map((alloc) => (
                                  <div key={alloc.id} className="goal-alloc-row">
                                    <div className="goal-alloc-info">
                                      {alloc.keyword_group ? (
                                        <span className="goal-alloc-group" style={{ color: KEYWORD_GROUP_COLORS[alloc.keyword_group] ?? "#6d685f" }}>
                                          {alloc.keyword_group === "dizayn" && <Palette size={13} />}
                                          {alloc.keyword_group === "dasturlash" && <Terminal size={13} />}
                                          {alloc.keyword_group === "marketing" && <TrendingUp size={13} />}
                                          {KEYWORD_GROUPS.find(g => g.key === alloc.keyword_group)?.label || alloc.keyword_group}
                                        </span>
                                      ) : (
                                        <span className="goal-alloc-group" style={{ color: "#6d685f" }}>
                                          <Hash size={13} />
                                          Barcha buyurtmalar
                                        </span>
                                      )}
                                      <span className="goal-alloc-pct">{alloc.percentage}%</span>
                                    </div>
                                    <button
                                      className="icon-button-xs"
                                      title="O'chirish"
                                      onClick={() => void handleDeleteAllocation(goal.id, alloc.id)}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="goal-alloc-empty">
                                <span>Hali ajratma foizlari yo'q</span>
                              </div>
                            )}

                            {/* Add allocation form */}
                            {isAddingAlloc ? (
                              <div className="goal-alloc-form">
                                <div className="goal-alloc-select-row">
                                  <label>
                                    <span>Buyurtma turi</span>
                                    <select
                                      value={allocGroup}
                                      onChange={(e) => setAllocGroup(e.target.value)}
                                      className="goal-alloc-select"
                                      name="alloc_group"
                                    >
                                      {KEYWORD_GROUPS.map((g) => (
                                        <option key={g.key} value={g.key}>{g.label}</option>
                                      ))}
                                    </select>
                                  </label>
                                  <label>
                                    <span>Foiz (%)</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max="100"
                                      value={allocPercent}
                                      onChange={(e) => setAllocPercent(e.target.value)}
                                      placeholder="20"
                                      className="goal-alloc-pct-input"
                                      name="alloc_percent"
                                    />
                                  </label>
                                </div>
                                <div className="goal-form-actions">
                                  <button className="goal-cancel" onClick={resetAllocForm}>Bekor qilish</button>
                                  <button
                                    className="goal-submit"
                                    onClick={() => void handleAddAllocation(goal.id)}
                                    disabled={!allocPercent.trim()}
                                  >
                                    <Plus size={14} />
                                    Qo'shish
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                className="goal-add-alloc-btn"
                                onClick={() => {
                                  setAddingAllocGoalId(goal.id);
                                  setAllocGroup("");
                                  setAllocPercent("");
                                }}
                              >
                                <Plus size={14} />
                                Ajratma foizi qo'shish
                              </button>
                            )}

                            {/* Allocation summary */}
                            {totalAllocPercent > 0 && (
                              <div className="goal-alloc-total">
                                <span>Jami ajratma:</span>
                                <strong>{totalAllocPercent.toFixed(0)}%</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state empty-state-tall">
              <PiggyBank size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
              <strong>Hozircha maqsad yo'q</strong>
              <span>Yuqoridagi + tugmasi orqali moliyaviy maqsad qo'shing.</span>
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
          {goals.length > 0 && (
            <div className="advice-goals">
              <strong>Maqsadlar holati</strong>
              {goals.map((goal) => {
                const saved = Number(goal.saved_amount);
                const target = Number(goal.target_amount);
                const percent = Math.min(100, Math.round((saved / target) * 100));
                return (
                  <div key={goal.id} className="advice-goal-row">
                    <span>{goal.title}</span>
                    <small>{percent}% ({percent >= 100 ? "✅" : `$${(target - saved).toFixed(0)} qoldi`})</small>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
