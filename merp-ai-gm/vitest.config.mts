import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{engine,gm-controller,ui,electron}/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
