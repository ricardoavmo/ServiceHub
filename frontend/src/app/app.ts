import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ServiceHubStore } from './core/services/servicehub-store';
import { AppIcon } from './shared/icon/icon';
import { OnboardingTour } from './shared/onboarding-tour/onboarding-tour';

interface NavLinkItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppIcon, OnboardingTour],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly store = inject(ServiceHubStore);
  private readonly router = inject(Router);

  readonly showNotifications = signal(false);

  readonly userInitials = computed(() => {
    const parts = this.store.currentUserName().trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'SH';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  });

  readonly userAvatarUrl = computed(() => {
    const raw =
      this.store.activeRole() === 'profesional'
        ? this.store.activePro()?.avatarUrl
        : this.store.activeRole() === 'cliente'
          ? this.store.activeClient()?.avatarUrl
          : null;
    if (!raw) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/assets/')) {
      return raw;
    }
    return `http://localhost:8080${raw.startsWith('/') ? '' : '/'}${raw}`;
  });

  readonly navLinks = computed<NavLinkItem[]>(() => {
    if (!this.store.isAuthenticated()) {
      return [
        { label: 'Catálogo', route: '/cliente', icon: 'search', exact: true },
        { label: 'Acceso', route: '/acceso', icon: 'user' },
      ];
    }
    switch (this.store.activeRole()) {
      case 'cliente':
        return [
          { label: 'Catálogo', route: '/cliente', icon: 'search', exact: true },
          { label: 'Solicitudes', route: '/cliente/solicitudes', icon: 'navigation' },
          { label: 'Favoritos', route: '/cliente/favoritos', icon: 'heart' },
          { label: 'Mi perfil', route: '/cliente/perfil', icon: 'user' },
        ];
      case 'profesional': {
        const activeJob = this.store
          .proContracts()
          .find((c) => ['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status));
        return [
          { label: 'Panel', route: '/profesional', icon: 'briefcase', exact: true },
          {
            label: 'Ejecución',
            route: `/profesional/ejecucion/${activeJob?.id ?? 'sin-servicio'}`,
            icon: 'navigation',
          },
          { label: 'Perfil', route: '/profesional/perfil', icon: 'user' },
          { label: 'Billetera', route: '/profesional/billetera', icon: 'wallet' },
        ];
      }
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

  logout(): void {
    this.showNotifications.set(false);
    this.store.logout();
    this.router.navigateByUrl('/acceso');
  }

  toggleNotifications(): void {
    const next = !this.showNotifications();
    this.showNotifications.set(next);
    if (next) {
      this.store.markNotificationsRead();
    }
  }

  openGuide(): void {
    const role = this.store.activeRole();
    if (role === 'cliente' || role === 'profesional') {
      this.store.startOnboarding(role);
    }
  }
}
