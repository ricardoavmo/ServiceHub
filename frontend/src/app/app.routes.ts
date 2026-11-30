import { Routes } from '@angular/router';
import {
  authRedirectGuard,
  roleGuard,
} from './core/guards/role.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'acceso', pathMatch: 'full' },
  {
    path: 'acceso',
    canActivate: [authRedirectGuard],
    loadComponent: () => import('./features/auth/auth-view').then((m) => m.AuthView),
  },
  {
    path: 'restablecer',
    loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPasswordView),
  },
  {
    path: 'cliente',
    canActivate: [roleGuard(['cliente'])],
    loadComponent: () => import('./features/client/client-catalog').then((m) => m.ClientCatalog),
  },
  {
    path: 'cliente/profesional/:id',
    canActivate: [roleGuard(['cliente'])],
    loadComponent: () =>
      import('./features/client/professional-detail').then((m) => m.ProfessionalDetail),
  },
  {
    path: 'cliente/solicitudes',
    canActivate: [roleGuard(['cliente'])],
    loadComponent: () => import('./features/client/client-contracts').then((m) => m.ClientContracts),
  },
  {
    path: 'cliente/favoritos',
    canActivate: [roleGuard(['cliente'])],
    loadComponent: () => import('./features/client/client-favorites').then((m) => m.ClientFavorites),
  },
  {
    path: 'cliente/perfil',
    canActivate: [roleGuard(['cliente'])],
    loadComponent: () => import('./features/client/client-profile').then((m) => m.ClientProfileView),
  },
  {
    path: 'profesional',
    canActivate: [roleGuard(['profesional'])],
    loadComponent: () => import('./features/pro/pro-dashboard').then((m) => m.ProDashboard),
  },
  {
    path: 'profesional/ejecucion/:id',
    canActivate: [roleGuard(['profesional'])],
    loadComponent: () => import('./features/pro/pro-execution').then((m) => m.ProExecution),
  },
  {
    path: 'profesional/perfil',
    canActivate: [roleGuard(['profesional'])],
    loadComponent: () =>
      import('./features/pro/pro-profile-editor').then((m) => m.ProProfileEditor),
  },
  {
    path: 'profesional/billetera',
    canActivate: [roleGuard(['profesional'])],
    loadComponent: () => import('./features/pro/pro-wallet').then((m) => m.ProWallet),
  },
  {
    path: 'admin',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-dashboard').then((m) => m.AdminDashboard),
  },
  {
    path: 'admin/validacion',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-validation').then((m) => m.AdminValidation),
  },
  {
    path: 'admin/usuarios',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'admin/reportes',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-reports').then((m) => m.AdminReports),
  },
  {
    path: 'admin/contratos',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-contracts').then((m) => m.AdminContracts),
  },
  {
    path: 'admin/configuracion',
    canActivate: [roleGuard(['admin'])],
    loadComponent: () => import('./features/admin/admin-config').then((m) => m.AdminConfig),
  },
  { path: '**', redirectTo: 'acceso' },
];
