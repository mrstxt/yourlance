import {
  BadgeDollarSign,
  Bot,
  Clock,
  KeyRound,
  MailCheck,
  MessageSquareText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  UserRound,
  X
} from "lucide-react";

import type { ProfileConnection, TelegramStatus } from "../lib/types";

type Props = {
  adminEmail: string;
  profileConn: ProfileConnection | null;
  telegramStatus: TelegramStatus | null;
  onClose: () => void;
  onRefresh: () => void;
  onConnectTelegram: () => void;
  isRefreshing: boolean;
};

export function ProfilePanel({
  adminEmail,
  profileConn,
  telegramStatus,
  onClose,
  onRefresh,
  onConnectTelegram,
  isRefreshing,
}: Props) {
  const isConnected = Boolean(profileConn?.session_authorized);
  const connectionColor = isConnected ? "#30d158" : "#ff9f0a";
  const connectionText = isConnected
    ? `Profil ulangan${profileConn?.phone ? ` (${profileConn.phone})` : ""}`
    : "Profil ulanmagan";

  return (
    <>
      <div className="profile-backdrop" onClick={onClose} />
      <div className="profile-panel">
        {/* Header */}
        <div className="profile-header">
          <button className="profile-close" onClick={onClose}>
            <X size={18} />
          </button>
          <div className="profile-header-left">
            <div className="profile-avatar-wrap">
              <div className="profile-avatar">
                <UserRound size={22} />
              </div>
              <span className="profile-avatar-dot" style={{ background: connectionColor }} />
            </div>
            <div>
              <strong className="profile-name">{adminEmail}</strong>
              <span className="profile-role">Foydalanuvchi</span>
            </div>
          </div>
        </div>

        <div className="profile-body">
          {/* Connection status card */}
          <div className="profile-card profile-connect-card">
            <div className="profile-connect-left">
              <div className="profile-connect-icon" style={{ background: isConnected ? "#e8f8ee" : "#fef3c7" }}>
                <Smartphone size={18} style={{ color: isConnected ? "#248a3d" : "#d97706" }} />
              </div>
              <div>
                <strong>Telegram profil</strong>
                <span>{connectionText}</span>
              </div>
            </div>
            <button
              className="profile-connect-btn"
              style={{ background: isConnected ? "rgba(0,0,0,0.04)" : "#0071e3", color: isConnected ? "#1d1d1f" : "#ffffff" }}
              onClick={onConnectTelegram}
            >
              {isConnected ? <><Settings size={14} /> Sozlamalar</> : <><KeyRound size={14} /> Ulash</>}
            </button>
          </div>

          {/* Stats row */}
          <div className="profile-stats">
            <div className="profile-stat-card">
              <ShieldCheck size={15} style={{ color: "#0071e3" }} />
              <div>
                <strong>{isConnected ? "Faol" : "O'chiq"}</strong>
                <span>Sessiya</span>
              </div>
            </div>
            <div className="profile-stat-card">
              <BadgeDollarSign size={15} style={{ color: "#248a3d" }} />
              <div>
                <strong>{telegramStatus?.bot_token_configured ? "✅" : "—"}</strong>
                <span>Bot token</span>
              </div>
            </div>
            <div className="profile-stat-card">
              <MailCheck size={15} style={{ color: "#d97706" }} />
              <div>
                <strong>{telegramStatus?.webhook_secret_configured ? "✅" : "—"}</strong>
                <span>Webhook</span>
              </div>
            </div>
          </div>

          {/* Telegram status */}
          <div className="profile-card">
            <div className="profile-card-header">
              <Bot size={15} />
              <span>Telegram holati</span>
            </div>
            <div className="profile-tg-statuses">
              {[{ label: "Bot token", ok: telegramStatus?.bot_token_configured },
                { label: "Webhook", ok: telegramStatus?.webhook_secret_configured },
                { label: "Profil rejimi", ok: telegramStatus?.profile_mode_enabled },
                { label: "API ID", ok: profileConn?.api_id_configured },
                { label: "API Hash", ok: profileConn?.api_hash_configured },
                { label: "Sessiya", ok: profileConn?.session_authorized },
              ].map((s) => (
                <div key={s.label} className={`profile-tg-chip ${s.ok ? "ok" : "no"}`}>
                  <span className={`profile-tg-dot ${s.ok ? "live" : "off"}`} />
                  {s.label}
                </div>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="profile-actions">
            <button className="profile-action-btn" onClick={onRefresh} disabled={isRefreshing}>
              <RefreshCw size={16} className={isRefreshing ? "spin" : ""} />
              <span>Ma'lumotlarni yangilash</span>
            </button>
          </div>

          {/* Account info */}
          <div className="profile-card">
            <div className="profile-card-header">
              <ShieldCheck size={15} />
              <span>Hisob</span>
            </div>
            <div className="profile-account-row">
              <UserRound size={14} style={{ color: "#6e6e73" }} />
              <span>{adminEmail}</span>
            </div>
            <div className="profile-account-row">
              <Clock size={14} style={{ color: "#6e6e73" }} />
              <span>Freelancer CRM foydalanuvchisi</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
