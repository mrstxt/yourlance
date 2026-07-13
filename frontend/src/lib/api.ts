import type { Goal, Keyword, Lead, MetricCard, OutreachSettings, Project, TelegramInboxMessage } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";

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
    const response = await fetch(`${API_BASE_URL}${url}`);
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

export function getKeywords() {
  return getJson<Keyword[]>("/api/telegram/keywords", []);
}

export function getOutreachSettings() {
  const templates = {
    first_contact:
      "Assalomu alaykum, {full_name}. {group} guruhidagi xabaringizni ko'rdim. {service} bo'yicha yordam bera olaman. Qisqacha talablaringizni yozib yuborasizmi?",
    follow_up: "Assalomu alaykum, {full_name}. Kecha yozgan xabaringiz bo'yicha yana gaplashsak bo'ladimi?",
    price_request: "{service} bo'yicha aniq narx aytishim uchun hajmi, muddat va namunani yuborsangiz.",
    deadline_check: "Ishni qaysi sanagacha topshirish kerak? Deadline aniq bo'lsa, reja qilib beraman."
  };
  return getJson<OutreachSettings>("/api/telegram/outreach-settings", {
    enabled: false,
    template: templates.first_contact,
    templates
  });
}

export async function saveOutreachSettings(settings: OutreachSettings) {
  return fetch(`${API_BASE_URL}/api/telegram/outreach-settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings)
  });
}

export async function addKeyword(phrase: string) {
  return fetch(`${API_BASE_URL}/api/telegram/keywords`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phrase, is_active: true })
  });
}

export async function deleteKeyword(id: string) {
  return fetch(`${API_BASE_URL}/api/telegram/keywords/${id}`, { method: "DELETE" });
}

export function getProfileInbox() {
  return getJson<TelegramInboxMessage[]>("/api/telegram/profile/inbox?limit=200", []);
}

export async function deleteInboxMessage(id: string) {
  return fetch(`${API_BASE_URL}/api/telegram/profile/inbox/${id}`, { method: "DELETE" });
}

export async function getReplySuggestion(id: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/telegram/profile/inbox/${id}/suggest-reply`);
  if (!response.ok) return "";
  const data = (await response.json()) as { reply: string };
  return data.reply;
}

export async function sendProfileReply(peer: string, text: string) {
  return fetch(`${API_BASE_URL}/api/telegram/profile/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ peer, text })
  });
}
