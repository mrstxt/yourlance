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
const ADMIN_API_BASE_URL = import.meta.env.VITE_ADMIN_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8002";
const TOKEN_KEY = "freelancer_crm_access_token";
const PANEL_MODE_KEY = "freelancer_crm_panel_mode";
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

export function getPanelMode(): "crm" | "admin" {
  return (localStorage.getItem(PANEL_MODE_KEY) as "crm" | "admin") || "crm";
}

export function setPanelMode(mode: "crm" | "admin") {
  localStorage.setItem(PANEL_MODE_KEY, mode);
}

export function clearPanelMode() {
  localStorage.removeItem(PANEL_MODE_KEY);
}

async function apiFetch(path: string, init: RequestInit = {}, authenticate = true, baseOverride?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (authenticate && token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const baseUrl = baseOverride ?? API_BASE_URL;

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Server bilan aloqa o'rnatilmadi", 0);
  }

  if (response.status === 401 && authenticate) {
    clearAccessToken();
    window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
  }
  return response;
}

async function adminApiFetch(path: string, init: RequestInit = {}, authenticate = true): Promise<Response> {
  return apiFetch(path, init, authenticate, ADMIN_API_BASE_URL);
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

async function adminRequestJson<T>(path: string, init: RequestInit = {}, authenticate = true): Promise<T> {
  const response = await adminApiFetch(path, init, authenticate);
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return response.json() as Promise<T>;
}

export async function login(username: string, password: string) {
  const data = await adminRequestJson<TokenResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ username, password })
    },
    false
  );
  storeAccessToken(data.access_token);
  setPanelMode("admin");
  return data;
}

export async function setupDemo() {
  const data = await adminRequestJson<TokenResponse>(
    "/api/demo/setup",
    { method: "POST" },
    false
  );
  storeAccessToken(data.access_token);
  setPanelMode("admin");
  return data;
}

export function getCurrentAdmin() {
  // Admin backend dan tekshiramiz (port 8002)
  return adminRequestJson<AdminUser>("/api/auth/me");
}

export function logout() {
  clearAccessToken();
  clearPanelMode();
}

// ── User (CRM) Authentication ──

export type UserRegisterParams = {
  email: string;
  full_name: string;
  password: string;
  username?: string;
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
  username?: string | null;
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
  username?: string | null;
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
  setPanelMode("crm");
  return result;
}

export async function loginUser(username: string, password: string) {
  const response = await apiFetch("/api/auth/user/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }, false);
  if (!response.ok) {
    const err = await readError(response);
    throw new ApiError(err, response.status);
  }
  const result = await response.json() as UserAuthResponse;
  storeAccessToken(result.access_token);
  setPanelMode("crm");
  return result;
}

export function getCurrentUser() {
  return requestJson<UserInfo>("/api/auth/user/me");
}

export function changeUserPassword(currentPassword: string, newPassword: string) {
  return requestJson<{ success: boolean; message: string }>("/api/auth/user/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
  });
}

export async function checkUsername(username: string) {
  return requestJson<{ available: boolean; reason?: string | null }>(
    "/api/auth/user/check-username",
    { method: "POST", body: JSON.stringify({ username }) },
    false
  );
}

// ── Support Chat API (CRM dan admin panelga) ──

export type SupportMessage = {
  id: string;
  user_email: string;
  user_name: string;
  username?: string | null;
  text: string;
  created_at: string;
  is_from_crm: boolean;
  reply_to_id?: string | null;
};

export function sendSupportMessage(text: string) {
  return requestJson<{ sent: boolean; message_id: string }>(
    "/api/auth/user/support/send",
    { method: "POST", body: JSON.stringify({ text }) }
  );
}

export function getSupportMessages() {
  return requestJson<SupportMessage[]>("/api/auth/user/support/messages");
}

export function replySupportMessage(text: string, replyToId: string) {
  return requestJson<{ sent: boolean; message_id: string }>(
    "/api/auth/user/support/reply",
    { method: "POST", body: JSON.stringify({ text, reply_to_id: replyToId }) }
  );
}

// ── Admin Panel API (admin backend 8002 ga yo'naltiriladi) ──

export function getAdminUsers(params?: { page?: number; limit?: number; search?: string; status?: string }) {
  const qp = new URLSearchParams();
  if (params?.page) qp.set("page", String(params.page));
  if (params?.limit) qp.set("limit", String(params.limit));
  if (params?.search) qp.set("search", params.search);
  if (params?.status) qp.set("status", params.status);
  const qs = qp.toString();
  return adminRequestJson<AdminUsersResponse>(`/api/admin/users${qs ? `?${qs}` : ""}`);
}

