import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  LoaderCircle,
  Plus,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { createCalendarItem, deleteCalendarItem, getCalendarItems, updateCalendarItem } from "../lib/api";
import type { ScheduleItem } from "../lib/types";

type Props = {
  onRefetch?: () => void;
};

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
const DAYS = ["Du", "Se", "Ch", "Pa", "Ju", "Sha", "Yak"];
const DAY_NAMES = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];

export function CalendarView({ onRefetch }: Props) {
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  // Side panel state
  const [modalNewTitle, setModalNewTitle] = useState("");
  const [modalNewTime, setModalNewTime] = useState("");
  const [modalNewDesc, setModalNewDesc] = useState("");
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  async function loadItems() {
    setLoading(true);
    try {
      const data = await getCalendarItems(currentYear, currentMonth);
      setItems(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadItems(); }, [currentYear, currentMonth]);

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth - 1, 1).getDay();
  const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const item of items) {
      const existing = map.get(item.date) || [];
      existing.push(item);
      map.set(item.date, existing);
    }
    return map;
  }, [items]);

  function goPrev() {
    if (currentMonth === 1) { setCurrentYear(currentYear - 1); setCurrentMonth(12); }
    else setCurrentMonth(currentMonth - 1);
    closePanel();
  }

  function goNext() {
    if (currentMonth === 12) { setCurrentYear(currentYear + 1); setCurrentMonth(1); }
    else setCurrentMonth(currentMonth + 1);
    closePanel();
  }

  function goToday() {
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth() + 1);
    closePanel();
  }

  function closePanel() {
    setSelectedDate(null);
    setModalNewTitle("");
    setModalNewTime("");
    setModalNewDesc("");
    setModalError("");
    setModalSaving(false);
  }

  function selectDate(dateStr: string) {
    setSelectedDate(dateStr);
    setModalNewTitle("");
    setModalNewTime("");
    setModalNewDesc("");
    setModalError("");
  }

  // Side panel helpers
  const selectedItems = selectedDate ? itemsByDate.get(selectedDate) || [] : [];
  const selectedDateObj = selectedDate ? new Date(selectedDate + "T12:00:00") : null;
  const selectedLabel = selectedDateObj
    ? `${selectedDateObj.getDate()} ${MONTHS[selectedDateObj.getMonth()]} ${selectedDateObj.getFullYear()}`
    : "";
  const selectedDayName = selectedDateObj ? DAY_NAMES[selectedDateObj.getDay()] : "";
  const isPastDate = selectedDate ? (() => {
    const d = new Date(selectedDate + "T23:59:59");
    return d.getTime() < today.getTime();
  })() : false;
  const isTodayDate = selectedDate === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  async function handleAdd() {
    if (!modalNewTitle.trim() || !selectedDate) return;
    setModalSaving(true);
    setModalError("");
    try {
      await createCalendarItem({
        title: modalNewTitle.trim(),
        description: modalNewDesc.trim() || null,
        date: selectedDate,
        time: modalNewTime || null,
      });
      setModalNewTitle("");
      setModalNewTime("");
      setModalNewDesc("");
      await loadItems();
      onRefetch?.();
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : "Qo'shib bo'lmadi");
    } finally {
      setModalSaving(false);
    }
  }

  async function handleToggleDone(itemId: string, currentStatus: string) {
    if (currentStatus === "project_deadline") return;
    try {
      await updateCalendarItem(itemId, { status: currentStatus === "done" ? "planned" : "done" });
      await loadItems();
      onRefetch?.();
    } catch {
      // ignore
    }
  }

  async function handleDelete(itemId: string) {
    try {
      await deleteCalendarItem(itemId);
      await loadItems();
      onRefetch?.();
    } catch {
      // ignore
    }
  }

  const days: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) days.push(null);
  for (let d = 1; d <= daysInMonth; d++) days.push(d);

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <div className="calendar-shell">
      {/* ─── LEFT SIDE PANEL ─── */}
      <div className="cal-side-panel">
        {selectedDate && selectedDateObj ? (
          <>
            {/* Panel Header */}
            <div className="cal-side-header">
              <div className="cal-side-header-left">
                <div className="cal-side-date-badge">
                  <strong>{selectedDateObj.getDate()}</strong>
                  <span>{MONTHS[selectedDateObj.getMonth()].slice(0, 3)}</span>
                </div>
                <div>
                  <strong className="cal-side-title">{selectedLabel}</strong>
                  <span className="cal-side-subtitle">{selectedDayName}</span>
                </div>
              </div>
              <button className="cal-side-close" onClick={closePanel}>
                <X size={14} />
              </button>
            </div>

            {/* Past date warning */}
            {isPastDate && !isTodayDate && (
              <div className="cal-side-past-warning">
                <AlertCircle size={12} />
                <div>
                  <strong>Bu kun o'tib ketgan</strong>
                  <p>O'tgan kunlarga yangi ish reja qo'shib bo'lmaydi.</p>
                </div>
              </div>
            )}

            {modalError && <div className="error-banner" style={{ margin: "0 12px" }}>{modalError}</div>}

            {/* Items list */}
            <div className="cal-side-body">
              {selectedItems.length === 0 && (
                <div className="empty-state" style={{ margin: "4px 0" }}>
                  <CalendarDays size={18} style={{ opacity: 0.3, marginBottom: 4 }} />
                  <strong>Bu kunga reja yo'q</strong>
                  {!isPastDate && <span>Yuqoridagi forma orqali yangi ish reja qo'shing</span>}
                  {isPastDate && <span>Bu kun uchun hech qanday reja kiritilmagan</span>}
                </div>
              )}
              {selectedItems.map((item) => {
                const isProjectDeadline = item.status === "project_deadline";
                const isDone = item.status === "done";
                return (
                  <div key={item.id} className={`cal-side-item ${isDone ? "done" : ""} ${isProjectDeadline ? "deadline" : ""}`}>
                    <button
                      className={`cal-side-check ${isDone ? "checked" : ""}`}
                      onClick={() => {
                        if (!isProjectDeadline && !isPastDate) void handleToggleDone(item.id, item.status);
                      }}
                      disabled={isProjectDeadline || isPastDate}
                      title={isProjectDeadline ? "Loyiha muddatini o'zgartirib bo'lmaydi" : isPastDate ? "O'tgan kundagi vazifani o'zgartirib bo'lmaydi" : isDone ? "Qayta ochish" : "Bajarildi"}
                    >
                      {isDone ? <CheckCircle2 size={14} /> : <span className="cal-side-circle" />}
                    </button>
                    <div className="cal-side-item-body">
                      <strong>{item.title}</strong>
                      {item.description && <span>{item.description}</span>}
                      {item.time && (
                        <small>
                          <Clock size={10} />
                          {item.time}
                        </small>
                      )}
                      {isDone && <mark className="cal-side-done-mark">Bajarildi</mark>}
                      {isProjectDeadline && <mark className="cal-side-deadline-mark">Loyiha muddati</mark>}
                    </div>
                    {!isProjectDeadline && !isPastDate && (
                      <button className="cal-side-delete" onClick={() => void handleDelete(item.id)} title="O'chirish">
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add form — only for today and future */}
            {!isPastDate && (
              <div className="cal-side-form">
                <div className="cal-side-form-row">
                  <div className="cal-side-input-wrap cal-side-input-wide">
                    <input
                      value={modalNewTitle}
                      onChange={(e) => setModalNewTitle(e.target.value)}
                      placeholder="Ish reja nomi"
                      autoFocus
                      name="cal_title"
                    />
                  </div>
                  <div className="cal-side-input-wrap" style={{ maxWidth: 90 }}>
                    <input
                      type="time"
                      value={modalNewTime}
                      onChange={(e) => setModalNewTime(e.target.value)}
                      placeholder="Vaqt"
                      name="cal_time"
                    />
                  </div>
                </div>
                <textarea
                  value={modalNewDesc}
                  onChange={(e) => setModalNewDesc(e.target.value)}
                  placeholder="Qisqacha tavsif (ixtiyoriy)..."
                  rows={2}
                  name="cal_description"
                />
                <div className="cal-side-form-actions">
                  <button
                    className="cal-side-add-btn"
                    onClick={() => void handleAdd()}
                    disabled={!modalNewTitle.trim() || modalSaving}
                  >
                    {modalSaving ? <LoaderCircle className="spin" size={12} /> : <Plus size={12} />}
                    {modalSaving ? "Qo'shilmoqda..." : "Rejaga qo'shish"}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="cal-side-empty">
            <CalendarDays size={28} style={{ opacity: 0.2 }} />
            <strong>Kunni tanlang</strong>
            <span>Kalendardan bir kunni bosib ish rejalaringizni ko'ring va boshqaring</span>
          </div>
        )}
      </div>

      {/* ─── RIGHT: CALENDAR GRID ─── */}
      <div className="calendar-main">
        {/* Header */}
        <div className="calendar-header">
          <div className="calendar-header-left">
            <CalendarDays size={18} />
            <div>
              <strong className="calendar-title">{MONTHS[currentMonth - 1]} {currentYear}</strong>
              <span className="calendar-subtitle">Kunni bosish orqali ish rejani kiritish</span>
            </div>
          </div>
          <div className="calendar-header-actions">
            <button className="calendar-today-btn" onClick={goToday}>Bugun</button>
            <button className="calendar-nav-btn" onClick={goPrev}><ChevronLeft size={15} /></button>
            <button className="calendar-nav-btn" onClick={goNext}><ChevronRight size={15} /></button>
          </div>
        </div>

        {/* Day names */}
        <div className="calendar-weekdays">
          {DAYS.map((d) => <span key={d} className="calendar-weekday">{d}</span>)}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="calendar-loading"><LoaderCircle className="spin" size={18} /></div>
        ) : (
          <div className="calendar-grid">
            {days.map((d, i) => {
              if (d === null) return <div key={`empty-${i}`} className="calendar-day empty" />;
              const dateStr = `${currentYear}-${String(currentMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
              const dayItems = itemsByDate.get(dateStr) || [];
              const isToday = dateStr === todayStr;
              const isPast = (() => {
                const dayEnd = new Date(dateStr + "T23:59:59");
                return dayEnd.getTime() < today.getTime() && !isToday;
              })();
              const isSelected = dateStr === selectedDate;
              const projectCount = dayItems.filter(item => item.status === "project_deadline").length;
              const taskCount = dayItems.filter(item => item.status !== "project_deadline" && item.status !== "done").length;
              const doneCount = dayItems.filter(item => item.status === "done").length;

              return (
                <div
                  key={dateStr}
                  className={`calendar-day ${isToday ? "today" : ""} ${isPast ? "past" : ""} ${isSelected ? "selected" : ""} ${dayItems.length > 0 ? "has-items" : ""}`}
                  onClick={() => selectDate(dateStr)}
                >
                  <span className="calendar-day-num">{d}</span>
                  {projectCount > 0 && <span className="calendar-day-badge deadline">{projectCount}</span>}
                  {taskCount > 0 && <span className="calendar-day-badge task">{taskCount}</span>}
                  {doneCount > 0 && (
                    <span className="calendar-day-done" title={`${doneCount} bajarildi`}>
                      {doneCount === dayItems.length ? "✓" : `${doneCount}/${dayItems.length}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
