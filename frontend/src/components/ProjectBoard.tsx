import {
  CalendarClock,
  Clock,
  GripVertical,
  Hash,
  History,
  Inbox,
  LoaderCircle,
  MessageSquareText,
  Palette,
  Play,
  Plus,
  Settings,
  Square,
  Terminal,
  Timer,
  Trash2,
  TrendingUp,
  UserRound,
  X
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  createProjectTimeEntry,
  deleteProjectTimeEntry,
  getProjectCommunication,
  getProjectTimeEntries,
  updateProject,
} from "../lib/api";
import type { CommunicationItem, TimeEntry } from "../lib/api";
import type { Project } from "../lib/types";

type Props = {
  projects: Project[];
  onRefetch?: () => void;
};

const KEYWORD_GROUPS = [
  { key: "", label: "Avto", icon: Settings, color: "#6d685f" },
  { key: "dizayn", label: "Dizayn", icon: Palette, color: "#af52de" },
  { key: "dasturlash", label: "Dasturlash", icon: Terminal, color: "#1967d2" },
  { key: "marketing", label: "Marketing", icon: TrendingUp, color: "#b06000" },
];

const columns = [
  { key: "backlog", label: "Yangi", color: "#6e6e73" },
  { key: "in_progress", label: "Jarayonda", color: "#0071e3" },
  { key: "review", label: "Tekshiruv", color: "#d97706" },
  { key: "paid", label: "To'landi", color: "#248a3d" }
] as const;

type ColumnKey = typeof columns[number]["key"];

const COLUMN_STATUS_TRANSITIONS: Record<ColumnKey, ColumnKey[]> = {
  backlog: ["in_progress", "review"],
  in_progress: ["review", "paid", "backlog"],
  review: ["paid", "in_progress", "backlog"],
  paid: ["review"],
};

