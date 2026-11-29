// Lint de Nomad App (móvil). Correr con: npm run mobile:lint
import globals from 'globals';
import pluginJs from '@eslint/js';
import pluginReact from 'eslint-plugin-react';
import pluginReactHooks from 'eslint-plugin-react-hooks';
import pluginUnusedImports from 'eslint-plugin-unused-imports';

export default [
  { ignores: ['dist/**', 'ios/**', 'src/shared/corsario/*.generated.js'] },
  {
    files: ['src/**/*.{js,jsx}'],
    ...pluginJs.configs.recommended,
    ...pluginReact.configs.flat.recommended,
    languageOptions: {
      globals: { ...globals.browser, __NOMAD_DATA_MODE__: 'readonly', __NOMAD_APP_VERSION__: 'readonly', __NOMAD_ROUTER__: 'readonly', __NOMAD_WRITE_LEVEL__: 'readonly', __NOMAD_TEST_HOOKS__: 'readonly' },
      parserOptions: { ecmaVersion: 2022, sourceType: 'module', ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    plugins: { react: pluginReact, 'react-hooks': pluginReactHooks, 'unused-imports': pluginUnusedImports },
    rules: {
      ...pluginJs.configs.recommended.rules,
      ...pluginReactHooks.configs.recommended.rules,
      'react/prop-types': 'off',
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'error',
      'no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': ['warn', { vars: 'all', varsIgnorePattern: '^_', args: 'after-used', argsIgnorePattern: '^_' }],
      'react/no-unescaped-entities': 'off',
    },
  },
];
