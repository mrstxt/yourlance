import { Bell, Bot, Flame, LayoutDashboard, MessageSquareText, RefreshCw, Settings, ShieldCheck, Target } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AdminPanel } from "../components/AdminPanel";
import { DashboardAnalysis } from "../components/DashboardAnalysis";
import { FinancePanel } from "../components/FinancePanel";
import { LeadInbox } from "../components/LeadInbox";
import { getGoals, getLeads, getProfileInbox, getProjects } from "../lib/api";
import type { Goal, Lead, Project, TelegramInboxMessage } from "../lib/types";

export function App() {
  const [activeView, setActiveView] = useState<"dashboard" | "chat" | "admin">("dashboard");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [messages, setMessages] = useState<TelegramInboxMessage[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function refreshDashboard() {
    setIsRefreshing(true);
    try {
      const [leadData, projectData, goalData, inboxData] = await Promise.all([
        getLeads(),
        getProjects(),
        getGoals(),
        getProfileInbox()
      ]);
      setLeads(leadData);
      setProjects(projectData);
      setGoals(goalData);
      setMessages(inboxData);
    } finally {
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    void refreshDashboard();
  }, []);

  const pageTitle = activeView === "dashboard" ? "Asosiy panel" : activeView === "chat" ? "Profil chatlari" : "Admin panel";
  const pageHint =
    activeView === "dashboard"
      ? "Buyurtmalar, mijozlar va leadlar nazorati"
      : activeView === "chat"
        ? "Faqat Telegram profillar bilan private suhbatlar"
        : "Keywordlar va avtomatik birinchi xabar sozlamalari";
  const newLeadCount = leads.filter((lead) => ["new", "qualified"].includes(lead.status)).length;
  const pendingProjectCount = projects.filter((project) => !["paid", "done"].includes(project.status)).length;
  const privateChatCount = useMemo(() => new Set(messages.filter(isPrivateProfileMessage).map(getChatKey)).size, [messages]);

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
          <span>
            <Bot size={16} />
            Telegram ulangan
          </span>
          <span>
            <ShieldCheck size={16} />
            Xavfsiz rejim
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
            <button title="Telegram ulanishi">
              <Bot size={18} />
              Telegram
            </button>
            <button title="Xavfsizlik holati">
              <ShieldCheck size={18} />
              Xavfsiz
            </button>
            <button className="icon-button" title="Bildirishnomalar">
              <Bell size={18} />
            </button>
            <button className="icon-button" title="Yangilash" onClick={() => void refreshDashboard()} disabled={isRefreshing}>
              <RefreshCw size={18} className={isRefreshing ? "spin" : ""} />
            </button>
          </nav>
        </header>

        <div className={`workspace ${activeView !== "dashboard" ? "workspace-single" : ""}`}>
          <div className="main-stack">
            {activeView === "dashboard" && (
              <>
                <DashboardAnalysis leads={leads} projects={projects} />
                <LeadInbox leads={leads} />
              </>
            )}
            {activeView === "chat" && <AdminPanel view="chat" />}
            {activeView === "admin" && <AdminPanel view="admin" />}
          </div>
          {activeView === "dashboard" && <FinancePanel goals={goals} projects={projects} />}
        </div>
      </main>
    </div>
  );
}

function getChatKey(message: TelegramInboxMessage) {
  if (message.sender_name === "Me" && message.sender_username) return `@${message.sender_username}`;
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
