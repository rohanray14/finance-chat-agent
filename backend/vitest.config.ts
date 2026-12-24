import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Run test files sequentially to avoid SQLite lock contention
    fileParallelism: false,
    setupFiles: ["./tests/setup.ts"],
  },
});
