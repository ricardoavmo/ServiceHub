import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'cliente', pathMatch: 'full' },
  {
    path: 'acceso',
    loadComponent: () => import('./features/auth/auth-view').then((m) => m.AuthView),
  },
  {
    path: 'cliente',
    loadComponent: () => import('./features/client/client-catalog').then((m) => m.ClientCatalog),
  },
  {
    path: 'cliente/profesional/:id',
    loadComponent: () =>
      import('./features/client/professional-detail').then((m) => m.ProfessionalDetail),
  },
  {
    path: 'cliente/solicitudes',
    loadComponent: () => import('./features/client/client-contracts').then((m) => m.ClientContracts),
  },
  {
    path: 'cliente/favoritos',
    loadComponent: () => import('./features/client/client-favorites').then((m) => m.ClientFavorites),
  },
  {
    path: 'profesional',
    loadComponent: () => import('./features/pro/pro-dashboard').then((m) => m.ProDashboard),
  },
  {
    path: 'profesional/ejecucion/:id',
    loadComponent: () => import('./features/pro/pro-execution').then((m) => m.ProExecution),
  },
  {
    path: 'profesional/perfil',
    loadComponent: () =>
      import('./features/pro/pro-profile-editor').then((m) => m.ProProfileEditor),
  },
  {
    path: 'profesional/billetera',
    loadComponent: () => import('./features/pro/pro-wallet').then((m) => m.ProWallet),
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin-dashboard').then((m) => m.AdminDashboard),
  },
  {
    path: 'admin/validacion',
    loadComponent: () => import('./features/admin/admin-validation').then((m) => m.AdminValidation),
  },
  {
    path: 'admin/usuarios',
    loadComponent: () => import('./features/admin/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'admin/reportes',
    loadComponent: () => import('./features/admin/admin-reports').then((m) => m.AdminReports),
  },
  {
    path: 'admin/contratos',
    loadComponent: () => import('./features/admin/admin-contracts').then((m) => m.AdminContracts),
  },
  {
    path: 'admin/configuracion',
    loadComponent: () => import('./features/admin/admin-config').then((m) => m.AdminConfig),
  },
  { path: '**', redirectTo: 'cliente' },
];
