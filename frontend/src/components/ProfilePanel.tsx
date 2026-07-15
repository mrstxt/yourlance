import {
  AlertCircle,
  BadgeDollarSign,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  LoaderCircle,
  MailCheck,
  MessageSquareText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
  X
} from "lucide-react";
import { useState } from "react";

import { changeUserPassword } from "../lib/api";
import type { ProfileConnection, TelegramStatus } from "../lib/types";

type Props = {
  adminEmail: string;
  username?: string | null;
  fullName?: string | null;
  userEmail?: string | null;
  profileConn: ProfileConnection | null;
  telegramStatus: TelegramStatus | null;
  onClose: () => void;
  onRefresh: () => void;
  onConnectTelegram: () => void;
  isRefreshing: boolean;
};

function formatRelativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Hozirgina";
  if (diffMins < 60) return `${diffMins} min. oldin`;
  if (diffHours < 24) return `${diffHours} soat oldin`;
  if (diffDays < 7) return `${diffDays} kun oldin`;
  return date.toLocaleDateString("uz-UZ", { day: "numeric", month: "short" });
}

export function ProfilePanel({
  adminEmail,
  username,
  fullName,
  userEmail,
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

  // Password change state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  // User info visibility
  const [showUserInfo, setShowUserInfo] = useState(false);

  async function handleChangePassword() {
    setPwError("");
    setPwSuccess("");
    if (!currentPassword || !newPassword) {
      setPwError("Barcha maydonlarni to'ldiring");
      return;
    }
    if (newPassword.length < 4) {
      setPwError("Yangi parol kamida 4 belgidan iborat bo'lishi kerak");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("Yangi parol va tasdiqlash mos kelmadi");
      return;
    }
    setPwLoading(true);
    try {
      const result = await changeUserPassword(currentPassword, newPassword);
      setPwSuccess(result.message || "Parol muvaffaqiyatli o'zgartirildi");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setShowPasswordForm(false);
        setPwSuccess("");
      }, 2000);
    } catch (cause) {
      setPwError(cause instanceof Error ? cause.message : "Parolni o'zgartirishda xato");
    } finally {
      setPwLoading(false);
    }
  }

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

          {/* Telegram account details */}
          {isConnected && (
            <div className="profile-card">
              <div className="profile-card-header">
                <Smartphone size={15} />
                <span>Akkaunt tafsilotlari</span>
              </div>
              <div className="profile-account-details">
                {profileConn?.phone && (
                  <div className="profile-account-row">
                    <Smartphone size={14} style={{ color: "#0071e3" }} />
                    <span>
                      <span className="profile-info-label">Telefon:</span>{" "}
                      <strong>***{profileConn.phone}</strong>
                    </span>
                  </div>
                )}
                {profileConn?.tg_user_id && (
                  <div className="profile-account-row">
                    <Fingerprint size={14} style={{ color: "#5856d6" }} />
                    <span>
                      <span className="profile-info-label">User ID:</span>{" "}
                      <strong>{profileConn.tg_user_id}</strong>
                    </span>
                  </div>
                )}
                {profileConn?.last_activity && (
                  <div className="profile-account-row">
                    <Clock size={14} style={{ color: "#6e6e73" }} />
                    <span>
                      <span className="profile-info-label">Oxirgi faollik:</span>{" "}
                      <strong>{formatRelativeTime(profileConn.last_activity)}</strong>
                    </span>
                  </div>
                )}
                <div className="profile-account-row">
                  <Users size={14} style={{ color: "#0071e3" }} />
                  <span>
                    <span className="profile-info-label">Kuzatilgan guruhlar:</span>{" "}
                    <strong>{profileConn?.monitored_groups_count ?? 0}</strong>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Connection history — last error log */}
          {profileConn?.last_error && (
            <div className="profile-card">
              <div className="profile-card-header">
                <AlertCircle size={15} style={{ color: "#d70015" }} />
                <span style={{ color: "#d70015" }}>Oxirgi xatolik</span>
              </div>
              <div className="profile-error-log">
                <div className="profile-error-icon">
                  <AlertCircle size={14} />
                </div>
                <div className="profile-error-body">
                  <strong>{profileConn.last_error}</strong>
                  {profileConn.last_error_at && (
                    <span>{formatRelativeTime(profileConn.last_error_at)}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Connection status timeline */}
          <div className="profile-card">
            <div className="profile-card-header">
              <Clock size={15} />
              <span>Ulanish holati</span>
            </div>
            <div className="profile-timeline">
              <div className="profile-timeline-item">
                <span className={`profile-timeline-dot ${isConnected ? "live" : "off"}`} />
                <div className="profile-timeline-body">
                  <strong>{isConnected ? "Profil ulangan" : "Profil ulanmagan"}</strong>
                  <span>
                    {isConnected
                      ? profileConn?.last_activity
                        ? `So'nggi faollik: ${formatRelativeTime(profileConn.last_activity)}`
                        : "Hozirgina ulangan"
                      : profileConn?.api_id_configured
                        ? "API ma'lumotlari saqlangan, sessiya yo'q"
                        : "API ma'lumotlari kiritilmagan"}
                  </span>
                </div>
              </div>
              {profileConn?.phone_configured && (
                <div className="profile-timeline-item">
                  <span className={`profile-timeline-dot ${isConnected ? "done" : ""}`} />
                  <div className="profile-timeline-body">
                    <strong>Telefon raqam</strong>
                    <span>***{profileConn.phone || "saqlangan"}</span>
                  </div>
                </div>
              )}
              {profileConn?.tg_user_id && (
                <div className="profile-timeline-item">
                  <span className={`profile-timeline-dot ${isConnected ? "done" : ""}`} />
                  <div className="profile-timeline-body">
                    <strong>Telegram ID</strong>
                    <span>{profileConn.tg_user_id}</span>
                  </div>
                </div>
              )}
              <div className="profile-timeline-item">
                <span className={`profile-timeline-dot ${telegramStatus?.bot_token_configured ? "done" : "off"}`} />
                <div className="profile-timeline-body">
                  <strong>Bot token</strong>
                  <span>{telegramStatus?.bot_token_configured ? "Sozlangan" : "Sozlanmagan"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Ma'lumotlarim (User Info) ── */}
          <div className="profile-card">
            <button
              className="profile-card-header profile-card-header-btn"
              onClick={() => setShowUserInfo(!showUserInfo)}
            >
              <UserRound size={15} />
              <span>Ma'lumotlarim</span>
              <span className={`profile-collapse-arrow ${showUserInfo ? "open" : ""}`}>▾</span>
            </button>
            {showUserInfo && (
              <div className="profile-user-info">
                <div className="profile-account-row">
                  <UserRound size={14} style={{ color: "#6e6e73" }} />
                  <span>
                    <span className="profile-info-label">Email:</span>{" "}
                    <strong>{userEmail || adminEmail}</strong>
                  </span>
                </div>
                {username && (
                  <div className="profile-account-row">
                    <Fingerprint size={14} style={{ color: "#0071e3" }} />
                    <span>
                      <span className="profile-info-label">Username:</span>{" "}
                      <strong>@{username}</strong>
                    </span>
                  </div>
                )}
                {fullName && (
                  <div className="profile-account-row">
                    <UserRound size={14} style={{ color: "#248a3d" }} />
                    <span>
                      <span className="profile-info-label">To'liq ism:</span>{" "}
                      <strong>{fullName}</strong>
                    </span>
                  </div>
                )}
                <div className="profile-account-row">
                  <BadgeDollarSign size={14} style={{ color: "#d97706" }} />
                  <span>
                    <span className="profile-info-label">Rol:</span>{" "}
                    <strong>Freelancer CRM foydalanuvchisi</strong>
                  </span>
                </div>

                {/* Parolni o'zgartirish */}
                <div className="profile-pw-section">
                  {showPasswordForm ? (
                    <div className="profile-pw-form">
                      <div className="profile-pw-field">
                        <label>
                          <KeyRound size={13} />
                          <span>Joriy parol</span>
                        </label>
                        <div className="profile-pw-input-wrap">
                          <input
                            type={showPw ? "text" : "password"}
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="••••••••"
                            name="current_password"
                          />
                        </div>
                      </div>
                      <div className="profile-pw-field">
                        <label>
                          <KeyRound size={13} />
                          <span>Yangi parol</span>
                        </label>
                        <input
                          type={showPw ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Kamida 4 belgi"
                          minLength={4}
                          name="new_password"
                        />
                      </div>
                      <div className="profile-pw-field">
                        <label>
                          <KeyRound size={13} />
                          <span>Yangi parolni tasdiqlash</span>
                        </label>
                        <input
                          type={showPw ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Yana bir marta kiriting"
                          name="confirm_password"
                        />
                      </div>
                      <div className="profile-pw-actions">
                        <button
                          className="profile-pw-toggle-btn"
                          onClick={() => setShowPw(!showPw)}
                          title={showPw ? "Parolni yashirish" : "Parolni ko'rsatish"}
                        >
                          {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button
                          className="profile-pw-cancel"
                          onClick={() => {
                            setShowPasswordForm(false);
                            setPwError("");
                            setPwSuccess("");
                            setCurrentPassword("");
                            setNewPassword("");
                            setConfirmPassword("");
                          }}
                        >
                          Bekor qilish
                        </button>
                        <button
                          className="profile-pw-save"
                          onClick={() => void handleChangePassword()}
                          disabled={pwLoading}
                        >
                          {pwLoading ? <LoaderCircle size={14} className="spin" /> : <CheckCircle2 size={14} />}
                          {pwLoading ? "..." : "Saqlash"}
                        </button>
                      </div>
                      {pwError && <div className="profile-pw-error">{pwError}</div>}
                      {pwSuccess && <div className="profile-pw-success">{pwSuccess}</div>}
                    </div>
                  ) : (
                    <button className="profile-pw-change-btn" onClick={() => setShowPasswordForm(true)}>
                      <KeyRound size={14} />
                      Parolni o'zgartirish
                    </button>
                  )}
                </div>
              </div>
            )}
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
            {profileConn?.tg_user_id && (
              <div className="profile-account-row">
                <Fingerprint size={14} style={{ color: "#0071e3" }} />
                <span>Telegram ID: <strong>{profileConn.tg_user_id}</strong></span>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
