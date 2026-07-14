import { BadgeDollarSign, Bell, CalendarClock, CheckCircle2, Clock, Flame, LoaderCircle, PiggyBank, Target, X } from "lucide-react";
import { useEffect, useState } from "react";

import { getProjects, getLeads, getGoals } from "../lib/api";
import type { Goal, Lead, Project } from "../lib/types";

type Props = {
  onClose: () => void;
};

type Notification = {
  id: string;
  type: "goal_achieved" | "lead_new" | "deadline_risk" | "payment_received";
  title: string;
  description: string;
  time: string;
  icon: typeof Bell;
  color: string;
};

export function NotificationPanel({ onClose }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [projects, leads, goals] = await Promise.all([
          getProjects(),
          getLeads({ limit: 50, sort_order: "desc" }),
          getGoals(),
        ]);

        if (!active) return;

        const items: Notification[] = [];
        const now = new Date();

        // Goal achievements
        for (const goal of goals) {
          const saved = Number(goal.saved_amount);
          const target = Number(goal.target_amount);
          const pct = Math.min(100, Math.round((saved / target) * 100));
          if (pct >= 100) {
            items.push({
              id: `goal-${goal.id}`,
              type: "goal_achieved",
              title: `✅ Maqsadga erishildi: ${goal.title}`,
              description: `$${saved.toFixed(0)} / $${target.toFixed(0)} — 100% to'plandi!`,
              time: "Hozir",
              icon: PiggyBank,
              color: "#248a3d",
            });
          } else if (pct >= 75) {
            items.push({
              id: `goal-progress-${goal.id}`,
              type: "goal_achieved",
              title: `📊 ${goal.title} ${pct}% ga yetdi`,
              description: `$${saved.toFixed(0)} / $${target.toFixed(0)} yig'ildi`,
              time: "Hozir",
              icon: Target,
              color: "#0071e3",
            });
          }
        }

        // New leads (last 24h)
        const recentLeads = leads.filter((l) => {
          const d = new Date(l.detected_at);
          return (now.getTime() - d.getTime()) < 24 * 60 * 60 * 1000;
        });
        for (const lead of recentLeads.slice(0, 5)) {
          items.push({
            id: `lead-${lead.id}`,
            type: "lead_new",
            title: `🆕 ${lead.sender_name} — ${lead.matched_keyword}`,
            description: `${lead.message_text.slice(0, 80)}${lead.message_text.length > 80 ? "..." : ""}`,
            time: new Date(lead.detected_at).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" }),
            icon: Bell,
            color: "#0071e3",
          });
        }

        // Deadline risks
        for (const project of projects) {
          if (project.deadline && !["paid", "done"].includes(project.status)) {
            const deadline = new Date(project.deadline);
            const daysLeft = Math.round((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            if (daysLeft >= 0 && daysLeft <= 3) {
              const paidPct = Math.round((Number(project.paid_amount) / Math.max(1, Number(project.agreed_price))) * 100);
              items.push({
                id: `deadline-${project.id}`,
                type: "deadline_risk",
                title: `🔥 Deadline: ${project.title}`,
                description: `${daysLeft === 0 ? "Bugun" : `${daysLeft} kun qoldi`} · ${paidPct}% to'langan`,
                time: `${daysLeft} kun`,
                icon: CalendarClock,
                color: "#d70015",
              });
            }
          }
        }

        // Payment received (projects recently marked as paid)
        for (const project of projects) {
          if (project.status === "paid" && Number(project.paid_amount) > 0) {
            items.push({
              id: `payment-${project.id}`,
              type: "payment_received",
              title: `💰 To'lov keldi: ${project.title}`,
              description: `${project.client_name} — $${project.paid_amount}`,
              time: "Yaqinda",
              icon: BadgeDollarSign,
              color: "#248a3d",
            });
          }
        }

        // Sort by priority: deadline risks first, then new leads
        items.sort((a, b) => {
          const order = ["deadline_risk", "lead_new", "goal_achieved", "payment_received"];
          return order.indexOf(a.type) - order.indexOf(b.type);
        });

        setNotifications(items.slice(0, 20));
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <>
      {/* Backdrop */}
      <div className="notif-backdrop" onClick={onClose} />

      {/* Panel */}
      <div className="notif-panel">
        <div className="notif-header">
          <div className="notif-header-left">
            <Bell size={20} />
            <div>
              <strong>Bildirishnomalar</strong>
              <span>{notifications.length} ta yangilik</span>
            </div>
          </div>
          <button className="icon-button-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="notif-list">
          {loading ? (
            <div className="notif-loading">
              <LoaderCircle className="spin" size={20} />
            </div>
          ) : notifications.length === 0 ? (
            <div className="notif-empty">
              <Bell size={32} style={{ opacity: 0.3 }} />
              <strong>Bildirishnoma yo'q</strong>
              <span>Yangi lead, deadline yoki maqsad haqida xabarlar shu yerda chiqadi.</span>
            </div>
          ) : (
            notifications.map((n) => {
              const Icon = n.icon;
              return (
                <div key={n.id} className={`notif-item ${n.type}`}>
                  <div className="notif-icon" style={{ background: `${n.color}15`, color: n.color }}>
                    <Icon size={16} />
                  </div>
                  <div className="notif-body">
                    <strong>{n.title}</strong>
                    <span>{n.description}</span>
                  </div>
                  <small className="notif-time">{n.time}</small>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
