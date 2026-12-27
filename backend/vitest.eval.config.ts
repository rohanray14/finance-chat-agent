import { defineConfig } from "vitest/config";

// Separate config for AI evals — these hit the Claude API, cost money, and are slow.
// Run with: npm run eval
export default defineConfig({
  test: {
    include: ["tests/evals/**/*.eval.ts"],
    fileParallelism: false,
    testTimeout: 60_000, // 60s per test — Claude calls can be slow
    setupFiles: ["./tests/evals/eval-setup.ts"],
  },
});
