import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { SessionStore } from '../auth/session.store';

type MenuSection = 'investment' | 'topup';

/** Prefixos de rota de cada grupo do menu: o grupo da página atual abre sozinho. */
const SECTION_ROUTE_PREFIXES: Record<MenuSection, readonly string[]> = {
  investment: ['/solicitacoes', '/aprovacoes'],
  topup: ['/recargas-cartao'],
};

function sectionOf(url: string): MenuSection | null {
  const path = url.split(/[?#]/)[0] ?? '';
  const sections = Object.keys(SECTION_ROUTE_PREFIXES) as MenuSection[];
  return sections.find((section) => SECTION_ROUTE_PREFIXES[section].some((prefix) => path === prefix || path.startsWith(prefix + '/'))) ?? null;
}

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
          <li><a routerLink="/" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">Início</a></li>
        </ul>
        <button
          type="button"
          class="menu-group"
          [class.has-active]="isOnSection('investment')"
          [attr.aria-expanded]="openSections().investment"
          aria-controls="menu-investimento"
          (click)="toggleSection('investment')"
        >
          <span>Requisição de Investimento</span>
          @if (!openSections().investment && session.pendingApprovals() > 0) {
            <span class="counter" [attr.aria-label]="session.pendingApprovals() + ' pendentes'">{{ session.pendingApprovals() }}</span>
          }
          <span class="menu-group__chevron" aria-hidden="true"></span>
        </button>
        <ul id="menu-investimento" [hidden]="!openSections().investment">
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
        </ul>
        <button
          type="button"
          class="menu-group"
          [class.has-active]="isOnSection('topup')"
          [attr.aria-expanded]="openSections().topup"
          aria-controls="menu-recarga"
          (click)="toggleSection('topup')"
        >
          <span>Recarga de Cartão Pré-pago</span>
          @if (!openSections().topup && session.topupQueueCount() > 0) {
            <span class="counter" [attr.aria-label]="session.topupQueueCount() + ' na fila'">{{ session.topupQueueCount() }}</span>
          }
          <span class="menu-group__chevron" aria-hidden="true"></span>
        </button>
        <ul id="menu-recarga" [hidden]="!openSections().topup">
          <li><a routerLink="/recargas-cartao/nova" routerLinkActive="is-active">Nova recarga</a></li>
          <li>
            <a routerLink="/recargas-cartao" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">Minhas recargas</a>
          </li>
          @if (session.isTopupStageMember()) {
            <li>
              <a routerLink="/recargas-cartao/fila" routerLinkActive="is-active">
                Fila da minha área
                @if (session.topupQueueCount() > 0) {
                  <span class="counter" [attr.aria-label]="session.topupQueueCount() + ' na fila'">{{ session.topupQueueCount() }}</span>
                }
              </a>
            </li>
          }
          @if (session.isTopupStageMember() || session.isAdmin()) {
            <li><a routerLink="/recargas-cartao/todas" routerLinkActive="is-active">Todas as recargas</a></li>
          }
        </ul>
        <ul>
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
  /** Grupos começam retraídos; só o grupo da página atual abre automaticamente. */
  protected readonly openSections = signal<Record<MenuSection, boolean>>({ investment: false, topup: false });
  private readonly currentSection = signal<MenuSection | null>(null);

  constructor() {
    this.syncSection(this.router.url);
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.syncSection(event.urlAfterRedirects);
        this.isMenuOpen.set(false);
        void this.session.refreshPendingApprovals();
        void this.session.refreshTopupQueue();
      });
  }

  protected toggleSection(section: MenuSection): void {
    this.openSections.update((open) => ({ ...open, [section]: !open[section] }));
  }

  protected isOnSection(section: MenuSection): boolean {
    return this.currentSection() === section;
  }

  private syncSection(url: string): void {
    const section = sectionOf(url);
    this.currentSection.set(section);
    if (section) {
      this.openSections.update((open) => ({ ...open, [section]: true }));
    }
  }

  protected async logout(): Promise<void> {
    await this.session.logout();
    await this.router.navigate(['/login']);
  }
}
