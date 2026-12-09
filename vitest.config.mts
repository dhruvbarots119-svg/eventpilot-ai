import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      // Browser-only modules (React hook, localStorage store, jsPDF renderer) are covered by the Playwright walkthrough, not unit tests.
      exclude: ["src/lib/use-run.ts", "src/lib/store.ts", "src/lib/pdf.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 70 },
    },
  },
});
