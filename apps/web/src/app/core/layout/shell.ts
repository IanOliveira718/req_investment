import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { SessionStore } from '../auth/session.store';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <header class="topbar">
      <button
        type="button"
        class="menu-toggle"
        [attr.aria-expanded]="isMenuOpen()"
        aria-controls="menu-principal"
        (click)="isMenuOpen.set(!isMenuOpen())"
      >
        <span aria-hidden="true">☰</span><span class="visually-hidden">Abrir menu</span>
      </button>
      <a routerLink="/" class="brand">Portal de Controladoria e Financeiro</a>
      <div class="user">
        <span class="user__name">{{ session.me()?.name }}</span>
        <button type="button" class="btn btn--secondary btn--small" (click)="logout()">Sair</button>
      </div>
    </header>
    <div class="layout">
      <nav id="menu-principal" class="sidebar" [class.is-open]="isMenuOpen()" aria-label="Menu principal">
        <ul>
          <li><a routerLink="/solicitacoes/nova" routerLinkActive="is-active">Nova solicitação</a></li>
          <li>
            <a routerLink="/solicitacoes" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">
              Minhas solicitações
            </a>
          </li>
          @if (session.isApprover()) {
            <li>
              <a routerLink="/aprovacoes" routerLinkActive="is-active">
                Aprovações pendentes
                @if (session.pendingApprovals() > 0) {
                  <span class="counter" [attr.aria-label]="session.pendingApprovals() + ' pendentes'">
                    {{ session.pendingApprovals() }}
                  </span>
                }
              </a>
            </li>
          }
          @if (session.isAdmin()) {
            <li><a routerLink="/solicitacoes/todas" routerLinkActive="is-active">Todas as solicitações</a></li>
          }
          <li><a routerLink="/configuracoes" routerLinkActive="is-active">Configurações</a></li>
        </ul>
        @if (session.me()?.adminRole === 'VIEWER') {
          <p class="role-note">Perfil: Admin (visualização){{ session.me()?.adminRoleExpiresAt ? ' — temporário' : '' }}</p>
        }
      </nav>
      <main id="conteudo" class="content" tabindex="-1">
        <router-outlet />
      </main>
    </div>
  `,
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly isMenuOpen = signal(false);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.isMenuOpen.set(false);
        void this.session.refreshPendingApprovals();
      });
  }

  protected async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }
}
