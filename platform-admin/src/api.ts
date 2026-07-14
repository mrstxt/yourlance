import type {
  BotConversation,
  BotMemoryEntry,
  DailyStatsRecord,
  MemoryCategories,
  PlatformStats,
  PlatformUser,
  SimilarResult,
} from "./types";

type TokenResponse = {
  access_token: string;
  token_type: string;
  admin_email?: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "platform_admin_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function getToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

export function isAuthenticated() {
  return !!getToken();
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (auth && getToken()) {
    headers.set("Authorization", `Bearer ${getToken()}`);
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (res.status === 401) {
    clearToken();
    window.location.reload();
  }
  if (!res.ok) {
    const detail = await res.json().then((d) => d.detail ?? res.statusText).catch(() => res.statusText);
    throw new ApiError(detail, res.status);
  }
  return res.json() as Promise<T>;
}

// ── Auth ──

export async function login(username: string, password: string) {
  const data = await request<TokenResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  }, false);
  setToken(data.access_token);
  return data;
}

export function logout() {
  clearToken();
  window.location.reload();
}

// ── Platform stats ──

export function getPlatformStats() {
  return request<PlatformStats>("/api/platform/stats");
}

export function getPlatformUsers(page = 1, limit = 20) {
  return request<{ total: number; page: number; limit: number; users: PlatformUser[] }>(
    `/api/platform/users?page=${page}&limit=${limit}`
  );
}

export function getBotMemory(params: {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  intent?: string;
  sentiment?: string;
  user_id?: string;
} = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.search) qs.set("search", params.search);
  if (params.category) qs.set("category", params.category);
  if (params.intent) qs.set("intent", params.intent);
  if (params.sentiment) qs.set("sentiment", params.sentiment);
  if (params.user_id) qs.set("user_id", params.user_id);
  return request<{ total: number; page: number; limit: number; entries: BotMemoryEntry[] }>(
    `/api/platform/memory${qs.toString() ? `?${qs}` : ""}`
  );
}

export function getBotConversations(page = 1, limit = 20, completed?: boolean) {
  const qs = new URLSearchParams();
  qs.set("page", String(page));
  qs.set("limit", String(limit));
  if (completed !== undefined) qs.set("completed", String(completed));
  return request<{ total: number; page: number; limit: number; conversations: BotConversation[] }>(
    `/api/platform/conversations?${qs}`
  );
}

export function findSimilar(text: string, limit = 5) {
  return request<{ results: SimilarResult[] }>(
    `/api/platform/memory/similar?text=${encodeURIComponent(text)}&limit=${limit}`
  );
}

export function getMemoryCategories() {
  return request<MemoryCategories>("/api/platform/memory/categories");
}

export function getDailyStatsHistory(days = 30) {
  return request<{ stats: DailyStatsRecord[] }>(`/api/platform/daily-stats?days=${days}`);
}

export function triggerConsolidate() {
  return request<{ closed: number }>("/api/platform/consolidate", { method: "POST" });
}

export function triggerComputeStats() {
  return request<{ stat_date: string }>("/api/platform/compute-stats", { method: "POST" });
}