export function updateUserStatus(userId: string, isActive: boolean) {
  return adminRequestJson<{ id: string; is_active: boolean }>(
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
  return adminRequestJson<{ total: number; page: number; limit: number; entries: AuditLogEntry[] }>(
    `/api/admin/audit-log${qs ? `?${qs}` : ""}`
  );
}

export function getAdminPlatformStats() {
  return adminRequestJson<AdminPlatformStats>("/api/admin/platform-stats");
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

export type TimeEntry = {
  id: string;
  project_id: string;
  minutes: number;
  description: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
};

export type CommunicationItem = {
  id: string;
  type: "lead" | "telegram" | "time_entry";
  title: string;
  detail: string;
  source: string;
  time: string;
  status: string;
};

export function getProjectTimeEntries(projectId: string) {
  return requestJson<TimeEntry[]>(`/api/projects/${encodeURIComponent(projectId)}/time-entries`);
}

export function createProjectTimeEntry(projectId: string, data: { minutes: number; description?: string | null }) {
  return requestJson<{ id: string; minutes: number; description: string | null; created_at: string; total_tracked_minutes: number }>(
    `/api/projects/${encodeURIComponent(projectId)}/time-entries`,
    { method: "POST", body: JSON.stringify(data) }
  );
}

export function deleteProjectTimeEntry(projectId: string, entryId: string) {
  return requestJson<{ deleted: boolean }>(
    `/api/projects/${encodeURIComponent(projectId)}/time-entries/${encodeURIComponent(entryId)}`,
    { method: "DELETE" }
  );
}

export function getProjectCommunication(projectId: string) {
  return requestJson<CommunicationItem[]>(`/api/projects/${encodeURIComponent(projectId)}/communication`);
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
  is_recurring?: boolean;
  repeat_type?: string | null;
  repeat_interval?: number;
  repeat_end_date?: string | null;
  repeat_days_of_week?: string | null;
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
  is_recurring?: boolean;
  repeat_type?: string | null;
  repeat_interval?: number;
  repeat_end_date?: string | null;
  repeat_days_of_week?: string | null;
  update_all?: boolean;
}) {
  return requestJson<ScheduleItem>(`/api/calendar/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function deleteCalendarItem(itemId: string, deleteAll?: boolean) {
  const qs = deleteAll ? "?delete_all=true" : "";
  return requestJson<{ deleted: boolean; mode?: string }>(`/api/calendar/${encodeURIComponent(itemId)}${qs}`, {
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

export function setLeadReminder(leadId: string, reminderAt: string) {
  return requestJson<{ reminder_at: string | null }>(
    `/api/leads/${encodeURIComponent(leadId)}/reminder`,
    { method: "POST", body: JSON.stringify({ reminder_at: reminderAt }) }
  );
}

export function clearLeadReminder(leadId: string) {
  return requestJson<{ reminder_at: null }>(
    `/api/leads/${encodeURIComponent(leadId)}/reminder`,
    { method: "DELETE" }
  );
}

export function getLeadsWithReminders(dueOnly?: boolean) {
  const qp = dueOnly ? "?due_only=true" : "";
  return requestJson<Lead[]>(`/api/leads/reminders${qp}`);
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

export function connectProfile(data: { api_id: string; api_hash: string; phone: string; tg_user_id?: string }) {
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

// ── Monitored Chats API ──

export function getMonitoredChats() {
  return requestJson<import("./types").MonitoredChat[]>("/api/telegram/monitored-chats");
}

export function addMonitoredChat(chatId: string, title: string) {
  return requestJson<{ id: string; chat_id: string; title: string; is_active: boolean }>(
    "/api/telegram/monitored-chats",
    { method: "POST", body: JSON.stringify({ chat_id: chatId, title, is_active: true }) }
  );
}

export function deleteMonitoredChat(id: string) {
  return requestJson<{ deleted: boolean }>(
    `/api/telegram/monitored-chats/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
}

export function getLeadStats() {
  return requestJson<import("./types").LeadStats>("/api/telegram/lead-stats");
}

export function getChatLeads(chatId: string) {
  return requestJson<Lead[]>(`/api/telegram/monitored-chats/${encodeURIComponent(chatId)}/leads`);
}

export function verifyProfilePassword(password: string) {
  return requestJson<{ status: string; message: string; user?: { id: string; first_name: string; username?: string } }>("/api/telegram/profile-connection/verify-password", {
    method: "POST",
    body: JSON.stringify({ password })
  });
}

export function demoConnectProfile() {
  return requestJson<{ status: string; message: string; user?: { id: string; first_name: string; username?: string } }>("/api/telegram/profile-connection/quick-connect", {
    method: "POST"
  });
}

// ── Admin Telegram Config ──

export type AdminTelegramConfig = {
  bot_token_configured: boolean;
  bot_token_preview: string;
  bot_username: string;
  webhook_secret_configured: boolean;
  owner_user_id_configured: boolean;
  webhook_url: string;
};

export type TelegramConfigPayload = {
  bot_token: string;
  webhook_secret: string;
  owner_user_id: string;
  bot_username?: string;
};

export type TelegramTestResult = {
  success: boolean;
  bot_username?: string;
  bot_name?: string;
  can_connect?: boolean;
  message: string;
};

export function getAdminTelegramConfig() {
  return adminRequestJson<AdminTelegramConfig>("/api/admin/telegram-config");
}

export function saveAdminTelegramConfig(data: TelegramConfigPayload) {
  return adminRequestJson<AdminTelegramConfig>("/api/admin/telegram-config", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function testAdminTelegramConfig() {
  return adminRequestJson<TelegramTestResult>("/api/admin/telegram-config/test", {
    method: "POST"
  });
}

// ── Admin Profile API ──

export type AdminProfile = {
  email: string;
  username: string;
  full_name: string;
  role: string;
  last_login_at: string | null;
};

export function getAdminProfile() {
  return adminRequestJson<AdminProfile>("/api/admin/profile");
}

export function updateAdminProfile(data: { full_name?: string; email?: string }) {
  return adminRequestJson<AdminProfile>("/api/admin/profile", {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function changeAdminPassword(currentPassword: string, newPassword: string) {
  return adminRequestJson<{ success: boolean; message: string }>("/api/admin/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
  });
}

// ── Admin Management API ──

export function getAdminList() {
  return adminRequestJson<AdminProfile[]>("/api/admin/admins");
}

export function createAdmin(data: { email: string; username: string; full_name: string; password: string; role?: string }) {
  return adminRequestJson<AdminProfile>("/api/admin/admins", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function toggleAdminStatus(adminId: string, isActive: boolean) {
  return adminRequestJson<{ id: string; is_active: boolean; email: string }>(
    `/api/admin/admins/${encodeURIComponent(adminId)}/status`,
    { method: "PATCH", body: JSON.stringify({ is_active: isActive }) }
  );
}

// ── Tariff Plans API ──

export type TariffPlan = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number;
  trial_days: number;
  max_leads: number;
  max_projects: number;
  max_team_members: number;
  telegram_monitoring: boolean;
  telegram_profile_session: boolean;
  analytics_enabled: boolean;
  csv_export: boolean;
  bot_memory_access: boolean;
  api_access: boolean;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  features: string | null;
  created_at: string | null;
};

export type TariffPlanInput = {
  name: string;
  slug: string;
  description?: string | null;
  price_monthly: number;
  price_yearly: number;
  trial_days: number;
  max_leads: number;
  max_projects: number;
  max_team_members: number;
  telegram_monitoring: boolean;
  telegram_profile_session: boolean;
  analytics_enabled: boolean;
  csv_export: boolean;
  bot_memory_access: boolean;
  api_access: boolean;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  features?: string | null;
};

export function getTariffs() {
  return adminRequestJson<TariffPlan[]>("/api/admin/tariffs");
}

export function getTariff(id: string) {
  return adminRequestJson<TariffPlan>(`/api/admin/tariffs/${encodeURIComponent(id)}`);
}

export function createTariff(data: TariffPlanInput) {
  return adminRequestJson<TariffPlan>("/api/admin/tariffs", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

export function updateTariff(id: string, data: Partial<TariffPlanInput>) {
  return adminRequestJson<TariffPlan>(`/api/admin/tariffs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data)
  });
}

export function deleteTariff(id: string) {
  return adminRequestJson<{ deleted: boolean; slug: string }>(
    `/api/admin/tariffs/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
}

// ── Bot Memory API ──

export type BotMemoryStats = {
  total_conversations: number;
  total_messages: number;
  unique_users: number;
  conversations_today: number;
  messages_today: number;
  avg_messages_per_conversation: number;
  sentiment_breakdown: Record<string, number>;
  category_breakdown: Record<string, number>;
  intent_breakdown: Record<string, number>;
  language_breakdown: Record<string, number>;
  top_keywords: { keyword: string; count: number }[];
  conversation_quality: Record<string, number>;
};

export type BotConversation = {
  id: string;
  user_name: string;
  user_username: string | null;
  chat_title: string;
  message_count: number;
  started_at: string;
  last_message_at: string;
  is_completed: boolean;
  summary: string | null;
  outcome: string | null;
  topics: string | null;
  lead_status: string | null;
};

export type BotConversationMessage = {
  id: string;
  user_name: string;
  message_text: string;
  bot_reply_text: string | null;
  sentiment: string | null;
  category: string | null;
  intent: string | null;
  message_date: string;
  is_outgoing: boolean;
};

export function getBotMemoryStats() {
  return adminRequestJson<BotMemoryStats>("/api/admin/bot/memory-stats");
}

export function getBotConversations(params?: { page?: number; limit?: number; completed?: boolean; has_lead?: boolean }) {
  const qp = new URLSearchParams();
  if (params?.page) qp.set("page", String(params.page));
  if (params?.limit) qp.set("limit", String(params.limit));
  if (params?.completed !== undefined) qp.set("completed", String(params.completed));
  if (params?.has_lead !== undefined) qp.set("has_lead", String(params.has_lead));
  const qs = qp.toString();
  return adminRequestJson<BotConversation[]>(`/api/admin/bot/conversations${qs ? `?${qs}` : ""}`);
}

export function getBotConversationMessages(convId: string) {
  return adminRequestJson<BotConversationMessage[]>(`/api/admin/bot/conversations/${encodeURIComponent(convId)}/messages`);
}

// ── Admin Profile Connection Management ──

export type AdminProfileConnectionInfo = {
  owner_id: string;
  user_email: string | null;
  user_full_name: string | null;
  api_id_configured: boolean;
  phone: string | null;
  session_authorized: boolean;
  tg_user_id: string | null;
  last_error: string | null;
  last_error_at: string | null;
  created_at: string | null;
  last_activity: string | null;
};

export type AdminProfileConnectionsStats = {
  total_connections: number;
  active_sessions: number;
  inactive_sessions: number;
  total_errors: number;
  errors_today: number;
  errors_this_week: number;
  errors_this_month: number;
  connections_with_api_id: number;
  connections_with_phone: number;
  connections_this_week: number;
  connections_this_month: number;
  top_errors: { error: string; count: number }[];
  error_trend: { date: string; count: number; label: string }[];
  connections_trend: { date: string; count: number; label: string }[];
  connection_detail: {
    owner_id: string;
    user_email: string | null;
    user_full_name: string | null;
    phone: string | null;
    session_authorized: boolean;
    tg_user_id: string | null;
    last_error: string | null;
    last_error_at: string | null;
    last_activity: string | null;
  }[];
};

export function getAdminProfileConnections() {
  return adminRequestJson<AdminProfileConnectionInfo[]>("/api/admin/profile-connections");
}

export function getAdminProfileConnectionsStats() {
  return adminRequestJson<AdminProfileConnectionsStats>("/api/admin/profile-connections/stats");
}

export function adminDisconnectProfile(ownerId: string) {
  return adminRequestJson<{ success: boolean; message: string; owner_id: string }>(
    `/api/admin/profile-connections/${encodeURIComponent(ownerId)}/disconnect`,
    { method: "POST" }
  );
}

export function adminBlockProfile(ownerId: string) {
  return adminRequestJson<{ success: boolean; message: string; owner_id: string }>(
    `/api/admin/profile-connections/${encodeURIComponent(ownerId)}/block`,
    { method: "POST" }
  );
}

// ── Bot Settings API (Admin panel orqali bot sozlash) ──

export type BotSettings = {
  bot_name: string;
  bot_description: string;
  bot_short_description: string;
  start_message: string;
  bot_commands: string;
  bot_token_configured: boolean;
  bot_username: string;
};

export function getBotSettings() {
  return adminRequestJson<BotSettings>("/api/admin/bot-settings");
}

export function saveBotSettings(data: {
  bot_name?: string;
  bot_description?: string;
  bot_short_description?: string;
  start_message?: string;
  bot_commands?: string;
}) {
  return adminRequestJson<BotSettings>("/api/admin/bot-settings", {
    method: "POST",
    body: JSON.stringify(data)
  });
}

// ── Admin Support API ──

export function getAdminSupportMessages() {
  return adminRequestJson<SupportMessage[]>("/api/admin/support-messages");
}

export function adminReplySupport(text: string, replyToId: string) {
  return adminRequestJson<{ sent: boolean; message_id?: string }>(
    "/api/admin/support-reply",
    { method: "POST", body: JSON.stringify({ text, reply_to_id: replyToId }) }
  );
}
