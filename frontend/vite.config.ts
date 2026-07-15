import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const defaultMode = env.VITE_DEFAULT_MODE || "crm";
  const port = defaultMode === "admin" ? 5174 : 5173;
  const proxyTarget = defaultMode === "admin"
    ? "http://localhost:8002"
    : "http://localhost:8001";

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api": proxyTarget,
        "/health": proxyTarget,
      },
    },
  };
});

