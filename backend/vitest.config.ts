import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    fileParallelism: false,
    setupFiles: ["./tests/setup.ts"],
    exclude: ["tests/evals/**", "node_modules/**"],
  },
});
