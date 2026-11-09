import baseConfig from '../../eslint.config.mjs';

/**
 * Regra de dependência da arquitetura hexagonal (Seção 3.1):
 * presentation → application → domain; infrastructure implementa os ports.
 * As camadas vivem no mesmo projeto Nx, então a fronteira é imposta por caminho (ADR 0003).
 */
const FRAMEWORK_AND_INFRA = [
  { group: ['@nestjs/*', '@nestjs-cls/*', 'nestjs-*'], message: 'O domínio é TypeScript puro: sem NestJS.' },
  { group: ['@prisma/client', '**/infrastructure/**'], message: 'Domínio não conhece infraestrutura.' },
  { group: ['**/application/**', '**/presentation/**'], message: 'Domínio não depende de camadas externas.' },
];

export default [
  ...baseConfig,
  {
    files: ['src/**/domain/**/*.ts'],
    ignores: ['src/**/*.spec.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: FRAMEWORK_AND_INFRA }] },
  },
  {
    files: ['src/**/application/**/*.ts'],
    ignores: ['src/**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@prisma/client'], message: 'Tipos do Prisma não atravessam a infraestrutura.' },
            { group: ['**/infrastructure/**', '**/presentation/**'], message: 'Application depende só de domain e ports.' },
          ],
        },
      ],
    },
  },
];
