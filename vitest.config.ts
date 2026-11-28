import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["worker/test/**/*.test.ts"],
    environment: "node",
    testTimeout: 15000,
    // "forks" instead of the default thread pool: on some Linux setups the
    // worker-thread pool crashes with a bare "Bus error" (SIGBUS) coming from
    // esbuild/vitest. Process forks are immune and only marginally slower.
    pool: "forks",
  },
});
