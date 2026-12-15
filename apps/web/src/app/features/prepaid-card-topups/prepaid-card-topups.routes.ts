import { Route } from '@angular/router';
import { topupStageGuard } from '../../core/auth/guards';

const SUFFIX = ' — Portal de Controladoria e Financeiro';

export const prepaidCardTopupsRoutes: Route[] = [
  {
    path: '',
    title: `Minhas recargas de cartão${SUFFIX}`,
    loadComponent: () => import('./pages/topup-list.page').then((m) => m.TopupListPage),
    data: { scope: 'mine' },
  },
  {
    path: 'fila',
    canActivate: [topupStageGuard],
    title: `Fila da minha área — Recarga de cartão${SUFFIX}`,
    loadComponent: () => import('./pages/topup-list.page').then((m) => m.TopupListPage),
    data: { scope: 'queue' },
  },
  {
    path: 'todas',
    canActivate: [topupStageGuard],
    title: `Todas as recargas de cartão${SUFFIX}`,
    loadComponent: () => import('./pages/topup-list.page').then((m) => m.TopupListPage),
    data: { scope: 'all' },
  },
  {
    path: 'nova',
    title: `Nova Solicitação de Recarga de Cartão Pré-pago${SUFFIX}`,
    loadComponent: () => import('./pages/topup-new.page').then((m) => m.TopupNewPage),
  },
  {
    path: ':id',
    title: `Solicitação de Recarga de Cartão Pré-pago${SUFFIX}`,
    loadComponent: () => import('./pages/topup-detail.page').then((m) => m.TopupDetailPage),
  },
];
