import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  X
} from "lucide-react";
import { useEffect, useState } from "react";

import { connectProfile, disconnectProfile, verifyProfileCode, verifyProfilePassword } from "../lib/api";
import type { ProfileConnection } from "../lib/types";

type Props = {
  profileConn: ProfileConnection | null;
  onClose: () => void;
  onConnected: () => void;
  onDisconnected: () => void;
};

type Step = "credentials" | "phone" | "verify" | "2fa_password" | "success";

export function TelegramConnectModal({ profileConn, onClose, onConnected, onDisconnected }: Props) {
  const [step, setStep] = useState<Step>(profileConn?.session_authorized ? "success" : "credentials");
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");
  const [tgUserId, setTgUserId] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [twoFAPassword, setTwoFAPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [connectedUser, setConnectedUser] = useState<{ first_name?: string; username?: string; id?: string } | null>(null);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Countdown timer for SMS resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown(prev => prev - 1);
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  async function handleSendCode() {
    setError("");
    if (!apiId.trim() || !apiHash.trim() || !phone.trim()) {
      setError("Barcha maydonlarni to'ldiring");
      return;
    }
    // Basic phone validation
    const cleanedPhone = phone.replace(/[\s\-\(\)]/g, "");
    if (!cleanedPhone.startsWith("+") || cleanedPhone.length < 10) {
      setError("Telefon raqam +998901234567 formatida bo'lishi kerak");
      return;
    }
setLoading(true);
    try {
      await connectProfile({ api_id: apiId.trim(), api_hash: apiHash.trim(), phone: cleanedPhone, tg_user_id: tgUserId.trim() || undefined });
      setStep("verify");
      setResendCooldown(60);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kod yuborilmadi");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    setError("");
    if (resendCooldown > 0) return;
    const cleanedPhone = phone.replace(/[\s\-\(\)]/g, "");
    setLoading(true);
    try {
      await connectProfile({ api_id: apiId.trim(), api_hash: apiHash.trim(), phone: cleanedPhone, tg_user_id: tgUserId.trim() || undefined });
      setResendCooldown(60);
      setVerifyCode("");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kod qayta yuborilmadi");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode() {
    setError("");
    if (!verifyCode.trim()) {
      setError("Kodni kiriting");
      return;
    }
    setLoading(true);
    try {
      const result = await verifyProfileCode(verifyCode.trim());
      if (result.status === "2fa_required") {
        // ✅ Kod to'g'ri! Endi 2FA parol talab qilinadi
        setStep("2fa_password");
        setTwoFAPassword("");
        setError("");
      } else {
        if (result.user) {
          setConnectedUser(result.user);
        }
        setStep("success");
        onConnected();
        setError("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kod noto'g'ri");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyPassword() {
    setError("");
    if (!twoFAPassword.trim()) {
      setError("Iltimos, Telegram profilingiz parolini kiriting");
      return;
    }
    if (twoFAPassword.trim().length < 2) {
      setError("Parol kamida 2 ta belgidan iborat bo'lishi kerak");
      return;
    }
    setLoading(true);
    try {
      const result = await verifyProfilePassword(twoFAPassword.trim());
      if (result.user) {
        setConnectedUser(result.user);
      }
      setStep("success");
      onConnected();
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "❌ Parol noto'g'ri. Qaytadan urinib ko'ring.");
      // Clear password for retry
      setTwoFAPassword("");
      // Focus on password input after error
      setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>('input[name="2fa_password"]');
        if (input) input.focus();
      }, 100);
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setLoading(true);
    setError("");
    try {
      await disconnectProfile();
      onDisconnected();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Uzib bo'lmadi");
    } finally {
      setLoading(false);
    }
  }

  function goToStep(target: Step) {
    setError("");
    setStep(target);
  }

  const steps = [
    { key: "credentials" as Step, label: "API ma'lumotlari", icon: KeyRound },
    { key: "verify" as Step, label: "Tasdiqlash", icon: ShieldCheck },
    { key: "2fa_password" as Step, label: "2FA parol", icon: LockKeyhole },
    { key: "success" as Step, label: "Tayyor", icon: CheckCircle2 },
  ];

  const currentStepIndex = steps.findIndex((s) => s.key === step);

  return (
    <>
      <div className="modal-backdrop" onClick={onClose} />
      <div className="tg-connect-modal">
        {/* Header */}
        <div className="tg-modal-header">
          <div className="tg-modal-header-left">
            <div className="tg-modal-icon">
              <Smartphone size={22} />
            </div>
            <div>
              <strong>Telegram profilni ulash</strong>
              <span>Shaxsiy profilingiz orqali guruhlarni kuzatish</span>
            </div>
          </div>
          <button className="tg-modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Stepper */}
        <div className="tg-stepper">
          {steps.map((s, i) => {
            const StepIcon = s.icon;
            const isActive = i <= currentStepIndex;
            const isCurrent = i === currentStepIndex;
            return (
              <div className="tg-step" key={s.key}>
                <div className={`tg-step-circle ${isActive ? "active" : ""} ${isCurrent ? "current" : ""}`}>
                  {i < currentStepIndex ? <CheckCircle2 size={14} /> : <StepIcon size={14} />}
                </div>
                <span className={`tg-step-label ${isActive ? "active" : ""}`}>{s.label}</span>
                {i < steps.length - 1 && <div className={`tg-step-line ${i < currentStepIndex ? "done" : ""}`} />}
              </div>
            );
          })}
        </div>

        {/* Content */}
        <div className="tg-modal-body">
          {/* Error with retry */}
          {error && (
            <div className="tg-modal-error">
              <div className="tg-modal-error-left">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
              {(step === "credentials" || step === "verify" || step === "2fa_password") && (
                <button
                  className="tg-error-retry-btn"
                  onClick={() => {
                    if (step === "credentials") void handleSendCode();
                    else if (step === "verify") void handleVerifyCode();
                    else if (step === "2fa_password") void handleVerifyPassword();
                  }}
                  disabled={loading}
                  title="Qayta urinish"
                >
                  <RefreshCw size={12} className={loading ? "spin" : ""} />
                  Qayta urinish
                </button>
              )}
            </div>
          )}

          {/* Step: Credentials */}
          {step === "credentials" && (
            <div className="tg-step-content">
              {/* Bot link info bar */}
              <div className="tg-bot-link-bar">
                <Bot size={16} />
                <div>
                  <strong>Bot orqali ulanish</strong>
                  <span>
                    Botga{" "}
                    <a href="https://t.me/yourlance_bot" target="_blank" rel="noreferrer">
                      @yourlance_bot <ExternalLink size={10} />
                    </a>{" "}
                    /start yozing yoki quyidagi ma'lumotlarni kiriting
                  </span>
                </div>
              </div>
              <div className="tg-step-header">
                <h3>API ID va API Hash</h3>
                <p>
                  Bu ma'lumotlarni{" "}
                  <a href="https://my.telegram.org" target="_blank" rel="noreferrer">
                    my.telegram.org <ExternalLink size={12} />
                  </a>{" "}
                  saytidan oling.
                </p>
              </div>
              <div className="tg-form-group">
                <label>
                  <KeyRound size={14} />
                  <span>API ID</span>
                </label>
                <input
                  type="text"
                  placeholder="123456"
                  value={apiId}
                  onChange={(e) => setApiId(e.target.value)}
                  autoFocus
                  name="api_id"
                />
              </div>
              <div className="tg-form-group">
                <label>
                  <Fingerprint size={14} />
                  <span>API Hash</span>
                </label>
                <input
                  type="text"
                  placeholder="your_api_hash_here"
                  value={apiHash}
                  onChange={(e) => setApiHash(e.target.value)}
                  name="api_hash"
                />
              </div>
              <div className="tg-form-group">
                <label>
                  <Smartphone size={14} />
                  <span>Telefon raqam</span>
                </label>
                <input
                  type="tel"
                  placeholder="+998901234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  name="modal_phone"
                />
              </div>
              <div className="tg-form-group">
                <label>
                  <Bot size={14} />
                  <span>Telegram User ID (ixtiyoriy)</span>
                </label>
                <input
                  type="text"
                  placeholder="123456789"
                  value={tgUserId}
                  onChange={(e) => setTgUserId(e.target.value)}
                  name="tg_user_id"
                />
                <span className="tg-config-hint">
                  Botga /start yozib oling yoki @userinfobot dan ID ni oling. Bu ID orqali bot sizga xabar yuboradi
                </span>
              </div>
              <div className="tg-tip">
                <AlertCircle size={12} />
                <span>Telegram profilingiz bilan bir xil raqamni kiriting. Kod shu raqamga keladi.</span>
              </div>
              <div className="tg-modal-actions">
                <button className="tg-btn-cancel" onClick={onClose}>
                  Bekor qilish
                </button>
                <button className="tg-btn-primary" onClick={handleSendCode} disabled={loading}>
                  {loading ? <LoaderCircle size={16} className="spin" /> : <ArrowRight size={16} />}
                  {loading ? "Yuborilmoqda..." : "Kod yuborish"}
                </button>
              </div>

            </div>
          )}

          {/* Step: Verify code */}
          {step === "verify" && (
            <div className="tg-step-content">
              <div className="tg-step-header">
                <h3>Tasdiqlash kodini kiriting</h3>
                <p>
                  Telegram messenger'ga <strong>{phone || "+998XXXXXXXX"}</strong> raqamiga SMS yoki Telegram xabar orqali
                  kod yubordik.
                </p>
              </div>
              <div className="tg-code-input-wrap">
                <input
                  className="tg-code-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="00000"
                  value={verifyCode}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9]/g, "");
                    setVerifyCode(val);
                  }}
                  maxLength={6}
                  autoFocus
                  name="verify_code"
                />
              </div>
              {/* Resend button with timer */}
              <div className="tg-resend-area">
                <button
                  className={`tg-resend-btn ${resendCooldown > 0 ? "cooldown" : ""}`}
                  onClick={() => void handleResendCode()}
                  disabled={resendCooldown > 0 || loading}
                  title={resendCooldown > 0 ? `${resendCooldown} soniya kuting` : "Kodni qayta yuborish"}
                >
                  {resendCooldown > 0 ? (
                    <>
                      <Send size={13} />
                      <span>{resendCooldown} soniya</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={13} />
                      <span>Kodni qayta yuborish</span>
                    </>
                  )}
                </button>
                <div className={`tg-resend-timer ${resendCooldown > 0 ? "active" : ""}`}>
                  <div className="tg-resend-timer-bar" style={{ width: `${(resendCooldown / 60) * 100}%` }} />
                </div>
              </div>

              <div className="tg-tip">
                <AlertCircle size={12} />
                <span>Kodni Telegram'dan oling va yuqoridagi maydonga kiriting. Odatda 5 xonali son.</span>
              </div>
              <div className="tg-modal-actions">
                <button className="tg-btn-cancel" onClick={() => goToStep("credentials")}>
                  <ArrowLeft size={16} />
                  Ortga
                </button>
                <button className="tg-btn-primary" onClick={handleVerifyCode} disabled={loading || verifyCode.length < 3}>
                  {loading ? <LoaderCircle size={16} className="spin" /> : <ShieldCheck size={16} />}
                  {loading ? "Tekshirilmoqda..." : "Tasdiqlash"}
                </button>
              </div>
            </div>
          )}

          {/* Step: 2FA Password */}
          {step === "2fa_password" && (
            <div className="tg-step-content">
              {/* Code verified success indicator */}
              <div className="tg-2fa-success-banner">
                <CheckCircle2 size={16} />
                <span>📱 Telefon raqam tasdiqlandi! Endi parolni kiriting.</span>
              </div>

              <div className="tg-step-header">
                <h3>
                  <LockKeyhole size={20} />
                  Ikki bosqichli autentifikatsiya (2FA)
                </h3>
                <p>
                  Telegram profilingizda ikki bosqichli autentifikatsiya yoqilgan.
                  Kod muvaffaqiyatli tasdiqlandi. Profilingizga kirish uchun 
                  <strong> Telegram parolini </strong> kiriting.
                </p>
              </div>
              <div className="tg-form-group">
                <label>
                  <LockKeyhole size={14} />
                  <span>2FA parol</span>
                </label>
                <div className="tg-password-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Telegram profilingiz paroli"
                    value={twoFAPassword}
                    onChange={(e) => setTwoFAPassword(e.target.value)}
                    autoFocus
                    name="2fa_password"
                    autoComplete="off"
                    className={`tg-password-input ${error ? "error" : ""}`}
                    onKeyDown={(e) => { if (e.key === 'Enter') void handleVerifyPassword(); }}
                  />
                  <button
                    type="button"
                    className="tg-password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    title={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Password strength hint */}
              {twoFAPassword.length > 0 && twoFAPassword.length < 4 && (
                <div className="tg-tip tg-tip-warn">
                  <AlertCircle size={12} />
                  <span>Parol juda qisqa. Telegram 2FA parolingizni to'liq kiriting.</span>
                </div>
              )}

              <div className="tg-tip">
                <LockKeyhole size={12} />
                <span>
                  Bu <strong>Telegram profilingiz</strong> ni himoya qiluvchi qo'shimcha parol.
                  Telegram Settings → Privacy and Security → Two-Step Verification da o'rnatilgan.
                </span>
              </div>
              <div className="tg-modal-actions">
                <button className="tg-btn-cancel" onClick={() => goToStep("verify")}>
                  <ArrowLeft size={16} />
                  Ortga
                </button>
                <button className="tg-btn-primary" onClick={handleVerifyPassword} disabled={loading || !twoFAPassword.trim()}>
                  {loading ? <LoaderCircle size={16} className="spin" /> : <LockKeyhole size={16} />}
                  {loading ? "Tekshirilmoqda..." : "Parolni tasdiqlash"}
                </button>
              </div>
            </div>
          )}

          {/* Step: Success */}
          {step === "success" && (
            <div className="tg-step-content">
              <div className="tg-success-animation">
                <div className="tg-success-circle">
                  <CheckCircle2 size={40} />
                </div>
              </div>
              <div className="tg-step-header" style={{ textAlign: "center" }}>
                <h3>Profil muvaffaqiyatli ulandi! 🎉</h3>
                <p>Endi guruhlardan leadlarni yig'ish va profilingiz orqali javob yozish mumkin.</p>
              </div>
              {connectedUser && (
                <div className="tg-connected-user">
                  <div className="tg-user-avatar">
                    {connectedUser.first_name ? connectedUser.first_name.charAt(0).toUpperCase() : "?"}
                  </div>
                  <div className="tg-user-info">
                    <strong>{connectedUser.first_name || "Foydalanuvchi"}</strong>
                    {connectedUser.username && <span>@{connectedUser.username}</span>}
                    {connectedUser.id && <small>ID: {connectedUser.id}</small>}
                  </div>
                </div>
              )}
              <div className="tg-feature-list">
                <div className="tg-feature-item">
                  <CheckCircle2 size={14} />
                  <span>Guruh xabarlari avtomatik kuzatiladi</span>
                </div>
                <div className="tg-feature-item">
                  <CheckCircle2 size={14} />
                  <span>Kalit so'zlar bo'yicha lead aniqlanadi</span>
                </div>
                <div className="tg-feature-item">
                  <CheckCircle2 size={14} />
                  <span>Mijoz profilingizga yozishingiz mumkin</span>
                </div>
              </div>
              <div className="tg-modal-actions">
                <button className="tg-btn-primary" onClick={onClose}>
                  <CheckCircle2 size={16} />
                  Tayyor
                </button>
              </div>
              {showDisconnectConfirm ? (
                <div className="tg-disconnect-confirm">
                  <p>Profilingizni uzish — barcha seans ma'lumotlari o'chadi. Davom etasizmi?</p>
                  <div className="tg-modal-actions">
                    <button className="tg-btn-cancel" onClick={() => setShowDisconnectConfirm(false)}>
                      Bekor qilish
                    </button>
                    <button className="tg-btn-danger" onClick={handleDisconnect} disabled={loading}>
                      {loading ? <LoaderCircle size={16} className="spin" /> : null}
                      Ha, uzish
                    </button>
                  </div>
                </div>
              ) : (
                <button className="tg-btn-disconnect" onClick={() => setShowDisconnectConfirm(true)}>
                  Profilni uzish
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer with help link */}
        <div className="tg-modal-footer">
          <span>
            <ExternalLink size={12} />
            <a href="https://my.telegram.org" target="_blank" rel="noreferrer">my.telegram.org</a>
            — API ID va Hash ni olish
          </span>
        </div>
      </div>
    </>
  );
}
