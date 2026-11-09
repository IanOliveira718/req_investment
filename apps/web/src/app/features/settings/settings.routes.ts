import { Route } from '@angular/router';
import { adminGuard } from '../../core/auth/guards';

export const settingsRoutes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./pages/settings-layout.page').then((m) => m.SettingsLayoutPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'perfil' },
      {
        path: 'perfil',
        title: 'Meu perfil — Configurações',
        loadComponent: () => import('./pages/profile.page').then((m) => m.ProfilePage),
      },
      {
        path: 'usuarios',
        canActivate: [adminGuard],
        title: 'Usuários — Configurações',
        loadComponent: () => import('./pages/users.page').then((m) => m.UsersPage),
      },
      {
        path: 'areas',
        canActivate: [adminGuard],
        title: 'Áreas — Configurações',
        loadComponent: () => import('./pages/areas.page').then((m) => m.AreasPage),
      },
      {
        path: 'cadastros',
        canActivate: [adminGuard],
        title: 'Diretorias e centros de custo — Configurações',
        loadComponent: () => import('./pages/organization.page').then((m) => m.OrganizationPage),
      },
      {
        path: 'listas',
        canActivate: [adminGuard],
        title: 'Listas do formulário — Configurações',
        loadComponent: () => import('./pages/lookups.page').then((m) => m.LookupsPage),
      },
      {
        path: 'auditoria',
        canActivate: [adminGuard],
        title: 'Auditoria — Configurações',
        loadComponent: () => import('./pages/audit.page').then((m) => m.AuditPage),
      },
    ],
  },
];
