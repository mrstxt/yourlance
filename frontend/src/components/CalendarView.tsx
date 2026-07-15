import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  Grid3X3,
  LoaderCircle,
  Plus,
  Repeat,
  Repeat1,
  Trash2,
  X,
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
const FULL_DAYS = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];

const REPEAT_TYPES: { value: string; label: string }[] = [
  { value: "daily", label: "Har kuni" },
  { value: "weekday", label: "Har ish kuni" },
  { value: "weekly", label: "Har hafta" },
  { value: "monthly", label: "Har oy" },
  { value: "yearly", label: "Har yil" },
];

const WEEKDAY_LABELS = ["Du", "Se", "Ch", "Pa", "Ju", "Sha", "Yak"];

export function CalendarView({ onRefetch }: Props) {
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [weekOffset, setWeekOffset] = useState(0);  // 0 = current week, -1 = last week, etc.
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
  // Repeat state
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [repeatType, setRepeatType] = useState("daily");
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [repeatDays, setRepeatDays] = useState<number[]>([0]);  // 0=Monday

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

  // ── Week calculations ──

  function getWeekStart(offset: number): Date {
    const d = new Date(today);
    d.setDate(d.getDate() + offset * 7);
    const day = d.getDay(); // 0=Sun, 1=Mon...
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday as start
    const monday = new Date(d.setDate(diff));
    monday.setHours(0, 0, 0, 0);
    return monday;
  }

  function getWeekEnd(offset: number): Date {
    const start = getWeekStart(offset);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return end;
  }

  const weekStart = useMemo(() => getWeekStart(weekOffset), [weekOffset]);
  const weekEnd = useMemo(() => getWeekEnd(weekOffset), [weekOffset]);

  const weekDays = useMemo(() => {
    const days: { date: Date; dateStr: string; isToday: boolean; isPast: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const now = new Date();
      const isToday = dateStr === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const isPast = d.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() && !isToday;
      days.push({ date: d, dateStr, isToday, isPast });
    }
    return days;
  }, [weekStart]);

  const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];

  // ── Navigation ──

  function goPrev() {
    if (viewMode === "week") {
      setWeekOffset(weekOffset - 1);
    } else {
      if (currentMonth === 1) { setCurrentYear(currentYear - 1); setCurrentMonth(12); }
      else setCurrentMonth(currentMonth - 1);
    }
    closePanel();
  }

  function goNext() {
    if (viewMode === "week") {
      setWeekOffset(weekOffset + 1);
    } else {
      if (currentMonth === 12) { setCurrentYear(currentYear + 1); setCurrentMonth(1); }
      else setCurrentMonth(currentMonth + 1);
    }
    closePanel();
  }

  function goToday() {
    if (viewMode === "week") {
      setWeekOffset(0);
    } else {
      setCurrentYear(today.getFullYear());
      setCurrentMonth(today.getMonth() + 1);
    }
    closePanel();
  }

  // When switching to week view, sync currentYear/currentMonth with week start
  // so loadItems fetches the right month
  useEffect(() => {
    if (viewMode === "week") {
      setCurrentYear(weekStart.getFullYear());
      setCurrentMonth(weekStart.getMonth() + 1);
    }
  }, [viewMode, weekStart]);

  function closePanel() {
    setSelectedDate(null);
    setModalNewTitle("");
    setModalNewTime("");
    setModalNewDesc("");
    setModalError("");
    setModalSaving(false);
    setRepeatEnabled(false);
    setRepeatType("daily");
    setRepeatInterval(1);
    setRepeatEndDate("");
    setRepeatDays([0]);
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

  function toggleRepeatDay(dayIdx: number) {
    setRepeatDays(prev =>
      prev.includes(dayIdx) ? prev.filter(d => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  }

  async function handleAdd() {
    if (!modalNewTitle.trim() || !selectedDate) return;
    setModalSaving(true);
    setModalError("");
    try {
      const repeatDaysStr = repeatEnabled && repeatType === "weekly" && repeatDays.length > 0
        ? JSON.stringify(repeatDays)
        : null;
      await createCalendarItem({
        title: modalNewTitle.trim(),
        description: modalNewDesc.trim() || null,
        date: selectedDate,
        time: modalNewTime || null,
        is_recurring: repeatEnabled,
        repeat_type: repeatEnabled ? repeatType : null,
        repeat_interval: repeatEnabled ? repeatInterval : 1,
        repeat_end_date: repeatEnabled && repeatEndDate ? repeatEndDate : null,
        repeat_days_of_week: repeatDaysStr,
      });
      setModalNewTitle("");
      setModalNewTime("");
      setModalNewDesc("");
      setRepeatEnabled(false);
      setRepeatType("daily");
      setRepeatInterval(1);
      setRepeatEndDate("");
      setRepeatDays([0]);
      await loadItems();
      onRefetch?.();
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : "Qo'shib bo'lmadi");
    } finally {
      setModalSaving(false);
    }
  }  async function handleToggleDone(itemId: string, currentStatus: string, itemParentId?: string | null) {
    if (currentStatus === "project_deadline") return;
    // Virtual recurrence items can't be toggled — only the parent can be updated
    if (itemParentId) {
      setModalError("Takrorlanuvchi vazifani alohida bajarilgan deb belgilab bo'lmaydi. Barcha takrorlanuvchi vazifalar bir xil holatda bo'ladi.");
      return;
    }
    try {
      await updateCalendarItem(itemId, { status: currentStatus === "done" ? "planned" : "done" });
      await loadItems();
      onRefetch?.();
    } catch {
      // ignore
    }
  }

  async function handleDelete(itemId: string, deleteSeries: boolean, realParentId?: string | null) {
    try {
      // Use the parent's real DB ID for series delete
      const idToDelete = realParentId || itemId;
      if (deleteSeries && window.confirm("Butun takrorlanuvchi seriyani o'chirishni xohlaysizmi?\n\nBarcha takrorlanuvchi vazifalar o'chiriladi.")) {
        await deleteCalendarItem(idToDelete, true);
      } else if (!deleteSeries) {
        // Single item delete: if it's a virtual recurrence, warn the user
        if (realParentId) {
          window.alert("Bu takrorlanuvchi vazifaning bir nusxasi. Butun seriyani o'chirish uchun 🔄 tugmasini bosing.");
          return;
        }
        await deleteCalendarItem(itemId, false);
      } else {
        return;
      }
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
                const isRecurring = item.is_recurring || !!item.parent_id;
                return (
<div key={item.id} className={`cal-side-item ${isDone ? "done" : ""} ${isProjectDeadline ? "deadline" : ""} ${isRecurring ? "recurring" : ""}`}>
                    <button
                      className={`cal-side-check ${isDone ? "checked" : ""}`}
                      onClick={() => {
                        if (!isProjectDeadline && !isPastDate) void handleToggleDone(item.id, item.status, item.parent_id);
                      }}
                      disabled={isProjectDeadline || isPastDate || !!item.parent_id}
                      title={item.parent_id ? "Takrorlanuvchi vazifani alohida belgilab bo'lmaydi" : isProjectDeadline ? "Loyiha muddatini o'zgartirib bo'lmaydi" : isPastDate ? "O'tgan kundagi vazifani o'zgartirib bo'lmaydi" : isDone ? "Qayta ochish" : "Bajarildi"}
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
                      <div className="cal-side-item-marks">
                        {isDone && <mark className="cal-side-done-mark">Bajarildi</mark>}
                        {isProjectDeadline && <mark className="cal-side-deadline-mark">Loyiha muddati</mark>}
                        {isRecurring && (
                          <mark className="cal-side-repeat-mark">
                            <Repeat size={10} />
                            Takrorlanuvchi
                          </mark>
                        )}
                      </div>
                    </div>
                    {!isProjectDeadline && !isPastDate && (
                      <div className="cal-side-item-actions">
                        {isRecurring && (
                          <button className="cal-side-repeat-btn" onClick={() => void handleDelete(item.id, true, item.parent_id)} title="Butun seriyani o'chirish">
                            <Repeat1 size={11} />
                          </button>
                        )}
                        {!item.parent_id && (
                          <button className="cal-side-delete" onClick={() => void handleDelete(item.id, false)} title="O'chirish">
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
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

                {/* ── Repeat toggle ── */}
                <div className="cal-repeat-toggle">
                  <label className="cal-repeat-toggle-label">
                    <input
                      type="checkbox"
                      checked={repeatEnabled}
                      onChange={(e) => setRepeatEnabled(e.target.checked)}
                    />
                    <Repeat size={13} />
                    <span>Takrorlanuvchi</span>
                  </label>
                </div>

                {repeatEnabled && (
                  <div className="cal-repeat-options">
                    <div className="cal-repeat-row">
                      <div className="cal-repeat-field" style={{ flex: 0.5 }}>
                        <span className="cal-repeat-label">Har</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={repeatInterval}
                          onChange={(e) => setRepeatInterval(Math.max(1, parseInt(e.target.value) || 1))}
                          className="cal-repeat-interval-input"
                        />
                      </div>
                      <div className="cal-repeat-field" style={{ flex: 1 }}>
                        <select
                          value={repeatType}
                          onChange={(e) => setRepeatType(e.target.value)}
                          className="cal-repeat-select"
                        >
                          {REPEAT_TYPES.map(rt => (
                            <option key={rt.value} value={rt.value}>{rt.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {repeatType === "weekly" && (
                      <div className="cal-repeat-days">
                        <span className="cal-repeat-label">Qaysi kunlar:</span>
                        <div className="cal-repeat-day-grid">
                          {WEEKDAY_LABELS.map((label, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className={`cal-repeat-day-btn ${repeatDays.includes(idx) ? "active" : ""}`}
                              onClick={() => toggleRepeatDay(idx)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="cal-repeat-field">
                      <span className="cal-repeat-label">Tugash sanasi (ixtiyoriy):</span>
                      <input
                        type="date"
                        value={repeatEndDate}
                        onChange={(e) => setRepeatEndDate(e.target.value)}
                        className="cal-repeat-date-input"
                      />
                    </div>
                  </div>
                )}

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
              {viewMode === "month" ? (
                <>
                  <strong className="calendar-title">{MONTHS[currentMonth - 1]} {currentYear}</strong>
                  <span className="calendar-subtitle">Kunni bosish orqali ish rejani kiritish</span>
                </>
              ) : (
                <>
                  <strong className="calendar-title">
                    {weekStart.getDate()} {MONTHS[weekStart.getMonth()]} — {weekEnd.getDate()} {MONTHS[weekEnd.getMonth()]} {weekStart.getFullYear()}
                  </strong>
                  <span className="calendar-subtitle">Haftalik ko'rinish</span>
                </>
              )}
            </div>
          </div>
          <div className="calendar-header-actions">
            {/* View mode toggle */}
            <div className="cal-view-toggle">
              <button
                className={`cal-view-btn ${viewMode === "month" ? "active" : ""}`}
                onClick={() => { setViewMode("month"); closePanel(); }}
                title="Oy ko'rinishi"
              >
                <Grid3X3 size={13} />
                <span>Oy</span>
              </button>
              <button
                className={`cal-view-btn ${viewMode === "week" ? "active" : ""}`}
                onClick={() => { setViewMode("week"); closePanel(); }}
                title="Hafta ko'rinishi"
              >
                <Columns2 size={13} />
                <span>Hafta</span>
              </button>
            </div>
            <button className="calendar-today-btn" onClick={goToday}>
              {viewMode === "week" ? "Bu hafta" : "Bugun"}
            </button>
            <button className="calendar-nav-btn" onClick={goPrev} title="Oldingi"><ChevronLeft size={15} /></button>
            <button className="calendar-nav-btn" onClick={goNext} title="Keyingi"><ChevronRight size={15} /></button>
          </div>
        </div>

        {/* ── Week View ── */}
        {viewMode === "week" ? (
          loading ? (
            <div className="calendar-loading"><LoaderCircle className="spin" size={18} /></div>
          ) : (
            <div className="cal-week-grid">
              {/* Top header row with day names and dates */}
              <div className="cal-week-time-header">Vaqt</div>
              {weekDays.map((day) => (
                <div
                  key={day.dateStr}
                  className={`cal-week-day-header ${day.isToday ? "today" : ""} ${day.isPast ? "past" : ""}`}
                  onClick={() => selectDate(day.dateStr)}
                >
                  <span className="cal-week-day-name">{DAY_NAMES[day.date.getDay()]}</span>
                  <span className={`cal-week-day-num ${day.isToday ? "today" : ""}`}>{day.date.getDate()}</span>
                </div>
              ))}

              {/* Time slots */}
              {HOURS.map((hour) => {
                const timeLabel = `${String(hour).padStart(2, "0")}:00`;
                return (
<div key={hour} className="cal-week-time-row">
                    <div className="cal-week-time-label">{timeLabel}</div>
                    {weekDays.map((day) => {
                      const dayItems = itemsByDate.get(day.dateStr) || [];
                      const itemsAtHour = dayItems.filter(item => item.time && parseInt(item.time.split(":")[0], 10) === hour);
                      return (
                        <div
                          key={`${day.dateStr}-${hour}`}
                          className={`cal-week-cell ${day.isToday ? "today" : ""} ${day.isPast ? "past" : ""}`}
                        >
                          {itemsAtHour.map((item) => {
                            const isProjectDeadline = item.status === "project_deadline";
                            const isDone = item.status === "done";
                            return (
                              <div
                                key={item.id}
                                className={`cal-week-item ${isDone ? "done" : ""} ${isProjectDeadline ? "deadline" : ""}`}
                                onClick={(e) => { e.stopPropagation(); selectDate(day.dateStr); }}
                                title={`${item.title}${item.time ? ` (${item.time})` : ""}`}
                              >
                                {item.time && <span className="cal-week-item-time">{item.time}</span>}
                                <span className="cal-week-item-title">{item.title}</span>
                                {item.is_recurring && <Repeat size={9} className="cal-week-item-recur" />}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Items without time — shown at bottom in their day column */}
<div className="cal-week-no-time-label">Vaqtsiz</div>
              {weekDays.map((day) => {
                const dayItems = itemsByDate.get(day.dateStr) || [];
                const noTimeItems = dayItems.filter(item => !item.time);
                return (
                  <div key={`notime-${day.dateStr}`} className={`cal-week-cell ${day.isToday ? "today" : ""} ${day.isPast ? "past" : ""}`}>
                    {noTimeItems.map((item) => {
                      const isProjectDeadline = item.status === "project_deadline";
                      const isDone = item.status === "done";
                      return (
                        <div
                          key={item.id}
                          className={`cal-week-item ${isDone ? "done" : ""} ${isProjectDeadline ? "deadline" : ""}`}
                          onClick={() => selectDate(day.dateStr)}
                          title={`${item.title}`}
                        >
                          <span className="cal-week-item-title">{item.title}</span>
                          {item.is_recurring && <Repeat size={9} className="cal-week-item-recur" />}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* ── Month View ── */
          <>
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
          </>
        )}
      </div>
    </div>
  );
}
