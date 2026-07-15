/**
 * Frontend API module tests.
 * Tests for api.ts helper functions using mocked fetch.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(window, "localStorage", { value: localStorageMock });

// import.meta.env is configured via vitest.config.ts define option

describe("API Module", () => {
  beforeEach(() => {
    localStorageMock.clear();
    vi.restoreAllMocks();
  });

  it("should add Authorization header when token exists", async () => {
    // Set up token
    localStorageMock.setItem("freelancer_crm_access_token", "test-token-123");

    // Mock fetch to capture request
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ email: "admin@test.com" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    // Import dynamically to pick up mocked env
    const { getCurrentAdmin } = await import("./api");
    await getCurrentAdmin().catch(() => {});

    // Check that Authorization header was set
    const callArgs = mockFetch.mock.calls[0];
    const headers = callArgs[1]?.headers as Headers;
    expect(headers).toBeTruthy();
    expect(headers.get("Authorization")).toBe("Bearer test-token-123");
  });

  it("should clear token on 401 response", async () => {
    // Set up token
    localStorageMock.setItem("freelancer_crm_access_token", "expired-token");

    // Mock 401 response
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ detail: "Unauthorized" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    // Listen for unauthorized event
    let eventFired = false;
    window.addEventListener("freelancer-crm:unauthorized", () => {
      eventFired = true;
    });

    const { getMetrics } = await import("./api");
    await getMetrics().catch(() => {});

    // Token should be cleared
    expect(localStorageMock.getItem("freelancer_crm_access_token")).toBeNull();
    // Unauthorized event should fire
    expect(eventFired).toBe(true);
  });

  it("should handle network errors", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", mockFetch);

    const { getLeads } = await import("./api");
    await expect(getLeads()).rejects.toThrow("Server bilan aloqa o'rnatilmadi");
  });

  it("should register user and store token", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        access_token: "new-user-token",
        token_type: "bearer",
        expires_in: 3600,
        user: { id: "1", email: "user@test.com", full_name: "Test User" },
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { registerUser } = await import("./api");
    const result = await registerUser({ email: "user@test.com", full_name: "Test User", password: "pass123" });

    expect(result.access_token).toBe("new-user-token");
    expect(result.user.email).toBe("user@test.com");
    expect(localStorageMock.getItem("freelancer_crm_access_token")).toBe("new-user-token");
  });

  it("should throw ApiError on unsuccessful API call", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: () => Promise.resolve({ detail: "Bu email bilan foydalanuvchi allaqachon ro'yxatdan o'tgan" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { registerUser } = await import("./api");
    try {
      await registerUser({ email: "existing@test.com", full_name: "Test", password: "pass123" });
      expect.unreachable("Should have thrown");
    } catch (err: unknown) {
      const apiErr = err as { status: number; message: string };
      expect(apiErr.status).toBe(409);
      expect(apiErr.message).toContain("allaqachon");
    }
  });

  it("should handle admin login and set mode", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ access_token: "admin-token", token_type: "bearer", expires_in: 3600 }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { login } = await import("./api");
    await login("admin", "admin123");
    expect(localStorageMock.getItem("freelancer_crm_access_token")).toBe("admin-token");
    expect(localStorageMock.getItem("freelancer_crm_panel_mode")).toBe("admin");
  });
});
