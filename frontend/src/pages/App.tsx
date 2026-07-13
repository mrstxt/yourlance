import {
  BadgeDollarSign,
  Bell,
  Bot,
  Flame,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Settings,
  ShieldCheck,
  Target
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { AdminPanel } from "../components/AdminPanel";
import { DashboardAnalysis } from "../components/DashboardAnalysis";
import { FinancePanel } from "../components/FinancePanel";
import { LeadInbox } from "../components/LeadInbox";
import {
  AUTH_UNAUTHORIZED_EVENT,
  getAccessToken,
  getCurrentAdmin,
  getGoals,
  getLeads,
  getProfileInbox,
  getProjects,
  getTelegramStatus,
  login,
  logout,
  setupDemo
} from "../lib/api";
import type { Goal, Lead, Project, TelegramInboxMessage, TelegramStatus } from "../lib/types";

type AuthState = "checking" | "anonymous" | "authenticated";

export function App() {
  const [authState, setAuthState] = useState<AuthState>("checking");
  const [adminEmail, setAdminEmail] = useState("");
  const [activeView, setActiveView] = useState<"dashboard" | "finance" | "chat" | "admin">("dashboard");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function checkSession() {
      if (!getAccessToken()) {
        if (active) setAuthState("anonymous");
        return;
      }
      try {
        const admin = await getCurrentAdmin();
        if (active) {
          setAdminEmail(admin.email);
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
      const [leadData, projectData, goalData, inboxData, statusData] = await Promise.all([
        getLeads(),
        getProjects(),
        getGoals(),
        getProfileInbox(),
        getTelegramStatus()
      ]);
      setLeads(leadData);
      setProjects(projectData);
      setGoals(goalData);
      setMessages(inboxData);
      setTelegramStatus(statusData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ma'lumotlarni yuklashda xato yuz berdi");
    } finally {
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    if (authState === "authenticated") void refreshDashboard();
  }, [authState]);

  const pageTitle = activeView === "dashboard" ? "Asosiy panel" : activeView === "finance" ? "Moliyaviy ko'rsatkich" : activeView === "chat" ? "Profil chatlari" : "Admin panel";
  const pageHint =
    activeView === "dashboard"
      ? "Buyurtmalar, mijozlar va leadlar nazorati"
      : activeView === "finance"
        ? "Daromad, maqsadlar va moliyaviy tahlil"
        : activeView === "chat"
          ? "Telegram bilan private suhbatlar"
          : "Keywordlar va avtomatik xabar sozlamalari";
  const newLeadCount = leads.filter((lead) => ["new", "qualified"].includes(lead.status)).length;
  const pendingProjectCount = projects.filter((project) => !["paid", "done"].includes(project.status)).length;
  const privateChatCount = useMemo(() => new Set(messages.filter(isPrivateProfileMessage).map(getChatKey)).size, [messages]);
  const telegramReady = Boolean(telegramStatus?.bot_token_configured && telegramStatus.webhook_secret_configured);

  if (authState === "checking") return <LoadingScreen />;
  if (authState === "anonymous") {
    return (
      <LoginScreen
        onSuccess={(email) => {
          setAdminEmail(email);
          setAuthState("authenticated");
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">F</span>
          <div>
            <strong>Freelancer CRM</strong>
            <span>Telegram-first panel</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <button className={activeView === "dashboard" ? "active" : ""} onClick={() => setActiveView("dashboard")}>
            <LayoutDashboard size={18} />
            Asosiy
          </button>
          <button className={activeView === "chat" ? "active" : ""} onClick={() => setActiveView("chat")}>
            <MessageSquareText size={18} />
            Chat
          </button>
          <button className={activeView === "finance" ? "active" : ""} onClick={() => setActiveView("finance")}>
            <BadgeDollarSign size={18} />
            Moliya
          </button>
          <button className={activeView === "admin" ? "active" : ""} onClick={() => setActiveView("admin")}>
            <Settings size={18} />
            Admin
          </button>
        </nav>

        <div className="sidebar-metrics">
          <button className="sidebar-metric hot" onClick={() => setActiveView("dashboard")}>
            <Flame size={16} />
            <span>
              <strong>{newLeadCount}</strong>
              Yangi lead
            </span>
          </button>
          <button className="sidebar-metric" onClick={() => setActiveView("chat")}>
            <MessageSquareText size={16} />
            <span>
              <strong>{privateChatCount}</strong>
              Aktiv chat
            </span>
          </button>
          <button className="sidebar-metric" onClick={() => setActiveView("dashboard")}>
            <Target size={16} />
            <span>
              <strong>{pendingProjectCount}</strong>
              Qilish kerak
            </span>
          </button>
        </div>

        <div className="sidebar-status">
          <span className={telegramReady ? "status-ok" : "status-warning"}>
            <Bot size={16} />
            {telegramReady ? "Telegram sozlangan" : "Telegram sozlanmagan"}
          </span>
          <span className="status-ok">
            <ShieldCheck size={16} />
            {adminEmail}
          </span>
        </div>
      </aside>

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
            <button className="icon-button" title="Bildirishnomalar">
              <Bell size={18} />
            </button>
            <button className="icon-button" title="Yangilash" onClick={() => void refreshDashboard()} disabled={isRefreshing}>
              <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
            </button>
            <button
              className="icon-button"
              title="Chiqish"
              onClick={() => {
                logout();
                setAuthState("anonymous");
              }}
            >
              <LogOut size={18} />
            </button>
          </nav>
        </header>

        {error && <div className="error-banner page-error">{error}</div>}

        <div className="workspace workspace-single">
          <div className="main-stack">
            {activeView === "dashboard" && (
              <>
                <DashboardAnalysis leads={leads} projects={projects} />
                <LeadInbox leads={leads} onLeadUpdated={() => void refreshDashboard()} />
              </>
            )}
            {activeView === "finance" && <FinancePanel goals={goals} projects={projects} full />}
            {activeView === "chat" && <AdminPanel view="chat" />}
            {activeView === "admin" && <AdminPanel view="admin" />}
          </div>
        </div>
      </main>
    </div>
  );
}

function LoginScreen({ onSuccess }: { onSuccess: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await login(username, password);
      onSuccess(username.trim());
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
      onSuccess(data.admin_email ?? "demo@local.dev");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Demo rejimni ishga tushirishda xato");
    } finally {
      setIsDemoLoading(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <span className="login-logo">
          <LockKeyhole size={28} />
        </span>
        <div>
          <span className="eyebrow">Freelancer CRM</span>
          <h1>Admin panelga kirish</h1>
          <p>Admin username va parolni kiriting yoki demo rejimda sinab ko'ring.</p>
        </div>
        {error && <div className="error-banner">{error}</div>}
        <form onSubmit={handleSubmit}>
          <label>
            Username
            <input
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="admin"
              id="login-username"
              name="username"
            />
          </label>
          <label>
            Parol
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••••••"
              id="login-password"
              name="password"
            />
          </label>
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? <LoaderCircle className="spin" size={18} /> : <LogIn size={18} />}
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

function LoadingScreen() {
  return (
    <main className="login-shell">
      <div className="loading-state">
        <LoaderCircle className="spin" size={28} />
        <span>Tekshirilmoqda...</span>
      </div>
    </main>
  );
}

function getChatKey(message: TelegramInboxMessage) {
  if (message.sender_name === "Me" && message.sender_username && !/^\d+$/.test(message.chat_id)) {
    return `@${message.sender_username}`;
  }
  return message.chat_id;
}

function isPrivateProfileMessage(message: TelegramInboxMessage) {
  if (message.sender_name === "Me") return Boolean(message.sender_username) || /^\d+$/.test(message.chat_id);
  if (message.chat_id.startsWith("-")) return false;
  if (/^\d+$/.test(message.chat_id)) return true;
  if (message.chat_id.startsWith("@")) {
    const chatUsername = message.chat_id.slice(1).toLowerCase();
    return [message.chat_title, message.sender_username ?? ""].some((value) => value.toLowerCase() === chatUsername);
  }
  return false;
}
