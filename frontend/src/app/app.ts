import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { UserRole } from './core/models/servicehub.models';
import { ServiceHubStore } from './core/services/servicehub-store';
import { AppIcon } from './shared/icon/icon';

interface NavLinkItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppIcon],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly store = inject(ServiceHubStore);
  private readonly router = inject(Router);

  readonly showNotifications = signal(false);

  readonly navLinks = computed<NavLinkItem[]>(() => {
    switch (this.store.activeRole()) {
      case 'cliente':
        return [
          { label: 'Catálogo', route: '/cliente', icon: 'search', exact: true },
          { label: 'Solicitudes', route: '/cliente/solicitudes', icon: 'navigation' },
          { label: 'Favoritos', route: '/cliente/favoritos', icon: 'heart' },
          { label: 'Acceso', route: '/acceso', icon: 'user' },
        ];
      case 'profesional':
        return [
          { label: 'Panel', route: '/profesional', icon: 'briefcase', exact: true },
          {
            label: 'Ejecución',
            route: `/profesional/ejecucion/${this.store.proContracts()[0]?.id ?? 'con-1'}`,
            icon: 'navigation',
          },
          { label: 'Perfil', route: '/profesional/perfil', icon: 'user' },
          { label: 'Billetera', route: '/profesional/billetera', icon: 'wallet' },
        ];
      case 'admin':
        return [
          { label: 'Resumen', route: '/admin', icon: 'bar-chart', exact: true },
          { label: 'Validación', route: '/admin/validacion', icon: 'shield-check' },
          { label: 'Usuarios', route: '/admin/usuarios', icon: 'users' },
          { label: 'Reportes', route: '/admin/reportes', icon: 'shield-alert' },
          { label: 'Contratos', route: '/admin/contratos', icon: 'file-text' },
          { label: 'Config', route: '/admin/configuracion', icon: 'settings' },
        ];
    }
  });

  switchRoleAndNavigate(role: UserRole): void {
    this.store.switchRole(role);
    this.showNotifications.set(false);
    const target =
      role === 'cliente' ? '/cliente' : role === 'profesional' ? '/profesional' : '/admin';
    this.router.navigateByUrl(target);
  }

  toggleNotifications(): void {
    const next = !this.showNotifications();
    this.showNotifications.set(next);
    if (next) {
      this.store.markNotificationsRead();
    }
  }
}
