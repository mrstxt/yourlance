import {
  Activity,
  Bot,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getAdminPlatformStats } from "../lib/api";
import type { AdminPlatformStats } from "../lib/api";

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminPlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminPlatformStats();
      setStats(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const growthChart = useMemo(() => {
    if (!stats?.weekly_growth?.length) return null;
    const days = stats.weekly_growth;
    const maxVal = Math.max(...days.map((d) => d.active_users), 1);
    return (
      <div className="admin-dash-chart">
        {days.map((d) => {
          const pct = (d.active_users / maxVal) * 80;
          return (
            <div key={d.date} className="admin-dash-chart-col">
              <div className="admin-dash-chart-bar-wrap">
                <div className="admin-dash-chart-bar" style={{ height: `${pct}%` }} />
              </div>
              <span className="admin-dash-chart-label">
                {new Date(d.date).toLocaleDateString("uz", { weekday: "short" })}
              </span>
            </div>
          );
        })}
      </div>
    );
  }, [stats]);

  const crmUsers = stats?.total_crm_users ?? 0;
  const activeCrmUsers = stats?.active_crm_users ?? 0;
  const trialExpired = stats?.trial_expired_users ?? 0;
  const tgUsers = stats?.total_telegram_users ?? 0;
  const conversations = stats?.total_conversations ?? 0;
  const messages = stats?.total_messages ?? 0;
  const botConnected = stats?.bot_connected ?? 0;
  const activeToday = stats?.active_today ?? 0;

  return (
    <div className="admin-dashboard">
      {error && <div className="error-banner">{error}</div>}

      {/* Header */}
      <div className="admin-dash-header">
        <div>
          <h2>Admin panel</h2>
          <p>Bot monitoring, foydalanuvchilar va tizim holati</p>
        </div>
        <button className="icon-button" title="Yangilash" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={18} className={loading ? "spin" : ""} />
        </button>
      </div>

      {/* Stats hero */}
      <div className="finance-hero" style={{ marginBottom: 14 }}>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f0fe" }}>
            <Users size={24} />
          </div>
          <div>
            <span>CRM foydalanuvchilar</span>
            <strong>{crmUsers}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#e8f8ee" }}>
            <Bot size={24} />
          </div>
          <div>
            <span>Telegram foydalanuvchilar</span>
            <strong>{tgUsers}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#fef3c7" }}>
            <MessageSquareText size={24} />
          </div>
          <div>
            <span>Suhbatlar</span>
            <strong>{conversations}</strong>
          </div>
        </div>
        <div className="finance-hero-card">
          <div className="finance-hero-icon" style={{ background: "#f3e8ff" }}>
            <Activity size={24} />
          </div>
          <div>
            <span>Bugun faol</span>
            <strong>{activeToday}</strong>
          </div>
        </div>
      </div>

      <div className="admin-dash-grid">
        {/* CRM stats */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>CRM foydalanuvchilar</h2>
            <Users size={18} />
          </div>
          <div className="admin-dash-stat-list">
            <div className="admin-dash-stat-row">
              <span>Jami ro'yxatdan o'tgan</span>
              <strong>{crmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Faol</span>
              <strong style={{ color: "#248a3d" }}>{activeCrmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Bloklangan</span>
              <strong style={{ color: "#d70015" }}>{crmUsers - activeCrmUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Trial muddati tugagan</span>
              <strong style={{ color: "#b06000" }}>{trialExpired}</strong>
            </div>
          </div>
        </div>

        {/* Telegram stats */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Bot faoliyati</h2>
            <Bot size={18} />
          </div>
          <div className="admin-dash-stat-list">
            <div className="admin-dash-stat-row">
              <span>Telegram foydalanuvchilar</span>
              <strong>{tgUsers}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Botga ulangan</span>
              <strong>{botConnected}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Jami suhbatlar</span>
              <strong>{conversations}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Jami xabarlar</span>
              <strong>{messages}</strong>
            </div>
            <div className="admin-dash-stat-row">
              <span>Bugun faol</span>
              <strong style={{ color: "#0071e3" }}>{activeToday}</strong>
            </div>
          </div>
        </div>

        {/* Weekly growth */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Haftalik o'sish</h2>
            <TrendingUp size={18} />
          </div>
          {stats?.weekly_growth?.length ? (
            <div className="admin-dash-growth">
              {growthChart}
              <div className="admin-dash-growth-stats">
                <div className="admin-dash-growth-item">
                  <TrendingUp size={14} style={{ color: "#248a3d" }} />
                  <div>
                    <span>Yangi foydalanuvchilar</span>
                    <strong>
                      {stats.weekly_growth.reduce((s, d) => s + d.new_users, 0)}
                    </strong>
                  </div>
                </div>
                <div className="admin-dash-growth-item">
                  <MessageSquareText size={14} style={{ color: "#0071e3" }} />
                  <div>
                    <span>Yangi xabarlar</span>
                    <strong>
                      {stats.weekly_growth.reduce((s, d) => s + d.new_messages, 0)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ marginTop: 8 }}>
              <span>Haftalik ma'lumot yo'q</span>
            </div>
          )}
        </div>

        {/* System status */}
        <div className="panel">
          <div className="panel-header compact">
            <h2>Tizim holati</h2>
            <ShieldCheck size={18} />
          </div>
          <div className="admin-dash-system">
            {[
              { label: "CRM foydalanuvchilar", ok: crmUsers > 0, icon: Users },
              { label: "Telegram bot", ok: tgUsers > 0, icon: Bot },
              { label: "Faol suhbatlar", ok: conversations > 0, icon: MessageSquareText },
              { label: "Haftalik o'sish", ok: stats?.weekly_growth?.some((d) => d.new_users > 0) ?? false, icon: TrendingUp },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="admin-dash-sys-row">
                  <div className={`admin-dash-sys-dot ${item.ok ? "ok" : "no"}`} />
                  <Icon size={13} style={{ color: item.ok ? "#248a3d" : "#6e6e73" }} />
                  <span>{item.label}</span>
                  <strong style={{ color: item.ok ? "#248a3d" : "#6e6e73" }}>
                    {item.ok ? "Ishlaydi" : "Ma'lumot yo'q"}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
