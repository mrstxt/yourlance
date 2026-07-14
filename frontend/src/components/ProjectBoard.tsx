import {
  CalendarClock,
  Clock,
  GripVertical,
  Hash,
  LoaderCircle,
  Palette,
  Settings,
  Terminal,
  TrendingUp,
  UserRound
} from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { updateProject } from "../lib/api";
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

  // ── Drag & Drop handlers ──
  const handleDragStart = useCallback((e: React.DragEvent, projectId: string) => {
    e.dataTransfer.setData("text/plain", projectId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(projectId);
    dragNode.current = e.currentTarget as HTMLElement;
    // Small delay so the browser captures the drag image before adding class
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
          <p>Kartochkalarni kolonkalar orasiga sudrab olib o'ting (drag & drop)</p>
        </div>
      </div>

      {/* Stats mini-row */}
      <div className="board-stats">
        {columns.map((col) => {
          const count = projects.filter((p) => p.status === col.key).length;
          return (
            <span key={col.key} className="board-stat" style={{ borderLeftColor: col.color }}>
              <strong>{count}</strong>
              <span>{col.label}</span>
            </span>
          );
        })}
      </div>

      {/* Board */}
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
                  const isEmptyDesc = !project.client_name && !project.tracked_minutes;
                  const deadline = project.deadline ? new Date(project.deadline) : null;
                  const daysLeft = deadline ? Math.round((deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;

                  return (
                    <article
                      key={project.id}
                      className={`board-card ${isDragging ? "dragging" : ""} ${isOver ? "drag-over-card" : ""}`}
                      draggable={updating === null}
                      onDragStart={(e) => handleDragStart(e, project.id)}
                      onDragEnd={handleDragEnd}
                      onDragEnter={(e) => handleCardDragEnter(e, project.id)}
                      onDragLeave={handleCardDragLeave}
                      onMouseEnter={() => setIsHovering(project.id)}
                      onMouseLeave={() => { setIsHovering(null); setDragOverCardId(null); }}
                    >
                      {/* Drag handle */}
                      <div className="board-card-drag">
                        <GripVertical size={12} />
                      </div>

                      {/* Card content */}
                      <div className={`board-card-body ${isHovering === project.id ? "hover-rotate" : ""}`}>
                        <div className="board-card-title-row">
                          <strong className="board-card-title">{project.title}</strong>
                          {isUpdatingThis && <LoaderCircle className="spin" size={14} />}
                        </div>

                        {!isEmptyDesc && (
                          <div className="board-card-meta">
                            {project.client_name && (
                              <span className="board-card-tag">
                                <UserRound size={10} />
                                {project.client_name}
                              </span>
                            )}
                            {project.tracked_minutes > 0 && (
                              <span className="board-card-tag">
                                <Clock size={10} />
                                {Math.round(project.tracked_minutes / 60)} soat
                              </span>
                            )}
                          </div>
                        )}

                        {/* Amount row */}
                        <div className="board-card-amounts">
                          <span className="board-card-paid">
                            ${Number(project.paid_amount).toFixed(0)}
                          </span>
                          <span className="board-card-sep">/</span>
                          <span className="board-card-agreed">
                            ${Number(project.agreed_price).toFixed(0)}
                          </span>
                        </div>

                        {/* Deadline */}
                        {daysLeft !== null && daysLeft <= 7 && column.key !== "paid" && (
                          <div className={`board-card-deadline ${daysLeft <= 1 ? "urgent" : ""}`}>
                            <CalendarClock size={11} />
                            <span>{daysLeft === 0 ? "Bugun" : `${daysLeft} kun`}</span>
                          </div>
                        )}

                        {/* Group selector */}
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

                        {/* Allowed transitions hint on hover */}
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
                  );
                })}

                {/* Empty state */}
                {columnProjects.length === 0 && !isDragOver && (
                  <div className="board-empty-col">
                    <span>Kartochka yo'q</span>
                  </div>
                )}

                {/* Drag over indicator */}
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
