// Lint for documentation: every export in the app (src) and the report scripts (scripts)
// carries a TSDoc comment and every exported function declares its return type; the
// JavaScript scripts carry JSDoc with types. Type checking stays with `tsc`. Run:
// `npm run lint`.
import jsdoc from 'eslint-plugin-jsdoc';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const code = ['src/**/*.{ts,tsx}', 'scripts/**/*.ts'];
const scripts = ['scripts/**/*.{js,mjs}'];
const flavor = jsdoc.configs['flat/recommended-typescript-flavor-error'];

export default [
  { files: code, ...jsdoc.configs['flat/recommended-tsdoc-error'] },
  {
    files: code,
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin, 'react-hooks': reactHooks },
    rules: {
      // The code marks its deliberate exceptions to this rule, so it runs here too.
      'react-hooks/exhaustive-deps': 'warn',
      'jsdoc/require-jsdoc': [
        'error',
        {
          publicOnly: true,
          require: { FunctionDeclaration: true, ClassDeclaration: true, MethodDefinition: true },
          // An exported arrow function, but not an arrow inside an exported object, which its
          // object's type documents.
          contexts: [
            'VariableDeclarator > ArrowFunctionExpression',
            'TSInterfaceDeclaration',
            'TSTypeAliasDeclaration',
            'TSEnumDeclaration',
          ],
        },
      ],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      // One blank line between the description and the first tag, as TSDoc writes it.
      'jsdoc/tag-lines': ['error', 'any', { startLines: 1 }],
      // TSDoc has no syntax for a destructured parameter's members; a component's props
      // are documented on its props type instead.
      'jsdoc/require-param': ['error', { checkDestructured: false, checkDestructuredRoots: false }],
      'jsdoc/check-param-names': ['error', { checkDestructured: false }],
    },
  },
  // A component's output is its UI.
  { files: ['src/**/*.tsx'], rules: { 'jsdoc/require-returns': 'off' } },
  // The discovery and scenario tables are typed arrays (`Discovery[]`, `Scenario[]`), so their
  // entries' callbacks are fully typed; the rule does not follow an array's element type to see it.
  {
    files: ['src/sim/discoveries.ts', 'src/sim/scenarios.ts'],
    rules: { '@typescript-eslint/explicit-module-boundary-types': 'off' },
  },
  {
    ...flavor,
    files: scripts,
    languageOptions: { sourceType: 'module', ecmaVersion: 'latest' },
    rules: {
      ...flavor.rules,
      'jsdoc/require-jsdoc': [
        'error',
        { publicOnly: true, require: { FunctionDeclaration: true, ArrowFunctionExpression: true } },
      ],
      'jsdoc/tag-lines': ['error', 'any', { startLines: 1 }],
    },
  },
];
