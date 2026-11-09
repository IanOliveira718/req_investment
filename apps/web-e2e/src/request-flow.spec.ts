import { expect, Page, test } from '@playwright/test';

/**
 * Fluxo crítico: solicitante cria → Controladoria aprova.
 * Pré-requisitos: API + worker rodando com o seed de desenvolvimento e E2E_PASSWORD = SEED_ADMIN_PASSWORD.
 */
const PASSWORD = process.env['E2E_PASSWORD'] ?? '';

async function login(page: Page, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
}

async function answer(page: Page, question: RegExp, choice: 'Sim' | 'Não'): Promise<void> {
  await page.getByRole('group', { name: question }).getByText(choice, { exact: true }).click();
}

test('solicitante cria e a Controladoria aprova', async ({ page }) => {
  test.skip(!PASSWORD, 'Defina E2E_PASSWORD para rodar o fluxo E2E');

  await login(page, 'solicitante@example.com');
  await page.goto('/solicitacoes/nova');
  await page.getByLabel('Diretoria').selectOption({ label: 'Diretoria Industrial' });
  await page.getByLabel('Área', { exact: true }).selectOption({ label: 'Produção' });
  await page.getByLabel('Centro de Custo').selectOption({ label: '3001 — Linha de Produção 1' });
  await answer(page, /Consta Orçamento 2026\?/, 'Não');
  await page.getByLabel('Característica do Investimento').selectOption({ index: 1 });
  await page.getByRole('group', { name: /Indicadores de Retorno Esperado/ }).getByRole('checkbox').first().check();
  for (const question of [/Regulatórios/, /Diretoria de Operações/, /Área de Projetos/, /Segurança/, /Qualidade/, /TI\?/]) {
    await answer(page, question, 'Não');
  }
  await page.getByLabel('Descrição do item 1').fill('Notebook para engenharia');
  await answer(page, /Projeto Novo\?/, 'Não');
  await page.getByLabel('Item Contábil').fill('1.2.03.001');
  await page.getByLabel('Estimativa Fim Projeto').fill('2026-12-20');
  await page.getByLabel('Estimativa de Gasto', { exact: true }).pressSequentially('1250000');
  await page.getByLabel('Selecione Descrição do Bem').selectOption({ index: 1 });
  await page.getByLabel(/Justifique o objetivo/).fill('Substituição de equipamentos obsoletos da engenharia.');
  await page.getByRole('button', { name: 'Enviar solicitação' }).click();

  await expect(page.getByText('Em análise na Controladoria')).toBeVisible();
  const requestUrl = page.url();

  await page.getByRole('button', { name: 'Sair' }).click();
  await login(page, 'controladoria@example.com');
  await page.goto(requestUrl);
  await page.getByRole('button', { name: 'Aprovar' }).click();

  // Sem validações marcadas: aprovação final logo após a Controladoria.
  await expect(page.getByText('Aprovada').first()).toBeVisible();
});
