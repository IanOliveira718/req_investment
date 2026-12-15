import { Route } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/guards';

/** Todas as rotas são lazy (loadComponent / loadChildren). */
export const appRoutes: Route[] = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Entrar — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'esqueci-senha',
    title: 'Recuperar senha — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./features/auth/pages/forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'definir-senha',
    title: 'Definir senha — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./features/auth/pages/set-password.page').then((m) => m.SetPasswordPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/layout/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Início — Portal de Controladoria e Financeiro',
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
      },
      {
        path: 'solicitacoes',
        loadChildren: () => import('./features/requests/requests.routes').then((m) => m.requestsRoutes),
      },
      {
        path: 'recargas-cartao',
        loadChildren: () =>
          import('./features/prepaid-card-topups/prepaid-card-topups.routes').then((m) => m.prepaidCardTopupsRoutes),
      },
      {
        path: 'aprovacoes',
        title: 'Aprovações pendentes — Portal de Controladoria e Financeiro',
        loadComponent: () => import('./features/approvals/pages/approvals.page').then((m) => m.ApprovalsPage),
      },
      {
        path: 'configuracoes',
        loadChildren: () => import('./features/settings/settings.routes').then((m) => m.settingsRoutes),
      },
      {
        path: 'acesso-negado',
        title: 'Acesso negado — Portal de Controladoria e Financeiro',
        loadComponent: () => import('./core/layout/access-denied.page').then((m) => m.AccessDeniedPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

