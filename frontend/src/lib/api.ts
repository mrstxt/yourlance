import type { Goal, Lead, MetricCard, Project } from "./types";

const fallbackMetrics: MetricCard[] = [
  { label: "Yangi leadlar", value: "2", change: "+12% hafta" },
  { label: "Aktiv ishlar", value: "2", change: "2 deadline yaqin" },
  { label: "Sof kirim", value: "$132", change: "bugungi hisob" },
  { label: "Lead qiymati", value: "$530", change: "taxminiy pipeline" }
];

const fallbackLeads: Lead[] = [
  {
    id: "lead-1",
    source_chat_title: "Uzbek Freelance Jobs",
    sender_name: "Azizbek",
    sender_username: "aziz_brand",
    message_text: "Logo va Instagram post dizayn kerak. Bugun gaplashsak bo'ladimi?",
    matched_keyword: "logo",
    status: "new",
    estimated_budget: "80",
    detected_at: new Date().toISOString()
  },
  {
    id: "lead-2",
    source_chat_title: "Dasturchilar Guruhi",
    sender_name: "Madina",
    sender_username: "madina_shop",
    message_text: "Online do'kon uchun sayt kerak, to'lov Click/Payme bo'lsin.",
    matched_keyword: "sayt kerak",
    status: "qualified",
    estimated_budget: "450",
    detected_at: new Date().toISOString()
  }
];

const fallbackProjects: Project[] = [
  {
    id: "project-1",
    client_name: "Madina Shop",
    title: "E-commerce landing + checkout",
    status: "in_progress",
    deadline: new Date().toISOString(),
    agreed_price: "450",
    paid_amount: "150",
    tracked_minutes: 360
  },
  {
    id: "project-2",
    client_name: "Aziz Brand",
    title: "Logo package",
    status: "review",
    deadline: new Date().toISOString(),
    agreed_price: "80",
    paid_amount: "40",
    tracked_minutes: 95
  }
];

const fallbackGoals: Goal[] = [
  { id: "goal-1", title: "Yangi noutbuk", target_amount: "1500", saved_amount: "420", currency: "USD" }
];

async function getJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(url);
    if (!response.ok) return fallback;
    return response.json();
  } catch {
    return fallback;
  }
}

export function getMetrics() {
  return getJson<MetricCard[]>("/api/analytics/summary", fallbackMetrics);
}

export function getLeads() {
  return getJson<Lead[]>("/api/leads", fallbackLeads);
}

export function getProjects() {
  return getJson<Project[]>("/api/projects", fallbackProjects);
}

export function getGoals() {
  return getJson<Goal[]>("/api/finance/goals", fallbackGoals);
}

