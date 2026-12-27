import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRouter()],
  // Find lazily loaded components' dependencies at startup. Finding them later reloads the page, mid-test in CI.
  optimizeDeps: { entries: ["app/**/*.{ts,tsx}"] },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["noook", "noook.tsl"],
  },
});
