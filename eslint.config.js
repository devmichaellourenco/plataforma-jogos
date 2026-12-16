import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['prototipo', 'dist', 'dist-server', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  // Serviço em segundo plano do aplicativo instalado.
  {
    files: ['public/sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  // Servidor da mesa online: roda no Node.
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  // Regra de arquitetura: o motor é puro, determinístico e não conhece UI, bots nem carteira.
  {
    files: ['src/games/*/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-dom', 'react/*'], message: 'O motor não pode depender de React.' },
            { group: ['**/ui/**', '**/app/**', '**/platform/**', '**/bots/**'], message: 'O motor não depende de outras camadas.' },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use o RNG com seed do motor (ex.: src/games/common/rng.ts).' },
        { object: 'Date', property: 'now', message: 'O motor não lê relógio: passe o tempo pela ação se precisar.' },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'fetch'],
    },
  },
  // Bots também são puros (rodarão no servidor no multiplayer).
  {
    files: ['src/games/*/bots/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['react', '**/ui/**', '**/app/**', '**/platform/wallet/**'], message: 'Bots só dependem do motor (e do contrato de bot da plataforma).' }] }],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Bots usam o RNG com seed.' }],
    },
  },
  // Regra de arquitetura: a plataforma serve a qualquer jogo, então nunca importa um jogo.
  // Quem escolhe o jogo são as raízes de composição (src/main.tsx e server/main.ts).
  // Fora de platform/ui, a plataforma também não conhece React: roda igual no servidor.
  {
    files: ['src/platform/**/*.{ts,tsx}'],
    ignores: ['src/platform/ui/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['**/games/**'], message: 'A plataforma não importa jogos: receba o GameModule por parâmetro.' },
        { group: ['react', 'react-dom', 'react/*', '**/ui/**'], message: 'Só platform/ui conhece React e telas.' },
      ] }],
    },
  },
  // Telas da plataforma: sem jogo.
  {
    files: ['src/platform/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['**/games/**'], message: 'A plataforma não importa jogos: as telas do jogo chegam pelo GameKit.' },
      ] }],
    },
  },
);
