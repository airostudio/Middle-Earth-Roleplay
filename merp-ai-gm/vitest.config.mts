import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{engine,gm-controller,ui,api,campaigns}/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
