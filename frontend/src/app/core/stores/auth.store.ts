import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { TOKEN_STORAGE_KEY } from '../interceptors/auth.interceptor';
import { UserRole } from '../models/servicehub.models';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  readonly platformId = inject(PLATFORM_ID);

  private resolveSessionReady: (() => void) | null = null;
  private readonly sessionReadyPromise = new Promise<void>((resolve) => {
    this.resolveSessionReady = resolve;
  });

  readonly activeRole = signal<UserRole>('cliente');
  readonly activeClientId = signal<string>('');
  readonly activeProId = signal<string>('');
  readonly isAuthenticated = signal<boolean>(false);
  readonly currentUserName = signal<string>('Invitado');
  readonly onboardingActive = signal<boolean>(false);
  readonly onboardingRole = signal<'cliente' | 'profesional'>('cliente');
  readonly onboardingStep = signal<number>(0);

  ensureSessionReady(): Promise<void> {
    return this.sessionReadyPromise;
  }

  markSessionReady(): void {
    this.resolveSessionReady?.();
  }

  isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  getHomeRouteForRole(role: UserRole = this.activeRole()): string {
    if (!this.isAuthenticated()) return '/acceso';
    switch (role) {
      case 'profesional':
        return '/profesional';
      case 'admin':
        return '/admin';
      case 'cliente':
      default:
        return '/cliente';
    }
  }

  startOnboarding(role: 'cliente' | 'profesional'): void {
    this.onboardingRole.set(role);
    this.onboardingStep.set(0);
    this.onboardingActive.set(true);
  }

  closeOnboarding(): void {
    this.onboardingActive.set(false);
    this.onboardingStep.set(0);
  }

  setOnboardingStep(step: number): void {
    this.onboardingStep.set(Math.max(0, step));
  }

  getStoredToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        ? localStorage.getItem(TOKEN_STORAGE_KEY)
        : null;
    } catch {
      return null;
    }
  }

  setStoredToken(token: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  clearStoredToken(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }

  hasBackendAuth(entityId: string): number | null {
    const numericId = Number(entityId);
    if (Number.isFinite(numericId) && numericId > 0 && !!this.getStoredToken()) {
      return numericId;
    }
    return null;
  }
}
