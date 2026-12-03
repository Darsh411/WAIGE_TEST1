import { defineConfig } from 'vitest/config';

// Own config so vitest doesn't inherit the frontend's vite.config.ts
// (which scopes tests to src/). Backend tests live in tests/.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
