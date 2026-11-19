import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/servicehub.models';
import { ServiceHubStore } from '../services/servicehub-store';

/**
 * Guard estricto por rol: exige autenticación JWT válida y que el rol del usuario
 * pertenezca a `allowedRoles`. Si intenta entrar por URL a otra sección, lo redirige
 * automáticamente a la ruta principal de su propio rol.
 */
export function roleGuard(allowedRoles: UserRole[]): CanActivateFn {
  return async () => {
    const store = inject(ServiceHubStore);
    const router = inject(Router);

    await store.ensureSessionReady();

    if (!store.isAuthenticated()) {
      return router.createUrlTree(['/acceso']);
    }

    const currentRole = store.activeRole();
    if (!allowedRoles.includes(currentRole)) {
      store.pushToast('error', 'No tienes permiso para acceder a esta sección.');
      return router.createUrlTree([store.getHomeRouteForRole(currentRole)]);
    }

    return true;
  };
}

/**
 * Guard para el catálogo público de clientes: permite visitantes sin sesión o usuarios
 * con rol `cliente`, pero bloquea a técnicos y administradores para que permanezcan en su panel.
 */
export const guestOrClientCatalogGuard: CanActivateFn = async () => {
  const store = inject(ServiceHubStore);
  const router = inject(Router);

  await store.ensureSessionReady();

  if (store.isAuthenticated() && store.activeRole() !== 'cliente') {
    return router.createUrlTree([store.getHomeRouteForRole(store.activeRole())]);
  }

  return true;
};

/**
 * Guard para la pantalla de acceso: si el usuario ya inició sesión, lo envía a su panel.
 */
export const authRedirectGuard: CanActivateFn = async () => {
  const store = inject(ServiceHubStore);
  const router = inject(Router);

  await store.ensureSessionReady();

  if (store.isAuthenticated()) {
    return router.createUrlTree([store.getHomeRouteForRole(store.activeRole())]);
  }

  return true;
};
