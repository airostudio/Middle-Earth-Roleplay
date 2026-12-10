import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'dist-electron', 'campaigns'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    files: ['ui/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Engine purity: no I/O, no Electron, no clock, no Math.random.
    files: ['engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['node:*', 'fs', 'path', 'electron', '../gm-controller/*', '../ui/*', '../electron/*'] }],
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Use the injected RandomSource (crypto-backed) instead.' },
        { object: 'Date', property: 'now', message: 'Engine functions must be pure; pass timestamps in.' }],
    },
  },
  {
    // GM controller consumes engine results; it must never reach into UI/Electron.
    files: ['gm-controller/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['electron', '../ui/*', '../electron/*'] }],
    },
  },
);
