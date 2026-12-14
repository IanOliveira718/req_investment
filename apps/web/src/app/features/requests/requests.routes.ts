import { Route } from '@angular/router';
import { adminGuard } from '../../core/auth/guards';

export const requestsRoutes: Route[] = [
  {
    path: '',
    title: 'Minhas solicitações — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./pages/request-list.page').then((m) => m.RequestListPage),
    data: { scope: 'mine' },
  },
  {
    path: 'todas',
    canActivate: [adminGuard],
    title: 'Todas as solicitações — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./pages/request-list.page').then((m) => m.RequestListPage),
    data: { scope: 'all' },
  },
  {
    path: 'nova',
    title: 'Nova Requisição de Investimento — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./pages/new-request.page').then((m) => m.NewRequestPage),
  },
  {
    path: ':id',
    title: 'Requisição de Investimento — Portal de Controladoria e Financeiro',
    loadComponent: () => import('./pages/request-detail.page').then((m) => m.RequestDetailPage),
  },
];
