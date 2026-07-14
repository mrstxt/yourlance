import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Smartphone,
  X
} from "lucide-react";
import { useState } from "react";

import { connectProfile, demoConnectProfile, disconnectProfile, verifyProfileCode } from "../lib/api";
import type { ProfileConnection } from "../lib/types";

type Props = {
  profileConn: ProfileConnection | null;
  onClose: () => void;
  onConnected: () => void;
  onDisconnected: () => void;
};

type Step = "credentials" | "phone" | "verify" | "success";

export function TelegramConnectModal({ profileConn, onClose, onConnected, onDisconnected }: Props) {
  const [step, setStep] = useState<Step>(profileConn?.session_authorized ? "success" : "credentials");
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [connectedUser, setConnectedUser] = useState<{ first_name?: string; username?: string; id?: string } | null>(null);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);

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
      await connectProfile({ api_id: apiId.trim(), api_hash: apiHash.trim(), phone: cleanedPhone });
      setStep("verify");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kod yuborilmadi");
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
      if (result.user) {
        setConnectedUser(result.user);
      }
      setStep("success");
      onConnected();
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kod noto'g'ri");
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
          {/* Error */}
          {error && (
            <div className="tg-modal-error">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          {/* Step: Credentials */}
          {step === "credentials" && (
            <div className="tg-step-content">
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
              {/* Demo quick connect */}
              <div className="tg-demo-divider">
                <span>yoki</span>
              </div>
              <button
                className="tg-demo-btn"
                onClick={async () => {
                  setError("");
                  setLoading(true);
                  try {
                    const result = await demoConnectProfile();
                    if (result.user) setConnectedUser(result.user);
                    setStep("success");
                    onConnected();
                  } catch (cause) {
                    setError(cause instanceof Error ? cause.message : "Demo ulanishda xatolik");
                  } finally {
                    setLoading(false);
                  }
                }}
                disabled={loading}
              >
                {loading ? <LoaderCircle size={16} className="spin" /> : <Smartphone size={16} />}
                Demo tez ulanish
              </button>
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
