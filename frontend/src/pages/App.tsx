import { Bell, Bot, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { FinancePanel } from "../components/FinancePanel";
import { LeadInbox } from "../components/LeadInbox";
import { MetricGrid } from "../components/MetricGrid";
import { ProjectBoard } from "../components/ProjectBoard";
import { getGoals, getLeads, getMetrics, getProjects } from "../lib/api";
import type { Goal, Lead, MetricCard, Project } from "../lib/types";

export function App() {
  const [metrics, setMetrics] = useState<MetricCard[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);

  useEffect(() => {
    void Promise.all([getMetrics(), getLeads(), getProjects(), getGoals()]).then(
      ([metricData, leadData, projectData, goalData]) => {
        setMetrics(metricData);
        setLeads(leadData);
        setProjects(projectData);
        setGoals(goalData);
      }
    );
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Telegram-first CRM</span>
          <h1>Freelancer CRM</h1>
        </div>
        <nav>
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
        </nav>
      </header>

      <main>
        <MetricGrid metrics={metrics} />
        <div className="workspace">
          <div className="main-stack">
            <LeadInbox leads={leads} />
            <ProjectBoard projects={projects} />
          </div>
          <FinancePanel goals={goals} projects={projects} />
        </div>
      </main>
    </div>
  );
}

