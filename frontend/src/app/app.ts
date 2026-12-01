import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../environments/environment';
import { I18nService } from './core/i18n/i18n.service';
import { TranslatePipe } from './core/i18n/translate.pipe';
import { ServiceHubStore } from './core/services/servicehub-store';
import { AppIcon } from './shared/icon/icon';
import { OnboardingTour } from './shared/onboarding-tour/onboarding-tour';
import { PwaBanner } from './shared/pwa-banner/pwa-banner';

interface NavLinkItem {
  label: string;
  route: string;
  icon: string;
  exact?: boolean;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppIcon, OnboardingTour, PwaBanner, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly store = inject(ServiceHubStore);
  readonly i18n = inject(I18nService);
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
    const backendOrigin = environment.apiUrl.replace(/\/api\/?$/, '');
    return `${backendOrigin}${raw.startsWith('/') ? '' : '/'}${raw}`;
  });

  readonly navLinks = computed<NavLinkItem[]>(() => {
    this.i18n.lang();
    if (!this.store.isAuthenticated()) {
      return [
        { label: this.i18n.t('nav.catalog'), route: '/cliente', icon: 'search', exact: true },
        { label: this.i18n.t('nav.access'), route: '/acceso', icon: 'user' },
      ];
    }
    switch (this.store.activeRole()) {
      case 'cliente':
        return [
          { label: this.i18n.t('nav.catalog'), route: '/cliente', icon: 'search', exact: true },
          { label: this.i18n.t('nav.requests'), route: '/cliente/solicitudes', icon: 'navigation' },
          { label: this.i18n.t('nav.favorites'), route: '/cliente/favoritos', icon: 'heart' },
          { label: this.i18n.t('nav.myProfile'), route: '/cliente/perfil', icon: 'user' },
        ];
      case 'profesional': {
        const activeJob = this.store
          .proContracts()
          .find((c) => ['aceptada', 'en_camino', 'en_ejecucion'].includes(c.status));
        return [
          { label: this.i18n.t('nav.proPanel'), route: '/profesional', icon: 'briefcase', exact: true },
          {
            label: this.i18n.t('nav.execution'),
            route: `/profesional/ejecucion/${activeJob?.id ?? 'sin-servicio'}`,
            icon: 'navigation',
          },
          { label: this.i18n.t('nav.profile'), route: '/profesional/perfil', icon: 'user' },
          { label: this.i18n.t('nav.wallet'), route: '/profesional/billetera', icon: 'wallet' },
        ];
      }
      case 'admin':
        return [
          { label: this.i18n.t('nav.summary'), route: '/admin', icon: 'bar-chart', exact: true },
          { label: this.i18n.t('nav.validation'), route: '/admin/validacion', icon: 'shield-check' },
          { label: this.i18n.t('nav.users'), route: '/admin/usuarios', icon: 'users' },
          { label: this.i18n.t('nav.reports'), route: '/admin/reportes', icon: 'shield-alert' },
          { label: this.i18n.t('nav.contracts'), route: '/admin/contratos', icon: 'file-text' },
          { label: this.i18n.t('nav.config'), route: '/admin/configuracion', icon: 'settings' },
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
