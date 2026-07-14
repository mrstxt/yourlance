import type {
  AdminUser,
  AllocationResult,
  ApplyAllocationsResponse,
  Goal,
  GoalAllocation,
  Keyword,
  AdFilterWord,
  PortfolioItem,
  Lead,
  ProfileConnection,
  MetricCard,
  MonthlySummary,
  OutreachSettings,
  PaymentBreakdown,
  Project,
  ScheduleItem,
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

// ── User (CRM) Authentication ──

export type UserRegisterParams = {
  email: string;
  full_name: string;
  password: string;
};

export type UserAuthResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: {
    id: string;
    email: string;
    full_name: string;
    trial_start_date: string;
    trial_days: number;
  };
};

export type UserInfo = {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  trial_start_date: string;
  trial_days: number;
  trial_remaining_days: number;
  trial_expired: boolean;
};

export type AdminUserListItem = {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  trial_start_date: string | null;
  trial_days: number;
  trial_remaining_days: number;
  trial_expired: boolean;
  created_at: string | null;
  last_active: string | null;
};

export type AdminUsersResponse = {
  total: number;
  page: number;
  limit: number;
  total_active: number;
  total_inactive: number;
  total_trial_expired: number;
  users: AdminUserListItem[];
};

export type AuditLogEntry = {
  id: string;
  actor: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: string | null;
  ip_address: string | null;
  timestamp: string;
};

export type AdminPlatformStats = {
  total_crm_users: number;
  active_crm_users: number;
  trial_expired_users: number;
  total_telegram_users: number;
  total_conversations: number;
  total_messages: number;
  bot_connected: number;
  active_today: number;
  weekly_growth: { date: string; new_users: number; active_users: number; new_messages: number }[];
};

export async function registerUser(data: UserRegisterParams) {
  const response = await apiFetch("/api/auth/user/register", {
    method: "POST",
    body: JSON.stringify(data),
  }, false);
  if (!response.ok) {
    const err = await readError(response);
    throw new ApiError(err, response.status);
  }
  const result = await response.json() as UserAuthResponse;
  storeAccessToken(result.access_token);
  return result;
}

