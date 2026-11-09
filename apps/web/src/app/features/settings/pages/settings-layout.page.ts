import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionStore } from '../../../core/auth/session.store';

@Component({
  selector: 'app-settings-layout-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <h1>Configurações</h1>
        @if (session.me()?.adminRole === 'VIEWER') {
          <p>Você tem acesso administrativo somente para visualização.</p>
        }
      </div>
    </header>
    <nav class="tabs" aria-label="Seções de configuração">
      <a routerLink="perfil" routerLinkActive="is-active">Meu perfil</a>
      @if (session.isAdmin()) {
        <a routerLink="usuarios" routerLinkActive="is-active">Usuários</a>
        <a routerLink="areas" routerLinkActive="is-active">Áreas e responsáveis</a>
        <a routerLink="cadastros" routerLinkActive="is-active">Diretorias e centros de custo</a>
        <a routerLink="listas" routerLinkActive="is-active">Listas do formulário</a>
        <a routerLink="auditoria" routerLinkActive="is-active">Auditoria</a>
      }
    </nav>
    <router-outlet />
  `,
})
export class SettingsLayoutPage {
  protected readonly session = inject(SessionStore);
}
