import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '../../core/auth/session.store';

/** Página inicial do portal: um card por formulário, com atalhos conforme o perfil. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>Olá, {{ session.me()?.name }}</h1>
        <p>Escolha o formulário que deseja abrir ou acompanhar.</p>
      </div>
    </header>

    <div class="cards">
      <section class="card portal-card" aria-labelledby="card-investimento">
        <h2 id="card-investimento">Requisição de Investimento</h2>
        <p>Solicite investimentos e acompanhe as aprovações por área até a Controladoria.</p>
        <div class="portal-card__links">
          <a routerLink="/solicitacoes/nova" class="btn btn--primary">Nova requisição</a>
          <a routerLink="/solicitacoes" class="btn btn--secondary">Minhas solicitações</a>
          @if (session.isApprover()) {
            <a routerLink="/aprovacoes" class="btn btn--secondary">
              Aprovações pendentes @if (session.pendingApprovals() > 0) { ({{ session.pendingApprovals() }}) }
            </a>
          }
        </div>
      </section>

      <section class="card portal-card" aria-labelledby="card-recarga">
        <h2 id="card-recarga">Recarga de Cartão Pré-pago</h2>
        <p>Preste contas das despesas do cartão e solicite a recarga. Fluxo: Contábil → Fiscal → Financeiro.</p>
        <div class="portal-card__links">
          <a routerLink="/recargas-cartao/nova" class="btn btn--primary">Nova recarga</a>
          <a routerLink="/recargas-cartao" class="btn btn--secondary">Minhas recargas</a>
          @if (session.isTopupStageMember()) {
            <a routerLink="/recargas-cartao/fila" class="btn btn--secondary">
              Fila da minha área @if (session.topupQueueCount() > 0) { ({{ session.topupQueueCount() }}) }
            </a>
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; }
    .portal-card { display: flex; flex-direction: column; gap: 8px; }
    .portal-card h2 { margin: 0; }
    .portal-card p { margin: 0 0 8px; color: var(--color-text-muted); }
    .portal-card__links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
  `,
})
export class HomePage {
  protected readonly session = inject(SessionStore);
}