export async function loginUser(email: string, password: string) {
  const response = await apiFetch("/api/auth/user/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }, false);
  if (!response.ok) {
    const err = await readError(response);
    throw new ApiError(err, response.status);
  }
  const result = await response.json() as UserAuthResponse;
  storeAccessToken(result.access_token);
  return result;
}

export function getCurrentUser() {
  return requestJson<UserInfo>("/api/auth/user/me");
}

// ── Admin Panel API ──

export function getAdminUsers(params?: { page?: number; limit?: number; search?: string; status?: string }) {
  const qp = new URLSearchParams();
  if (params?.page) qp.set("page", String(params.page));
  if (params?.limit) qp.set("limit", String(params.limit));
  if (params?.search) qp.set("search", params.search);
  if (params?.status) qp.set("status", params.status);
  const qs = qp.toString();
  return requestJson<AdminUsersResponse>(`/api/admin/users${qs ? `?${qs}` : ""}`);
}

export function updateUserStatus(userId: string, isActive: boolean) {
  return requestJson<{ id: string; is_active: boolean }>(
    `/api/admin/users/${encodeURIComponent(userId)}/status`,
    { method: "PATCH", body: JSON.stringify({ is_active: isActive }) }
  );
}

export function getAuditLog(params?: { page?: number; limit?: number; action?: string; actor?: string; resource_type?: string }) {
  const qp = new URLSearchParams();
  if (params?.page) qp.set("page", String(params.page));
  if (params?.limit) qp.set("limit", String(params.limit));
  if (params?.action) qp.set("action", params.action);
  if (params?.actor) qp.set("actor", params.actor);
  if (params?.resource_type) qp.set("resource_type", params.resource_type);
  const qs = qp.toString();
  return requestJson<{ total: number; page: number; limit: number; entries: AuditLogEntry[] }>(
    `/api/admin/audit-log${qs ? `?${qs}` : ""}`
  );
}

export function getAdminPlatformStats() {
  return requestJson<AdminPlatformStats>("/api/admin/platform-stats");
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

export function getPortfolio() {
  return requestJson<PortfolioItem[]>("/api/projects/portfolio");
}

export function updateProject(projectId: string, data: { keyword_group?: string | null; status?: string | null }) {
  return requestJson<Project>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function getGoals() {
  return requestJson<Goal[]>("/api/finance/goals");
}

export function createGoal(data: {
  title: string;
  description?: string | null;
  target_amount: number;
  deadline?: string | null;
}) {
  return requestJson<Goal>("/api/finance/goals", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function updateGoal(goalId: string, data: {
  title?: string;
  description?: string | null;
  target_amount?: number;
  saved_amount?: number;
  deadline?: string | null;
}) {
  return requestJson<Goal>(`/api/finance/goals/${encodeURIComponent(goalId)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function deleteGoal(goalId: string) {
  return requestJson<{ deleted: boolean }>(`/api/finance/goals/${encodeURIComponent(goalId)}`, {
    method: "DELETE"
  });
}

export function createGoalAllocation(goalId: string, data: {
  keyword_group?: string | null;
  percentage: number;
}) {
  return requestJson<GoalAllocation>(`/api/finance/goals/${encodeURIComponent(goalId)}/allocations`, {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function deleteGoalAllocation(goalId: string, allocationId: string) {
  return requestJson<{ deleted: boolean }>(
    `/api/finance/goals/${encodeURIComponent(goalId)}/allocations/${encodeURIComponent(allocationId)}`,
    { method: "DELETE" }
  );
}

export function getMonthlySummary() {
  return requestJson<MonthlySummary[]>("/api/finance/monthly-summary");
}

export function getPaymentBreakdown() {
  return requestJson<PaymentBreakdown>("/api/finance/payment-breakdown");
}

export function getCalendarItems(year?: number, month?: number) {
  const params = new URLSearchParams();
  if (year) params.set("year", String(year));
  if (month) params.set("month", String(month));
  const qs = params.toString();
  return requestJson<ScheduleItem[]>(`/api/calendar${qs ? `?${qs}` : ""}`);
}

export function createCalendarItem(data: {
  title: string;
  description?: string | null;
  date: string;
  time?: string | null;
  is_all_day?: boolean;
}) {
  return requestJson<ScheduleItem>("/api/calendar", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function updateCalendarItem(itemId: string, data: {
  title?: string;
  description?: string | null;
  date?: string;
  time?: string | null;
  is_all_day?: boolean;
  status?: string;
}) {
  return requestJson<ScheduleItem>(`/api/calendar/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function deleteCalendarItem(itemId: string) {
  return requestJson<{ deleted: boolean }>(`/api/calendar/${encodeURIComponent(itemId)}`, {
    method: "DELETE"
  });
}

export function applyAllocations() {
  return requestJson<ApplyAllocationsResponse>("/api/finance/apply-allocations", {
    method: "POST"
  });
}

export async function downloadFinanceReport() {
  const response = await apiFetch("/api/finance/report/csv");
  if (!response.ok) throw new ApiError("Hisobot yuklab bo'lmadi", response.status);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `moliyaviy_hisobot_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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

export function getAdFilters() {
  return requestJson<AdFilterWord[]>("/api/telegram/ad-filters");
}

export function addAdFilter(phrase: string) {
  return requestJson<AdFilterWord>("/api/telegram/ad-filters", {
    method: "POST",
    body: JSON.stringify({ phrase, is_active: true })
  });
}

export function deleteAdFilter(id: string) {
  return requestJson<{ deleted: boolean }>(`/api/telegram/ad-filters/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function sendProfileReply(peer: string, text: string, chatId: string) {
  return requestJson<{ message_id: string; status: string; mode: string }>("/api/telegram/profile/send", {
    method: "POST",
    body: JSON.stringify({ peer, text, chat_id: chatId })
  });
}

export function getProfileConnection() {
  return requestJson<ProfileConnection>("/api/telegram/profile-connection");
}

export function connectProfile(data: { api_id: string; api_hash: string; phone: string }) {
  return requestJson<{ status: string; message: string }>("/api/telegram/profile-connection/connect", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function verifyProfileCode(code: string) {
  return requestJson<{ status: string; message: string; user?: { id: string; first_name: string; username?: string } }>("/api/telegram/profile-connection/verify-code", {
    method: "POST",
    body: JSON.stringify({ code })
  });
}

export function disconnectProfile() {
  return requestJson<{ status: string; message: string }>("/api/telegram/profile-connection/disconnect", {
    method: "POST"
  });
}

export function demoConnectProfile() {
  return requestJson<{ status: string; message: string; user?: { id: string; first_name: string; username?: string } }>("/api/demo/quick-connect", {
    method: "POST"
  });
}
