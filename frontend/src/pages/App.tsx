import {
  Activity,
  ArrowLeft,
  Award,
  BadgeDollarSign,
  Bell,
  Bot,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Columns,
  ExternalLink,
  Flame,
  HelpCircle,
  Inbox,
  KeyRound,
  LayoutDashboard,
  ListOrdered,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Terminal,
  TrendingUp,
  UserRound,
  Users
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { AdminDashboard } from "../components/AdminDashboard";
import { AdminPanel } from "../components/AdminPanel";
import { AdminSupport } from "../components/AdminSupport";
import { AdminTelegramConnections } from "../components/AdminTelegramConnections";
import { AdminUsers } from "../components/AdminUsers";
import { AuditLogView } from "../components/AuditLogView";
import { AdminBotLog } from "../components/AdminBotLog";
import { NotificationPanel } from "../components/NotificationPanel";
import { ProfilePanel } from "../components/ProfilePanel";
import { TelegramConnectModal } from "../components/TelegramConnectModal";
import { CalendarView } from "../components/CalendarView";
import { PortfolioView } from "../components/PortfolioView";
import { DashboardAnalysis } from "../components/DashboardAnalysis";
import { DashboardHome } from "../components/DashboardHome";
import { FinancePanel } from "../components/FinancePanel";
import { LeadInbox } from "../components/LeadInbox";
import { PaymentBreakdownView } from "../components/PaymentBreakdown";
import { ProjectBoard } from "../components/ProjectBoard";
import {
  AUTH_UNAUTHORIZED_EVENT,
  getAccessToken,
  getCurrentAdmin,
  getCurrentUser,
  getGoals,
  getKeywords,
  getLeads,
  getPanelMode,
  getProfileConnection,
  getProfileInbox,
  getProjects,
  getTelegramStatus,
  login,
  loginUser,
  logout,
  registerUser,
  setPanelMode,
  setupDemo,
  checkUsername
} from "../lib/api";
import type { UserInfo } from "../lib/api";
import type {
  Goal,
  Keyword,
  Lead,
  ProfileConnection,
  Project,
  TelegramInboxMessage,
  TelegramStatus
} from "../lib/types";

type AuthState = "checking" | "anonymous" | "authenticated";

export function App() {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [panelMode, setPanelMode] = useState<"crm" | "admin">("crm");
  const [activeView, setActiveView] = useState<"dashboard" | "leads" | "board" | "analysis" | "finance" | "chat" | "calendar" | "payments" | "portfolio" | "support" | "admin_dashboard" | "admin_users" | "admin_settings" | "admin_audit" | "admin_botlog" | "admin_telegram_connections">("dashboard");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [profileConn, setProfileConn] = useState<ProfileConnection | null>(null);
  const [showTgModal, setShowTgModal] = useState(false);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  function handleOpenNotifs() {
    setNotifCount(0);
    setShowNotifPanel(true);
  }

  useEffect(() => {
    let active = true;

    async function checkSession() {
      if (!getAccessToken()) {
        if (active) setAuthState("anonymous");
        return;
      }

      const storedMode = getPanelMode();

      // Saqlangan mode bo'yicha tekshiramiz
      if (storedMode === "admin") {
        try {
          const admin = await getCurrentAdmin();
          if (active) {
            setAdminEmail(admin.email);
            setPanelMode("admin");
            setAuthState("authenticated");
          }
          return;
        } catch {
          // Admin backend ishlamasa, CRM ga o'tamiz
        }
      }

      // CRM user sifatida tekshiramiz
      try {
        const user = await getCurrentUser();
        if (active) {
          setAdminEmail(user.email);
          setPanelMode("crm");
          setAuthState("authenticated");
        }
        return;
      } catch {
        // CRM backend ishlamasa, admin ga o'tamiz
      }

      // Admin sifatida tekshiramiz
      try {
        const admin = await getCurrentAdmin();
        if (active) {
          setAdminEmail(admin.email);
          setPanelMode("admin");
          setAuthState("authenticated");
        }
      } catch {
        if (active) setAuthState("anonymous");
      }
    }

    const handleUnauthorized = () => {
      setAdminEmail("");
      setAuthState("anonymous");
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    void checkSession();
    return () => {
      active = false;
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  async function refreshDashboard() {
    setIsRefreshing(true);
    setError("");
    try {
      const [leadData, projectData, goalData, keywordData, inboxData, statusData] = await Promise.all([
        getLeads(),
        getProjects(),
        getGoals(),
        getKeywords(),
        getProfileInbox(),
        getTelegramStatus()
      ]);
      setLeads(leadData);
      setProjects(projectData);
      setGoals(goalData);
      setKeywords(keywordData);
      setMessages(inboxData);
      setTelegramStatus(statusData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ma'lumotlarni yuklashda xato yuz berdi");
    } finally {
      setIsRefreshing(false);
    }
  }

  // Compute notification count
  useEffect(() => {
    if (!leads.length && !projects.length && !goals.length) return;
    const now = new Date();
    let count = 0;
    // New leads in last 24h
    for (const lead of leads) {
      const d = new Date(lead.detected_at);
      if (now.getTime() - d.getTime() < 24 * 60 * 60 * 1000) count++;
    }
    // Deadline risks in next 3 days
    for (const project of projects) {
      if (project.deadline && !["paid", "done"].includes(project.status)) {
        const deadline = new Date(project.deadline);
        const daysLeft = Math.round((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (daysLeft >= 0 && daysLeft <= 3) count++;
      }
    }
    // Goal achievements >= 75%
    for (const goal of goals) {
      const saved = Number(goal.saved_amount);
      const target = Number(goal.target_amount);
      if (target > 0 && (saved / target) >= 0.75) count++;
    }
    setNotifCount(count);
  }, [leads, projects, goals]);

  // Load profile connection status & user info
  useEffect(() => {
    if (authState === "authenticated") {
      getProfileConnection()
        .then((data) => setProfileConn(data))
        .catch(() => {});
      if (panelMode === "crm") {
        getCurrentUser()
          .then((data) => setUserInfo(data))
          .catch(() => {});
      }
    }
  }, [authState]);

  useEffect(() => {
    if (authState === "authenticated") void refreshDashboard();
  }, [authState]);

  const pageTitle = activeView === "dashboard" ? "Asosiy panel" : activeView === "leads" ? "Tushayotgan leadlar" : activeView === "board" ? "Ishlar doskasi" : activeView === "analysis" ? "Analitika" : activeView === "finance" ? "Moliyaviy ko'rsatkich" : activeView === "chat" ? "Profil chatlari" : activeView === "calendar" ? "Kalendar" : activeView === "payments" ? "To'lovlar tahlili" : activeView === "portfolio" ? "Portfolio" : activeView === "support" ? "Support" : activeView === "admin_dashboard" ? "Admin panel" : activeView === "admin_users" ? "Foydalanuvchilar" : activeView === "admin_audit" ? "Audit log" : activeView === "admin_botlog" ? "Bot monitoring" : activeView === "admin_telegram_connections" ? "Telegram ulanishlar" : "Sozlamalar";
  const pageHint =
    activeView === "dashboard"
      ? "Loyihalar va ish nazorati"
      : activeView === "leads"
        ? "Mijozlardan kelgan murojaatlar va leadlar"
        : activeView === "board"
          ? "Loyihalarni boshqarish va holatini kuzatish"
          : activeView === "analysis"
            ? "Leadlar, mijozlar va loyihalar bo'yicha chuqur tahlil"
            : activeView === "finance"
          ? "Daromad, maqsadlar va moliyaviy tahlil"
          : activeView === "chat"
            ? "Telegram bilan private suhbatlar"
            : activeView === "calendar"
              ? "Ishlarni rejalashtirish va loyiha muddatlari"
              : activeView === "payments"
                ? "Loyihalar bo'yicha to'lovlar tahlili"
                : activeView === "portfolio"
                  ? "Tasdiqlangan va to'liq topshirilgan loyihalar"
                  : activeView === "support"
                ? "Admin panelga murojaat qilish"
                  : activeView === "admin_dashboard"
                ? "Bot monitoring va tizim holati"                  : activeView === "admin_users"
                ? "Foydalanuvchilarni boshqarish"
                  : activeView === "admin_audit"
                ? "Admin harakatlari tarixi"
                  : activeView === "admin_botlog"
                ? "Bot suhbatlari, xotira tahlili va monitoring"
                  : activeView === "admin_telegram_connections"
                ? "Telegram profil ulanishlari monitoringi"
                  : "Keywordlar va avtomatik xabar sozlamalari";
  const telegramReady = Boolean(telegramStatus?.bot_token_configured && telegramStatus.webhook_secret_configured);

  if (authState === "checking") return <LoadingScreen />;
  if (authState === "anonymous") {
    return (
      <LoginScreen
        onSuccess={(email, mode) => {
          setAdminEmail(email);
          setPanelMode(mode);
          setAuthState("authenticated");
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* Tools icon - bottom right corner */}
      <a
        href="https://yourlance.uz/tools"
        target="_blank"
        rel="noreferrer"
        className="tools-corner-btn"
        title="Dizayner va dasturchilar uchun vostitalar"
      >
        <ExternalLink size={18} />
        <span>Tools</span>
      </a>

      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">{panelMode === "admin" ? "A" : "F"}</span>
          <div>
            <strong>{panelMode === "admin" ? "Admin panel" : "Freelancer CRM"}</strong>
            <span>{panelMode === "admin" ? "Tizim boshqaruvi" : "Telegram-first CRM"}</span>
          </div>
        </div>

        {/* ── CRM Section (shown in CRM mode) ── */}
        {panelMode === "crm" && (
        <>
          <div className="sidebar-section">
            <span className="sidebar-section-title">Boshqaruv</span>
          </div>
          <nav className="sidebar-nav">
            <button className={activeView === "dashboard" ? "active" : ""} onClick={() => setActiveView("dashboard")}>
              <LayoutDashboard size={18} />
              Asosiy
            </button>
            <button className={activeView === "leads" ? "active" : ""} onClick={() => setActiveView("leads")}>
              <Inbox size={18} />
              Leadlar
              {leads.length > 0 && <span className="sidebar-nav-badge">{leads.length}</span>}
            </button>
            <button className={activeView === "board" ? "active" : ""} onClick={() => setActiveView("board")}>
              <Columns size={18} />
              Ishlar
              {(() => {
                const activeCount = projects.filter((p) => !["paid", "done"].includes(p.status)).length;
                return activeCount > 0 ? <span className="sidebar-nav-badge">{activeCount}</span> : null;
              })()}
            </button>
            <button className={activeView === "analysis" ? "active" : ""} onClick={() => setActiveView("analysis")}>
              <TrendingUp size={18} />
              Analitika
            </button>
            <button className={activeView === "chat" ? "active" : ""} onClick={() => setActiveView("chat")}>
              <MessageSquareText size={18} />
              Chat
            </button>
            {/* Bot log moved to Admin panel */}
            <button className={activeView === "finance" ? "active" : ""} onClick={() => setActiveView("finance")}>
              <BadgeDollarSign size={18} />
              Moliya
            </button>
            <button className={activeView === "payments" ? "active" : ""} onClick={() => setActiveView("payments")}>
              <ListOrdered size={18} />
              To'lovlar
            </button>
            <button className={activeView === "calendar" ? "active" : ""} onClick={() => setActiveView("calendar")}>
              <CalendarDays size={18} />
              Kalendar
            </button>
            <button className={activeView === "portfolio" ? "active" : ""} onClick={() => setActiveView("portfolio")}>
              <Award size={18} />
              Portfolio
            </button>
            <div className="sidebar-sep" />
            <button className={activeView === "support" ? "active" : ""} onClick={() => setActiveView("support")}>
              <HelpCircle size={18} />
              Support
            </button>
          </nav>
        </>
        )}

        {/* ── Admin Section (shown in Admin mode) ── */}
        {panelMode === "admin" && (
        <>
          <div className="sidebar-section">
            <span className="sidebar-section-title">Admin</span>
          </div>
          <nav className="sidebar-nav">
            <button className={activeView === "admin_dashboard" ? "active" : ""} onClick={() => setActiveView("admin_dashboard")}>
              <Activity size={18} />
              Dashboard
            </button>
            <button className={activeView === "admin_users" ? "active" : ""} onClick={() => setActiveView("admin_users")}>
              <Users size={18} />
              Foydalanuvchilar
            </button>
            <button className={activeView === "admin_audit" ? "active" : ""} onClick={() => setActiveView("admin_audit")}>
              <ShieldCheck size={18} />
              Audit log
            </button>
            <button className={activeView === "admin_telegram_connections" ? "active" : ""} onClick={() => setActiveView("admin_telegram_connections")}>
              <Smartphone size={18} />
              Telegram ulanishlar
            </button>
            <button className={activeView === "admin_botlog" ? "active" : ""} onClick={() => setActiveView("admin_botlog")}>
              <Terminal size={18} />
              Bot monitoring
            </button>
            <button className={activeView === "admin_settings" ? "active" : ""} onClick={() => setActiveView("admin_settings")}>
              <Settings size={18} />
              Sozlamalar
            </button>
          </nav>
        </>
        )}

        {/* Sidebar separator + bottom actions */}
        <div className="sidebar-divider" />

        <div className="sidebar-profile">
          <button className="sidebar-profile-btn" onClick={() => setShowProfile(true)}>
            <div className="sidebar-profile-avatar">
              <UserRound size={18} />
            </div>
            <div className="sidebar-profile-info">
              <strong>{adminEmail}</strong>
              <span
                className={profileConn?.session_authorized ? "status-ok" : "status-warning"}
                style={{ fontSize: 11 }}
              >
                <span className={`tg-dot ${profileConn?.session_authorized ? "live" : "off"}`} />
                {profileConn?.session_authorized
                  ? `Profil ulangan${profileConn.phone ? ` (${profileConn.phone})` : ""}`
                  : "Profil ulanmagan"}
              </span>
            </div>
            <ChevronRight size={14} className="sidebar-profile-chevron" />
          </button>

          {/* Bottom shortcut buttons */}
          <div className="sidebar-shortcuts">
            <button
              className={`sidebar-shortcut ${notifCount > 0 ? "has-notif" : ""}`}
              onClick={handleOpenNotifs}
              title="Bildirishnomalar"
            >
              <Bell size={16} />
              {notifCount > 0 && <span className="sidebar-shortcut-badge">{notifCount}</span>}
            </button>
            <button
              className="sidebar-shortcut"
              onClick={() => { logout(); setAuthState("anonymous"); }}
              title="Chiqish"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>

      </aside>

        {showNotifPanel && (
          <NotificationPanel onClose={() => setShowNotifPanel(false)} />
        )}

        {showTgModal && (
          <TelegramConnectModal
            profileConn={profileConn}
            onClose={() => setShowTgModal(false)}
            onConnected={() => {
              getProfileConnection().then(setProfileConn).catch(() => {});
              refreshDashboard();
            }}
            onDisconnected={() => {
              setProfileConn({
                connected: false,
                api_id_configured: false,
                api_hash_configured: false,
                phone_configured: false,
                session_authorized: false
              });
            }}
          />
        )}

      <main className="content-shell">
        <header className="topbar">
          <div>
            <span className="eyebrow">{pageHint}</span>
            <h1>{pageTitle}</h1>
          </div>
          <nav className="topbar-actions">
            <button title={telegramReady ? "Telegram sozlangan" : "Telegram sozlamalarini tekshiring"}>
              <Bot size={18} />
              {telegramReady ? "Telegram" : "Sozlanmagan"}
            </button>
            <button className="icon-button notif-bell-btn" title="Bildirishnomalar" onClick={handleOpenNotifs}>
              <Bell size={18} />
              {notifCount > 0 && <span className="notif-badge">{notifCount > 99 ? "99+" : notifCount}</span>}
            </button>
            {panelMode === "admin" && (
              <button className="icon-button" title="Sozlamalar" onClick={() => setActiveView("admin_settings")}>
                <Settings size={18} />
              </button>
            )}
          </nav>
        </header>

        {/* Tools icon - bottom right corner */}
        {error && <div className="error-banner page-error">{error}</div>}

        {showProfile && (
          <ProfilePanel
            adminEmail={adminEmail}
            username={userInfo?.username}
            fullName={userInfo?.full_name}
            userEmail={userInfo?.email}
            profileConn={profileConn}
            telegramStatus={telegramStatus}
            onClose={() => setShowProfile(false)}
            onRefresh={() => void refreshDashboard()}
            onConnectTelegram={() => setShowTgModal(true)}
            isRefreshing={isRefreshing}
          />
        )}

        <div className="workspace workspace-single">
          <div className="main-stack">
            {activeView === "dashboard" && (
              <DashboardHome
                leads={leads}
                projects={projects}
                onNavTo={(view) => setActiveView(view as typeof activeView)}
              />
            )}
            {activeView === "analysis" && (
              <DashboardAnalysis leads={leads} projects={projects} />
            )}
            {activeView === "leads" && (
              <LeadInbox leads={leads} keywords={keywords} onLeadUpdated={() => void refreshDashboard()} />
            )}
            {activeView === "board" && (
              <ProjectBoard projects={projects} onRefetch={() => void refreshDashboard()} />
            )}
            {activeView === "finance" && <FinancePanel goals={goals} projects={projects} full onRefetch={() => void refreshDashboard()} />}
            {activeView === "payments" && <PaymentBreakdownView onRefetch={() => void refreshDashboard()} />}
            {activeView === "calendar" && <CalendarView onRefetch={() => void refreshDashboard()} />}
            {activeView === "portfolio" && <PortfolioView onRefetch={() => void refreshDashboard()} />}
            {activeView === "admin_telegram_connections" && <AdminTelegramConnections />}
            {activeView === "admin_botlog" && <AdminBotLog />}
            {activeView === "support" && <AdminSupport />}
            {activeView === "admin_dashboard" && <AdminDashboard />}
            {activeView === "admin_users" && <AdminUsers />}
            {activeView === "admin_audit" && <AuditLogView />}
            {activeView === "admin_settings" && <AdminPanel view="admin" />}
            {activeView === "chat" && <AdminPanel view="chat" />}
          </div>
        </div>
      </main>
    </div>
  );
}

function LoginScreen({ onSuccess }: { onSuccess: (username: string, mode: "crm" | "admin") => void }) {
  const DEFAULT_MODE = import.meta.env.VITE_DEFAULT_MODE as "crm" | "admin" | undefined;
  const initialMode = DEFAULT_MODE === "admin" ? "admin" : DEFAULT_MODE === "crm" ? "crm" : null;
  const [loginMode, setLoginMode] = useState<"crm" | "admin" | null>(initialMode);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");

  // Shared login form state
  const [loginUsername, setLoginUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Registration-specific state
  const [fullName, setFullName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken" | "too_short">("idle");
  const usernameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Admin login state
  const [adminUsername, setAdminUsername] = useState("");

  // Demo
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  // 3D tilt refs
  const choiceCardRefs = useState<Record<string, HTMLButtonElement | null>>({})[0];

  function handleTiltMove(cardId: string, e: React.MouseEvent<HTMLButtonElement>) {
    const card = choiceCardRefs[cardId];
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotY = ((x - centerX) / centerX) * 8; // max 8 degrees
    const rotX = ((centerY - y) / centerY) * 8;
    card.style.setProperty('--rotY', `${rotY}deg`);
    card.style.setProperty('--rotX', `${rotX}deg`);
  }

  function handleTiltLeave(cardId: string) {
    const card = choiceCardRefs[cardId];
    if (!card) return;
    card.style.setProperty('--rotY', '0deg');
    card.style.setProperty('--rotX', '0deg');
  }

  async function handleUserLogin() {
    setError("");
    setIsSubmitting(true);
    try {
      const result = await loginUser(loginUsername, password);
      onSuccess(result.user.full_name || result.user.email, "crm");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kirishda xato yuz berdi");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function checkUsernameAvailability(value: string) {
    if (value.length < 6) {
      setUsernameStatus("too_short");
      return;
    }
    setUsernameStatus("checking");
    try {
      const result = await checkUsername(value);
      setUsernameStatus(result.available ? "available" : "taken");
    } catch {
      setUsernameStatus("idle");
    }
  }

  function handleUsernameChange(value: string) {
    const cleaned = value.replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();
    setRegUsername(cleaned);
    if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current);
    if (cleaned.length === 0) {
      setUsernameStatus("idle");
      return;
    }
    if (cleaned.length < 6) {
      setUsernameStatus("too_short");
      return;
    }
    setUsernameStatus("checking");
    usernameTimerRef.current = setTimeout(() => {
      void checkUsernameAvailability(cleaned);
    }, 400);
  }

  async function handleRegister() {
    setError("");
    setIsSubmitting(true);
    try {
      const result = await registerUser({ email, full_name: fullName, password, username: regUsername || undefined });
      onSuccess(result.user.full_name || result.user.email, "crm");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ro'yxatdan o'tishda xato");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAdminLogin() {
    setError("");
    setIsSubmitting(true);
    try {
      await login(adminUsername, password);
      onSuccess(adminUsername.trim(), "admin");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kirishda xato yuz berdi");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDemo() {
    setError("");
    setIsDemoLoading(true);
    try {
      const data = await setupDemo();
      onSuccess(data.admin_email ?? "demo@local.dev", "admin");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Demo rejimni ishga tushirishda xato");
    } finally {
      setIsDemoLoading(false);
    }
  }

  // Particle config for background
  const particles = Array.from({ length: 16 }, (_, i) => ({
    id: i,
    style: {
      '--x': `${10 + Math.random() * 80}%`,
      '--y': `${10 + Math.random() * 80}%`,
      '--size': `${3 + Math.random() * 5}px`,
      '--alpha': `${0.02 + Math.random() * 0.04}`,
      '--duration': `${10 + Math.random() * 14}s`,
      '--delay': `${Math.random() * 6}s`,
      '--dx': `${20 + Math.random() * 40}px`,
      '--dy': `${-30 + Math.random() * 60}px`,
    } as React.CSSProperties,
  }));

  // ── Landing Page: CRMi yoki Admin Panelni tanlash ──
  if (loginMode === null) {
    return (
      <main className="login-shell">
        {/* Particle background */}
        <div className="login-particles">
          {particles.map((p) => (
            <div key={p.id} className="login-particle" style={p.style} />
          ))}
        </div>

        <section className="login-card">
          <div className="login-brand-intro" style={{ textAlign: "center" }}>
            <span className="login-logo">
              <LockKeyhole size={28} />
            </span>
            <h1>Xush kelibsiz!</h1>
            <div className="login-tagline">Telegram-first Freelancer CRM</div>
            <p style={{ marginTop: 8 }}>Qaysi panelga kirishni tanlang</p>
          </div>

          <div className="login-feature-tags">
            <span className="login-feature-tag">Lead avtomat</span>
            <span className="login-feature-tag">Kanban board</span>
            <span className="login-feature-tag">Moliya tahlili</span>
            <span className="login-feature-tag">Portfolio</span>
          </div>

          <div className="login-choice-grid">
            <button
              ref={(el) => { choiceCardRefs['crm'] = el; }}
              className="login-choice-card login-choice-card-3d"
              onClick={() => setLoginMode("crm")}
              onMouseMove={(e) => handleTiltMove('crm', e)}
              onMouseLeave={() => handleTiltLeave('crm')}
            >
              <div className="login-choice-icon" style={{ background: "#e8f0fe" }}>
                <LayoutDashboard size={28} />
              </div>
              <div className="login-choice-body">
                <strong>CRM</strong>
                <span>Mijozlar, leadlar va loyihalarni boshqarish</span>
              </div>
              <span className="login-choice-arrow">→</span>
            </button>
            <button
              ref={(el) => { choiceCardRefs['admin'] = el; }}
              className="login-choice-card login-choice-card-3d"
              onClick={() => setLoginMode("admin")}
              onMouseMove={(e) => handleTiltMove('admin', e)}
              onMouseLeave={() => handleTiltLeave('admin')}
            >
              <div className="login-choice-icon" style={{ background: "#1d1d1f", color: "#ffffff" }}>
                <ShieldCheck size={28} />
              </div>
              <div className="login-choice-body">
                <strong>Admin panel</strong>
                <span>Tizim boshqaruvi va monitoring</span>
              </div>
              <span className="login-choice-arrow">→</span>
            </button>
          </div>
          <p className="login-hint">
            CRM — bu sizning asosiy ish panelingiz. Keyinroq chiqib, boshqa panelga o'tishingiz mumkin.
          </p>
        </section>
      </main>
    );
  }

  // ── Admin panel login ──
  if (loginMode === "admin") {
    return (
      <main className="login-shell">
        <div className="login-particles">
          {particles.map((p) => (
            <div key={p.id} className="login-particle" style={p.style} />
          ))}
        </div>
        <section className="login-card">
          <span className="login-logo" style={{ background: "linear-gradient(135deg, #1d1d1f, #3d3d3f)" }}>
            <ShieldCheck size={28} />
          </span>
          <div>
            <span className="eyebrow">Admin panel</span>
            <h1>Admin panelga kirish</h1>
            <p>Admin username va parolni kirib tizimni boshqaring</p>
          </div>

          {loginMode !== null && DEFAULT_MODE !== loginMode && (
            <button className="login-back-link" onClick={() => { setLoginMode(null); setError(""); setPassword(""); setAdminUsername(""); }}>
              <ArrowLeft size={14} />
              Ortga
            </button>
          )}

          {error && <div className="error-banner">{error}</div>}
          <form className="login-form-stagger" onSubmit={(e) => { e.preventDefault(); void handleAdminLogin(); }}>
            <label>
              Username / Email
              <input
                type="text"
                autoComplete="username"
                required
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="admin"
                id="admin-username"
                name="admin_username"
              />
            </label>
            <label>
              Parol
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                id="admin-password"
                name="admin_password"
              />
            </label>
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="spin" size={18} /> : <ShieldCheck size={18} />}
              {isSubmitting ? "Tekshirilmoqda" : "Kirish"}
            </button>
          </form>
          <div className="login-divider">
            <span>yoki</span>
          </div>
          <button className="demo-button" onClick={() => void handleDemo()} disabled={isDemoLoading}>
            {isDemoLoading ? <LoaderCircle className="spin" size={18} /> : <Flame size={18} />}
            {isDemoLoading ? "Tayyorlanmoqda..." : "Demo rejim"}
          </button>
          <p className="login-hint">
            Demo rejim ma'lumotlar bazasini namuna ma'lumotlar bilan to'ldiradi va avtomatik kiradi.
          </p>
        </section>
      </main>
    );
  }

  // ── CRM login / register ──
  return (
    <main className="login-shell">
      <div className="login-particles">
        {particles.map((p) => (
          <div key={p.id} className="login-particle" style={p.style} />
        ))}
      </div>
      <section className="login-card">
        <span className="login-logo">
          <LayoutDashboard size={28} />
        </span>
        <div>
          <span className="eyebrow">Freelancer CRM</span>
          <h1>{authTab === "register" ? "Yangi hisob yaratish" : "CRM ga kirish"}</h1>
          <p>
            {authTab === "register"
              ? "14 kun bepul sinov muddati bilan CRM dan foydalanishni boshlang"
              : "Mijozlar, loyihalar va barcha CRM imkoniyatlaridan foydalanish uchun kiring"}
          </p>
        </div>          {loginMode !== null && DEFAULT_MODE !== loginMode && (
            <button className="login-back-link" onClick={() => { setLoginMode(null); setError(""); setPassword(""); setEmail(""); }}>
              <ArrowLeft size={14} />
              Ortga
            </button>
          )}

        <div className="login-mode-switch">
          <button
            className={`login-mode-btn ${authTab === "login" ? "active" : ""}`}
            onClick={() => { setAuthTab("login"); setError(""); }}
          >
            <LogIn size={15} />
            Kirish
          </button>
          <button
            className={`login-mode-btn ${authTab === "register" ? "active" : ""}`}
            onClick={() => { setAuthTab("register"); setError(""); }}
          >
            <UserRound size={15} />
            Ro'yxatdan o'tish
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {authTab === "register" && (
          <form className="login-form-stagger" onSubmit={(e) => { e.preventDefault(); void handleRegister(); }}>
            <label>
              To'liq ism
              <input
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alisher Xasanov"
                id="reg-name"
                name="reg_name"
              />
            </label>
            <label>
              <div className="reg-username-label">
                <span>Username</span>
                {regUsername && (
                  <span className={`username-status ${usernameStatus}`}>
                    {usernameStatus === "checking" && "Tekshirilmoqda..."}
                    {usernameStatus === "available" && "✅ Mavjud"}
                    {usernameStatus === "taken" && "❌ Band"}
                    {usernameStatus === "too_short" && "Kamida 6 harf"}
                  </span>
                )}
              </div>
              <div className="reg-username-input-wrap">
                <span className="reg-username-prefix">@</span>
                <input
                  type="text"
                  autoComplete="username"
                  value={regUsername}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  placeholder="alisher_1985"
                  id="reg-username"
                  name="reg_username"
                  className={`reg-username-input ${usernameStatus === "taken" || usernameStatus === "too_short" ? "invalid" : usernameStatus === "available" ? "valid" : ""}`}
                />
              </div>
            </label>
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alisher@example.com"
                id="reg-email"
                name="reg_email"
              />
            </label>
            <label>
              Parol
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kamida 4 belgi"
                id="reg-password"
                name="reg_password"
              />
            </label>
            <button type="submit" disabled={isSubmitting || !fullName.trim() || !email.trim() || !password.trim() || (regUsername.length > 0 && usernameStatus !== "available")}>
              {isSubmitting ? <LoaderCircle className="spin" size={18} /> : <UserRound size={18} />}
              {isSubmitting ? "Ro'yxatdan o'tkazilmoqda..." : "Bepul boshlash"}
            </button>
            <p className="login-hint" style={{ marginTop: 4 }}>
              Ro'yxatdan o'tish orqali siz 14 kunlik bepul sinov muddatiga ega bo'lasiz.
            </p>
            <div className="login-divider" style={{ marginTop: 14 }}>
              <span>yoki</span>
            </div>
            <button className="login-back-link" onClick={() => { setAuthTab("login"); setError(""); }}>
              <LogIn size={14} />
              Akkauntingiz bormi? Kirish
            </button>
          </form>
        )}

        {authTab === "login" && (
          <form className="login-form-stagger" onSubmit={(e) => { e.preventDefault(); void handleUserLogin(); }}>
            <label>
              Username
              <input
                type="text"
                autoComplete="username"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="@username"
                id="login-username"
                name="login_username"
              />
            </label>
            <label>
              Parol
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                id="login-password"
                name="login_password"
              />
            </label>
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="spin" size={18} /> : <LogIn size={18} />}
              {isSubmitting ? "Tekshirilmoqda" : "Kirish"}
            </button>
            <div className="login-divider" style={{ marginTop: 14 }}>
              <span>yoki</span>
            </div>
            <button className="login-back-link" onClick={() => { setAuthTab("register"); setError(""); }}>
              <UserRound size={14} />
              Hisobingiz yo'qmi? Ro'yxatdan o'tish
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

function LoadingScreen() {
  return (
    <main className="login-shell">
      <div className="loading-screen">
        <div className="loading-screen-logo">
          <LayoutDashboard size={32} />
        </div>
        <span>Tekshirilmoqda...</span>
      </div>
    </main>
  );
}


