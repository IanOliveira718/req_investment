import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from './session.store';

/** Guards são apenas UX: a autorização real acontece no backend. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const me = await session.ensureLoaded();
  return me ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const guestGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const me = await session.ensureLoaded();
  return me ? router.createUrlTree(['/']) : true;
};

export const adminGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  await session.ensureLoaded();
  return session.isAdmin() ? true : router.createUrlTree(['/acesso-negado']);
};

/** Fila e listagem geral da Recarga de Cartão: membros de Contábil, Fiscal, Financeiro ou administradores. */
export const topupStageGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  await session.ensureLoaded();
  return session.isTopupStageMember() || session.isAdmin() ? true : router.createUrlTree(['/acesso-negado']);
};
