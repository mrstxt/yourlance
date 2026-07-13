import type { Goal, Keyword, Lead, MetricCard, OutreachSettings, Project, TelegramInboxMessage } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";

const fallbackMetrics: MetricCard[] = [
  { label: "Yangi leadlar", value: "0", change: "real data" },
  { label: "Aktiv ishlar", value: "0", change: "ochiq buyurtmalar" },
  { label: "Sof kirim", value: "$0", change: "jami hisob" },
  { label: "Lead qiymati", value: "$0", change: "taxminiy pipeline" }
];

const fallbackLeads: Lead[] = [];

const fallbackProjects: Project[] = [];

const fallbackGoals: Goal[] = [];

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
