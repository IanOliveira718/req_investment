/**
 * Seed de DESENVOLVIMENTO: cadastros básicos + usuários de demonstração.
 * Todos os usuários de demo usam SEED_ADMIN_PASSWORD. Nunca executar em produção.
 */
import { AdminRole, LookupType, PrismaClient, ValidationKey } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const LOOKUPS: Record<LookupType, string[]> = {
  INVESTMENT_CHARACTERISTIC: [
    'Expansão de capacidade',
    'Reposição de ativo',
    'Melhoria de processo',
    'Adequação legal/regulatória',
    'Inovação tecnológica',
  ],
  RETURN_INDICATOR: [
    'Redução de custo',
    'Aumento de produtividade',
    'Aumento de receita',
    'Segurança e compliance',
    'Qualidade',
  ],
  ASSET_DESCRIPTION: [
    'Máquinas e equipamentos',
    'Equipamentos de informática',
    'Software',
    'Móveis e utensílios',
    'Instalações e obras civis',
    'Veículos',
  ],
  ORDER_DESCRIPTION: [
    'Aquisição de equipamento',
    'Contratação de serviço',
    'Licença de software',
    'Obra / reforma',
  ],
  EXPENSE_CATEGORY: [
    'Alimentação',
    'Combustível',
    'Hospedagem',
    'Transporte / pedágio / estacionamento',
    'Material de escritório',
    'Manutenção',
    'Outros',
  ],
};

interface AreaSeed {
  name: string;
  directorate: string;
  validationKey: ValidationKey | null;
  systemKey?: string;
  costCenters: Array<{ code: string; name: string }>;
}

const DIRECTORATES = ['Diretoria Financeira', 'Diretoria de Operações', 'Diretoria Industrial'];

const AREAS: AreaSeed[] = [
  {
    name: 'Controladoria',
    directorate: 'Diretoria Financeira',
    validationKey: null,
    systemKey: 'CONTROLADORIA',
    costCenters: [{ code: '1001', name: 'Controladoria' }],
  },
  { name: 'TI', directorate: 'Diretoria Financeira', validationKey: 'TI', costCenters: [{ code: '1101', name: 'Infraestrutura de TI' }] },
  { name: 'Regulatórios', directorate: 'Diretoria Financeira', validationKey: 'REGULATORIOS', costCenters: [{ code: '1201', name: 'Assuntos Regulatórios' }] },
  { name: 'Diretoria de Operações', directorate: 'Diretoria de Operações', validationKey: 'DIRETORIA_OPERACOES', costCenters: [{ code: '2001', name: 'Gestão de Operações' }] },
  { name: 'Área de Projetos', directorate: 'Diretoria de Operações', validationKey: 'AREA_PROJETOS', costCenters: [{ code: '2101', name: 'Escritório de Projetos' }] },
  { name: 'Segurança do Trabalho', directorate: 'Diretoria Industrial', validationKey: 'SEGURANCA', costCenters: [{ code: '3101', name: 'SESMT' }] },
  { name: 'Qualidade', directorate: 'Diretoria Industrial', validationKey: 'QUALIDADE', costCenters: [{ code: '3201', name: 'Garantia da Qualidade' }] },
  { name: 'Contábil', directorate: 'Diretoria Financeira', validationKey: null, systemKey: 'CONTABIL', costCenters: [] },
  { name: 'Fiscal', directorate: 'Diretoria Financeira', validationKey: null, systemKey: 'FISCAL', costCenters: [] },
  { name: 'Financeiro', directorate: 'Diretoria Financeira', validationKey: null, systemKey: 'FINANCEIRO', costCenters: [] },
  {
    name: 'Produção',
    directorate: 'Diretoria Industrial',
    validationKey: null,
    costCenters: [
      { code: '3001', name: 'Linha de Produção 1' },
      { code: '3002', name: 'Linha de Produção 2' },
    ],
  },
];

interface UserSeed {
  name: string;
  email: string;
  adminRole: AdminRole;
  areas: string[];
}

const USERS: UserSeed[] = [
  { name: 'Administrador do Sistema', email: process.env['SEED_ADMIN_EMAIL'] ?? 'admin@example.com', adminRole: 'EDITOR', areas: [] },
  { name: 'Carla Controladoria', email: 'controladoria@example.com', adminRole: 'NONE', areas: ['Controladoria'] },
  { name: 'Tiago TI', email: 'ti@example.com', adminRole: 'NONE', areas: ['TI', 'Regulatórios', 'Diretoria de Operações', 'Área de Projetos'] },
  { name: 'Sérgio Segurança', email: 'seguranca@example.com', adminRole: 'NONE', areas: ['Segurança do Trabalho', 'Qualidade'] },
  { name: 'Paula Produção', email: 'solicitante@example.com', adminRole: 'NONE', areas: ['Produção'] },
  { name: 'Cláudio Contábil', email: 'contabil@example.com', adminRole: 'NONE', areas: ['Contábil'] },
  { name: 'Fernanda Fiscal', email: 'fiscal@example.com', adminRole: 'NONE', areas: ['Fiscal'] },
  { name: 'Fábio Financeiro', email: 'financeiro@example.com', adminRole: 'NONE', areas: ['Financeiro'] },
  { name: 'Vera Auditoria', email: 'auditoria@example.com', adminRole: 'VIEWER', areas: [] },
];

async function main(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('Seed de desenvolvimento não pode rodar em produção');
  }
  const password = process.env['SEED_ADMIN_PASSWORD'];
  if (!password || password.length < 8) {
    throw new Error('Defina SEED_ADMIN_PASSWORD (mín. 8 caracteres) no .env');
  }
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  for (const [type, labels] of Object.entries(LOOKUPS) as Array<[LookupType, string[]]>) {
    for (const [index, label] of labels.entries()) {
      await prisma.lookupOption.upsert({
        where: { type_label: { type, label } },
        create: { type, label, sortOrder: index },
        update: {},
      });
    }
  }

  const directorateIds = new Map<string, string>();
  for (const name of DIRECTORATES) {
    const row = await prisma.directorate.upsert({ where: { name }, create: { name }, update: {} });
    directorateIds.set(name, row.id);
  }

  const areaIds = new Map<string, string>();
  for (const area of AREAS) {
    const row = await prisma.area.upsert({
      where: { name: area.name },
      create: {
        name: area.name,
        systemKey: area.systemKey ?? null,
        validationKey: area.validationKey,
        directorateId: directorateIds.get(area.directorate) ?? null,
      },
      update: {},
    });
    areaIds.set(area.name, row.id);
    for (const costCenter of area.costCenters) {
      await prisma.costCenter.upsert({
        where: { code: costCenter.code },
        create: { ...costCenter, areaId: row.id },
        update: {},
      });
    }
  }

  for (const user of USERS) {
    const row = await prisma.user.upsert({
      where: { email: user.email },
      create: { name: user.name, email: user.email, adminRole: user.adminRole, passwordHash },
      update: {},
    });
    await prisma.areaMember.createMany({
      data: user.areas.map((areaName) => ({ userId: row.id, areaId: areaIds.get(areaName) as string })),
      skipDuplicates: true,
    });
  }

  process.stdout.write(`Seed concluído: ${USERS.length} usuários de demonstração (senha = SEED_ADMIN_PASSWORD).\n`);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