export function ProjectBoard({ projects, onRefetch }: Props) {
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [isHovering, setIsHovering] = useState<string | null>(null);
  const [expandedProject, setExpandedProject] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<"time" | "comm" | null>(null);
  const dragNode = useRef<HTMLElement | null>(null);

  async function handleStatusChange(projectId: string, newStatus: string) {
    setUpdating(projectId);
    setError("");
    try {
      await updateProject(projectId, { status: newStatus });
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Statusni o'zgartirib bo'lmadi");
    } finally {
      setUpdating(null);
    }
  }

  async function handleGroupChange(projectId: string, group: string) {
    setUpdating(projectId);
    setError("");
    try {
      await updateProject(projectId, { keyword_group: group || null });
      onRefetch?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhni o'zgartirib bo'lmadi");
    } finally {
      setUpdating(null);
    }
  }

  const handleDragStart = useCallback((e: React.DragEvent, projectId: string) => {
    e.dataTransfer.setData("text/plain", projectId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(projectId);
    dragNode.current = e.currentTarget as HTMLElement;
    requestAnimationFrame(() => {
      if (dragNode.current) dragNode.current.classList.add("dragging");
    });
  }, []);

  const handleDragEnd = useCallback(() => {
    if (dragNode.current) dragNode.current.classList.remove("dragging");
    setDraggingId(null);
    setDragOverColumn(null);
    setDragOverCardId(null);
    dragNode.current = null;
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const handleColumnDragEnter = useCallback((e: React.DragEvent, columnKey: string) => {
    e.preventDefault();
    setDragOverColumn(columnKey);
  }, []);

  const handleColumnDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget === e.target || e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOverColumn(null);
  }, []);

  const handleCardDragEnter = useCallback((e: React.DragEvent, cardId: string) => {
    if (cardId !== draggingId) {
      setDragOverCardId(cardId);
    }
  }, [draggingId]);

  const handleCardDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget === e.target || e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDragOverCardId(null);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent, targetStatus: string) => {
    e.preventDefault();
    const projectId = e.dataTransfer.getData("text/plain");
    if (!projectId) return;

    setDragOverColumn(null);
    setDragOverCardId(null);
    setDraggingId(null);

    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    if (project.status === targetStatus) return;

    await handleStatusChange(projectId, targetStatus);
  }, [projects]);

  return (
    <section className="panel board-panel">
      {error && <div className="error-banner">{error}</div>}
      <div className="panel-header">
        <div>
          <h2>Ishlar doskasi</h2>
          <p>Kartochkalarni sudrab olib o'ting. Vaqt kuzatish va mijoz aloqasi uchun kartani bosing.</p>
        </div>
      </div>

      <div className="board-stats">
        {columns.map((col) => {
          const count = projects.filter((p) => p.status === col.key).length;
          const totalHours = projects
            .filter((p) => p.status === col.key)
            .reduce((s, p) => s + Math.round(p.tracked_minutes / 60), 0);
          return (
            <span key={col.key} className="board-stat" style={{ borderLeftColor: col.color }}>
              <strong>{count}</strong>
              <span>{col.label}</span>
              {totalHours > 0 && <small>{totalHours}h</small>}
            </span>
          );
        })}
      </div>

      <div className="board">
        {columns.map((column) => {
          const columnProjects = projects.filter((p) => p.status === column.key);
          const isDragOver = dragOverColumn === column.key;

          return (
            <div
              key={column.key}
              className={`board-column ${isDragOver ? "drag-over" : ""}`}
              onDragOver={handleDragOver}
              onDragEnter={(e) => handleColumnDragEnter(e, column.key)}
              onDragLeave={handleColumnDragLeave}
              onDrop={(e) => void handleDrop(e, column.key)}
            >
              <h3 style={{ color: column.color }}>{column.label}</h3>
              <span className="board-column-count">{columnProjects.length}</span>

              <div className="board-cards">
                {columnProjects.map((project) => {
                  const isDragging = draggingId === project.id;
                  const isOver = dragOverCardId === project.id && !isDragging;
                  const currentGroup = KEYWORD_GROUPS.find((g) => g.key === (project.keyword_group || ""));
                  const GroupIcon = currentGroup?.icon ?? Hash;
                  const isUpdatingThis = updating === project.id;
                  const deadline = project.deadline ? new Date(project.deadline) : null;
                  const daysLeft = deadline ? Math.round((deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
                  const totalHours = Math.round(project.tracked_minutes / 60);
                  const isExpanded = expandedProject === project.id;

                  return (
                    <div key={project.id}>
                      <article
                        className={`board-card ${isDragging ? "dragging" : ""} ${isOver ? "drag-over-card" : ""} ${isExpanded ? "expanded" : ""}`}
                        draggable={updating === null && !isExpanded}
                        onDragStart={(e) => handleDragStart(e, project.id)}
                        onDragEnd={handleDragEnd}
                        onDragEnter={(e) => handleCardDragEnter(e, project.id)}
                        onDragLeave={handleCardDragLeave}
                      >
                        <div className="board-card-drag">
                          <GripVertical size={12} />
                        </div>

                        <div
                          className="board-card-body"
                          onClick={() => setExpandedProject(isExpanded ? null : project.id)}
                          style={{ cursor: "pointer" }}
                        >
                          <div className="board-card-title-row">
                            <strong className="board-card-title">{project.title}</strong>
                            {isUpdatingThis && <LoaderCircle className="spin" size={14} />}
                          </div>

                          {/* Meta: client + time badge */}
                          <div className="board-card-meta">
                            {project.client_name && (
                              <span className="board-card-tag">
                                <UserRound size={10} />
                                {project.client_name}
                              </span>
                            )}
                            {totalHours > 0 && (
                              <span className="board-card-tag">
                                <Clock size={10} />
                                {totalHours} soat
                              </span>
                            )}
                          </div>

                          <div className="board-card-amounts">
                            <span className="board-card-paid">${Number(project.paid_amount).toFixed(0)}</span>
                            <span className="board-card-sep">/</span>
                            <span className="board-card-agreed">${Number(project.agreed_price).toFixed(0)}</span>
                          </div>

                          {daysLeft !== null && daysLeft <= 7 && column.key !== "paid" && (
                            <div className={`board-card-deadline ${daysLeft <= 1 ? "urgent" : ""}`}>
                              <CalendarClock size={11} />
                              <span>{daysLeft === 0 ? "Bugun" : `${daysLeft} kun`}</span>
                            </div>
                          )}

                          <div className="project-group-row">
                            <div className="project-group-selector">
                              {KEYWORD_GROUPS.map((g) => {
                                const GIcon = g.icon;
                                const isActive = (project.keyword_group || "") === g.key;
                                return (
                                  <button
                                    key={g.key}
                                    className={`project-group-btn ${isActive ? "active" : ""}`}
                                    style={{
                                      color: isActive ? g.color : "#6d685f",
                                      borderColor: isActive ? g.color : "transparent",
                                    }}
                                    title={g.label}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleGroupChange(project.id, g.key);
                                    }}
                                    disabled={updating === project.id}
                                  >
                                    <GIcon size={11} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Quick action buttons */}
                          <div className="board-card-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                              className="board-card-action-btn"
                              onClick={() => { setExpandedProject(project.id); setActivePanel("time"); }}
                              title="Vaqt kuzatish"
                            >
                              <Timer size={13} />
                              <span>{totalHours}h</span>
                            </button>
                            <button
                              className="board-card-action-btn"
                              onClick={() => { setExpandedProject(project.id); setActivePanel("comm"); }}
                              title="Mijoz aloqa tarixi"
                            >
                              <MessageSquareText size={13} />
                              <span>Aloqa</span>
                            </button>
                          </div>

                          {/* Allowed transitions hint */}
                          {isHovering === project.id && (
                            <div className="board-card-hints">
                              <small>O'tkazish:</small>
                              <div className="board-card-hint-badges">
                                {COLUMN_STATUS_TRANSITIONS[column.key as ColumnKey]?.map((nextStatus) => {
                                  const nextCol = columns.find((c) => c.key === nextStatus);
                                  if (!nextCol) return null;
                                  return (
                                    <span
                                      key={nextStatus}
                                      className="board-card-hint-badge"
                                      style={{ color: nextCol.color, background: `${nextCol.color}15` }}
                                    >
                                      → {nextCol.label}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </article>

                      {/* Expanded panel: Time Tracking or Communication */}
                      {isExpanded && (
                        <div className="board-expanded-panel">
                          <div className="board-expanded-header">
                            <div className="board-expanded-tabs">
                              <button
                                className={`board-expanded-tab ${activePanel === "time" ? "active" : ""}`}
                                onClick={() => setActivePanel("time")}
                              >
                                <Timer size={14} />
                                Vaqt kuzatish
                              </button>
                              <button
                                className={`board-expanded-tab ${activePanel === "comm" ? "active" : ""}`}
                                onClick={() => setActivePanel("comm")}
                              >
                                <MessageSquareText size={14} />
                                Aloqa tarixi
                              </button>
                            </div>
                            <button
                              className="board-expanded-close"
                              onClick={() => { setExpandedProject(null); setActivePanel(null); }}
                            >
                              <X size={16} />
                            </button>
                          </div>
                          {activePanel === "time" && (
                            <TimeTrackingPanel projectId={project.id} trackedMinutes={project.tracked_minutes} onError={setError} onRefetch={onRefetch} />
                          )}
                          {activePanel === "comm" && (
                            <CommunicationPanel projectId={project.id} projectClientName={project.client_name} onError={setError} />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {columnProjects.length === 0 && !isDragOver && (
                  <div className="board-empty-col">
                    <span>Kartochka yo'q</span>
                  </div>
                )}

                {isDragOver && (
                  <div className="board-drop-indicator">
                    <span>Bu yerga tashlang</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── Time Tracking Panel ──

function TimeTrackingPanel({ projectId, trackedMinutes, onError, onRefetch }: { projectId: string; trackedMinutes: number; onError: (msg: string) => void; onRefetch?: () => void }) {
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [manualMinutes, setManualMinutes] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProjectTimeEntries(projectId)
      .then((data) => { if (active) setEntries(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  // Timer tick
  useEffect(() => {
    if (!timerRunning || !timerStart) return;
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - timerStart) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timerStart]);

  function startTimer() {
    setTimerStart(Date.now());
    setTimerRunning(true);
    setElapsed(0);
  }

  async function stopTimer() {
    if (!timerStart) return;
    const seconds = Math.floor((Date.now() - timerStart) / 1000);
    const minutes = Math.max(1, Math.round(seconds / 60));
    setTimerRunning(false);
    setTimerStart(null);
    setElapsed(0);

    setSaving(true);
    try {
      const result = await createProjectTimeEntry(projectId, {
        minutes,
        description: `Timer: ${minutes} daqiqa`,
      });
      setEntries((prev) => [{
        id: result.id,
        project_id: projectId,
        minutes: result.minutes,
        description: result.description,
        started_at: new Date(Date.now() - seconds * 1000).toISOString(),
        ended_at: new Date().toISOString(),
        created_at: result.created_at,
      }, ...prev]);
      onRefetch?.();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Saqlab bo'lmadi");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddManual() {
    const mins = parseInt(manualMinutes, 10);
    if (!mins || mins < 1) return;
    setSaving(true);
    try {
      const result = await createProjectTimeEntry(projectId, {
        minutes: mins,
        description: manualDesc.trim() || null,
      });
      setEntries((prev) => [{
        id: result.id,
        project_id: projectId,
        minutes: result.minutes,
        description: result.description,
        started_at: null,
        ended_at: null,
        created_at: result.created_at,
      }, ...prev]);
      setManualMinutes("");
      setManualDesc("");
      setShowAdd(false);
      onRefetch?.();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Saqlab bo'lmadi");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(entryId: string) {
    try {
      await deleteProjectTimeEntry(projectId, entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      onRefetch?.();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "O'chirib bo'lmadi");
    }
  }

  const totalMins = entries.reduce((s, e) => s + e.minutes, 0);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  function formatElapsed(seconds: number) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }

  function formatTime(iso: string | null) {
    if (!iso) return "";
    return new Date(iso).toLocaleString();
  }

  return (
    <div className="board-time-panel">
      {/* Timer section */}
      <div className="board-timer-section">
        {timerRunning ? (
          <div className="board-timer-active">
            <div className="board-timer-display">
              <Timer size={20} className="spin" />
              <strong>{formatElapsed(elapsed)}</strong>
            </div>
            <button className="board-timer-stop" onClick={stopTimer} disabled={saving}>
              <Square size={14} />
              {saving ? "Saqlanmoqda..." : "To'xtatish"}
            </button>
          </div>
        ) : (
          <button className="board-timer-start" onClick={startTimer}>
            <Play size={14} />
            Vaqtni boshlash
          </button>
        )}
        <div className="board-timer-total">
          <Clock size={14} />
          <span>Jami: <strong>{hours}h {mins}m</strong> (loyiha: {Math.round(trackedMinutes / 60)}h)</span>
        </div>
      </div>

      {/* Manual add */}
      <div className="board-time-actions">
        <button className="board-time-add-btn" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={13} />
          {showAdd ? "Bekor qilish" : "Vaqt qo'shish"}
        </button>
      </div>

      {showAdd && (
        <div className="board-time-form">
          <div className="board-time-form-row">
            <input
              type="number"
              min="1"
              max="1440"
              placeholder="Daqiqa"
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
              className="board-time-input"
              name="time_minutes"
            />
            <input
              type="text"
              placeholder="Nima qilindi (ixtiyoriy)"
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
              className="board-time-input board-time-input-desc"
              name="time_description"
            />
            <button className="board-time-save" onClick={handleAddManual} disabled={saving || !manualMinutes}>
              {saving ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
              Qo'shish
            </button>
          </div>
        </div>
      )}

      {/* Entries list */}
      <div className="board-time-entries">
        {loading && entries.length === 0 && (
          <div className="empty-state"><LoaderCircle className="spin" size={16} /><span>Yuklanmoqda...</span></div>
        )}
        {!loading && entries.length === 0 && (
          <div className="empty-state"><Clock size={20} style={{ opacity: 0.3 }} /><span>Vaqt yozuvlari yo'q</span></div>
        )}
        {entries.map((entry) => (
          <div key={entry.id} className="board-time-entry">
            <div className="board-time-entry-info">
              <strong>{entry.minutes} min</strong>
              {entry.description && <span className="board-time-entry-desc">{entry.description}</span>}
              <small>{formatTime(entry.created_at)}</small>
            </div>
            <button className="board-time-entry-del" onClick={() => void handleDelete(entry.id)} title="O'chirish">
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Communication History Panel ──

function CommunicationPanel({ projectId, projectClientName, onError }: { projectId: string; projectClientName: string; onError: (msg: string) => void }) {
  const [communications, setCommunications] = useState<CommunicationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProjectCommunication(projectId)
      .then((data) => { if (active) setCommunications(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  const getIcon = (type: string) => {
    switch (type) {
      case "lead": return <Inbox size={14} />;
      case "telegram": return <MessageSquareText size={14} />;
      case "time_entry": return <Clock size={14} />;
      default: return <History size={14} />;
    }
  };

  const getColor = (type: string) => {
    switch (type) {
      case "lead": return "#0071e3";
      case "telegram": return "#34c759";
      case "time_entry": return "#d97706";
      default: return "#6e6e73";
    }
  };

  function formatTime(iso: string) {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 3600000) return `${Math.round(diff / 60000)}m oldin`;
    if (diff < 86400000) return `${Math.round(diff / 3600000)}h oldin`;
    return d.toLocaleDateString();
  }

  return (
    <div className="board-comm-panel">
      <div className="board-comm-header">
        <UserRound size={14} />
        <span>Mijoz: <strong>{projectClientName}</strong></span>
      </div>

      {loading ? (
        <div className="empty-state"><LoaderCircle className="spin" size={16} /><span>Yuklanmoqda...</span></div>
      ) : communications.length === 0 ? (
        <div className="empty-state">
          <MessageSquareText size={20} style={{ opacity: 0.3 }} />
          <span>Mijoz bilan aloqa topilmadi</span>
        </div>
      ) : (
        <div className="board-comm-timeline">
          {communications.map((item) => (
            <div key={item.id} className="board-comm-item">
              <div className="board-comm-dot" style={{ background: getColor(item.type), color: "#fff" }}>
                {getIcon(item.type)}
              </div>
              <div className="board-comm-body">
                <div className="board-comm-top">
                  <strong>{item.title}</strong>
                  <span className="board-comm-type">{item.type === "lead" ? "Lead" : item.type === "telegram" ? "Xabar" : "Vaqt"}</span>
                </div>
                {item.detail && <p className="board-comm-detail">{item.detail}</p>}
                <div className="board-comm-bottom">
                  <small>{item.source}</small>
                  <small>{formatTime(item.time)}</small>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
