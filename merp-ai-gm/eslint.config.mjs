import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', '.vercel'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    files: ['ui/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // The browser bundle never imports server code or Node built-ins; it calls /api over fetch.
      'no-restricted-imports': ['error', { patterns: ['node:*', '../api/*', '../../api/*'] }],
    },
  },
  {
    // Engine purity: no I/O, no clock, no Math.random. Runs unchanged in browser and Vercel Functions.
    files: ['engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*', 'fs', 'path', 'react', '../gm-controller/*', '../ui/*', '../api/*', '../campaigns/*'] }],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Use the injected RandomSource (crypto-backed) instead.' },
        { object: 'Date', property: 'now', message: 'Engine functions must be pure; pass timestamps in.' }],
    },
  },
  {
    // GM controller consumes engine results; it must never reach into UI, API or persistence.
    files: ['gm-controller/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*', 'react', '../ui/*', '../api/*', '../campaigns/*', '../../ui/*', '../../api/*', '../../campaigns/*'] }],
    },
  },
  {
    // Save-game persistence: runs in the browser (a Web Worker) and in Node tests; never touches UI or server code.
    files: ['campaigns/**/*.ts'],
    languageOptions: { globals: { ...globals.browser, ...globals.worker } },
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*', 'react', '../ui/*', '../api/*'] }],
    },
  },
  {
    // Vercel Functions (server side).
    files: ['api/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', '../ui/*', '../campaigns/*', '../../ui/*', '../../campaigns/*'] }],
    },
  },
  {
    files: ['*.mts', '*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
);
