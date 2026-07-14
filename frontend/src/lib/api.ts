import type {
  AdminUser,
  Goal,
  Keyword,
  Lead,
  MetricCard,
  OutreachSettings,
  Project,
  TelegramInboxMessage,
  TelegramStatus
} from "./types";

type TokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  admin_email?: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "freelancer_crm_access_token";
export const AUTH_UNAUTHORIZED_EVENT = "freelancer-crm:unauthorized";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getAccessToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function clearAccessToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

function storeAccessToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

async function apiFetch(path: string, init: RequestInit = {}, authenticate = true): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (authenticate && token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Server bilan aloqa o'rnatilmadi", 0);
  }

  if (response.status === 401 && authenticate) {
    clearAccessToken();
    window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
  }
  return response;
}

async function readError(response: Response) {
  try {
    const data = (await response.json()) as { detail?: string };
    return data.detail || `So'rov bajarilmadi (${response.status})`;
  } catch {
    return `So'rov bajarilmadi (${response.status})`;
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}, authenticate = true): Promise<T> {
  const response = await apiFetch(path, init, authenticate);
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return response.json() as Promise<T>;
}

export async function login(username: string, password: string) {
  const data = await requestJson<TokenResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ username, password })
    },
    false
  );
  storeAccessToken(data.access_token);
  return data;
}

export async function setupDemo() {
  const data = await requestJson<TokenResponse>(
    "/api/demo/setup",
    { method: "POST" },
    false
  );
  storeAccessToken(data.access_token);
  return data;
}

export function getCurrentAdmin() {
  return requestJson<AdminUser>("/api/auth/me");
}

export function logout() {
  clearAccessToken();
}

export function getMetrics() {
  return requestJson<MetricCard[]>("/api/analytics/summary");
}

export type LeadFilterParams = {
  status?: string;
  keyword?: string;
  search?: string;
  sort_by?: string;
  sort_order?: string;
  limit?: number;
  keyword_group?: string;
};

export function getLeads(filters?: LeadFilterParams) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.keyword) params.set("keyword", filters.keyword);
  if (filters?.search) params.set("search", filters.search);
  if (filters?.sort_by) params.set("sort_by", filters.sort_by);
  if (filters?.sort_order) params.set("sort_order", filters.sort_order);
  if (filters?.limit) params.set("limit", String(filters.limit));
  if (filters?.keyword_group) params.set("keyword_group", filters.keyword_group);
  const qs = params.toString();
  return requestJson<Lead[]>(`/api/leads${qs ? `?${qs}` : ""}`);
}

export function getProjects() {
  return requestJson<Project[]>("/api/projects");
}

export function getGoals() {
  return requestJson<Goal[]>("/api/finance/goals");
}

export function getKeywords() {
  return requestJson<Keyword[]>("/api/telegram/keywords");
}

export function getTelegramStatus() {
  return requestJson<TelegramStatus>("/api/telegram/status");
}

export function getOutreachSettings() {
  return requestJson<OutreachSettings>("/api/telegram/outreach-settings");
}

export function saveOutreachSettings(settings: OutreachSettings) {
  return requestJson<OutreachSettings>("/api/telegram/outreach-settings", {
    method: "POST",
    body: JSON.stringify(settings)
  });
}

export function addKeyword(phrase: string, group?: string | null) {
  return requestJson<Keyword>("/api/telegram/keywords", {
    method: "POST",
    body: JSON.stringify({ phrase, group: group || null, is_active: true })
  });
}

export function updateKeywordGroup(id: string, group: string | null) {
  return requestJson<Keyword>(`/api/telegram/keywords/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ group })
  });
}

export function deleteKeyword(id: string) {
  return requestJson<{ deleted: boolean }>(`/api/telegram/keywords/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getProfileInbox() {
  return requestJson<TelegramInboxMessage[]>("/api/telegram/profile/inbox?limit=200");
}

export function deleteInboxMessage(id: string) {
  return requestJson<{ deleted: boolean }>(`/api/telegram/profile/inbox/${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
}

export function updateLeadStatus(leadId: string, newStatus: string) {
  return requestJson<Lead>(`/api/leads/${encodeURIComponent(leadId)}/status/${encodeURIComponent(newStatus)}`, {
    method: "POST"
  });
}

export function updateLead(leadId: string, data: { estimated_budget?: number | null; phone?: string | null; email?: string | null; notes?: string | null }) {
  return requestJson<Lead>(`/api/leads/${encodeURIComponent(leadId)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export async function getReplySuggestion(id: string): Promise<string> {
  const data = await requestJson<{ reply: string }>(
    `/api/telegram/profile/inbox/${encodeURIComponent(id)}/suggest-reply`
  );
  return data.reply;
}

export function sendProfileReply(peer: string, text: string, chatId: string) {
  return requestJson<{ message_id: string; status: string; mode: string }>("/api/telegram/profile/send", {
    method: "POST",
    body: JSON.stringify({ peer, text, chat_id: chatId })
  });
}
