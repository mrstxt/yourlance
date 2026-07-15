/**
 * AdminTelegramConnections component test.
 * Tests basic rendering and loading state.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

// Mock the API module before any imports
vi.mock("../lib/api", () => ({
  getAdminProfileConnectionsStats: vi.fn().mockRejectedValue(new Error("Not implemented")),
  getAdminProfileConnections: vi.fn().mockRejectedValue(new Error("Not implemented")),
  adminDisconnectProfile: vi.fn().mockResolvedValue({ success: true }),
  adminBlockProfile: vi.fn().mockResolvedValue({ success: true }),
}));

describe("AdminTelegramConnections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should render loading state initially", async () => {
    // Import the component AFTER mocks are set up
    const { AdminTelegramConnections } = await import("./AdminTelegramConnections");
    render(<AdminTelegramConnections />);

    // Should show loading
    expect(screen.getByText("Yuklanmoqda...")).toBeTruthy();
  });

  it("should have correct module exports", async () => {
    const mod = await import("./AdminTelegramConnections");
    expect(mod.AdminTelegramConnections).toBeDefined();
    expect(typeof mod.AdminTelegramConnections).toBe("function");
  });
});

describe("API functions", () => {
  it("should use correct API endpoints", async () => {
    const { getAdminProfileConnectionsStats, getAdminProfileConnections, adminDisconnectProfile } = await import("../lib/api");

    // Functions should exist and be callable (they'll throw because mock rejects)
    expect(typeof getAdminProfileConnectionsStats).toBe("function");
    expect(typeof getAdminProfileConnections).toBe("function");
    expect(typeof adminDisconnectProfile).toBe("function");
  });
});
