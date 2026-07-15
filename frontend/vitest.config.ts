import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("http://localhost:8001"),
    "import.meta.env.VITE_ADMIN_API_BASE_URL": JSON.stringify("http://localhost:8002"),
    "import.meta.env.VITE_DEFAULT_MODE": JSON.stringify("crm"),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: [],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules"],
  },
});
