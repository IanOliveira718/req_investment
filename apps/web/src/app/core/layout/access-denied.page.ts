import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-access-denied-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card empty-state">
      <h1>Acesso negado</h1>
      <p>Você não tem permissão para acessar esta página. Se precisar de acesso, fale com um administrador.</p>
      <a routerLink="/" class="btn btn--primary">Voltar ao início</a>
    </section>
  `,
})
export class AccessDeniedPage {}
