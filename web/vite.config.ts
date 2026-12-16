import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// base "./" keeps every path relative, so the same build works on localhost
// and under https://<user>.github.io/<repo>/ without changes.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: { host: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
