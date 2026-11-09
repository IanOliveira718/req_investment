import { Route } from '@angular/router';
import { adminGuard } from '../../core/auth/guards';

export const requestsRoutes: Route[] = [
  {
    path: '',
    title: 'Minhas solicitações — Requisição de Investimento',
    loadComponent: () => import('./pages/request-list.page').then((m) => m.RequestListPage),
    data: { scope: 'mine' },
  },
  {
    path: 'todas',
    canActivate: [adminGuard],
    title: 'Todas as solicitações — Requisição de Investimento',
    loadComponent: () => import('./pages/request-list.page').then((m) => m.RequestListPage),
    data: { scope: 'all' },
  },
  {
    path: 'nova',
    title: 'Nova solicitação — Requisição de Investimento',
    loadComponent: () => import('./pages/new-request.page').then((m) => m.NewRequestPage),
  },
  {
    path: ':id',
    title: 'Solicitação — Requisição de Investimento',
    loadComponent: () => import('./pages/request-detail.page').then((m) => m.RequestDetailPage),
  },
];
