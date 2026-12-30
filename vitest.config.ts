import { defineConfig } from 'vitest/config';

// Long synchronous simulation tests block the worker event loop; with the
// default threads pool and full parallelism, vitest's RPC (onTaskUpdate)
// times out and the run exits 1 even when every test passes (CI run #34:
// 182/182 passed, exit code 1). Forks pool with capped parallelism keeps
// workers responsive without serializing the whole suite.
export default defineConfig({
  test: {
    pool: 'forks',
    poolOptions: {
      forks: {
        maxForks: 2,
        minForks: 1,
      },
    },
  },
});
