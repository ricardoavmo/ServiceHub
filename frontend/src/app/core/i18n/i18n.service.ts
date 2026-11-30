import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { ApiService } from '../services/api.service';
import { EN_TRANSLATIONS } from './en';
import { ES_TRANSLATIONS } from './es';

export type SupportedLang = 'es' | 'en';

const LANG_STORAGE_KEY = 'servicehub_lang_v1';
const TOKEN_STORAGE_KEY = 'servicehub_jwt_token_v1';

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);
  private readonly api = inject(ApiService);

  readonly lang = signal<SupportedLang>('es');

  readonly dictionary = computed<Record<string, string>>(() =>
    this.lang() === 'en' ? EN_TRANSLATIONS : ES_TRANSLATIONS,
  );

  constructor() {
    const stored = this.readStoredLang();
    this.applyLanguageLocally(stored ?? 'es');
  }

  setLanguage(next: SupportedLang, persistRemote = true): void {
    const normalized: SupportedLang = next === 'en' ? 'en' : 'es';
    this.applyLanguageLocally(normalized);
    if (persistRemote && this.hasStoredAuthToken()) {
      this.api.updatePreferredLanguage(normalized).subscribe({
        error: () => {
          // Non-blocking in offline or demo sessions
        },
      });
    }
  }

  toggleLanguage(): void {
    this.setLanguage(this.lang() === 'es' ? 'en' : 'es', true);
  }

  hydrateFromProfile(preferredLanguage?: string | null): void {
    if (!preferredLanguage) return;
    const clean = preferredLanguage.trim().toLowerCase();
    if (clean === 'es' || clean === 'en') {
      this.applyLanguageLocally(clean);
    }
  }

  t(key: string, params?: Record<string, string | number>): string {
    const dict = this.dictionary();
    let template = dict[key] ?? ES_TRANSLATIONS[key] ?? key;
    if (params) {
      for (const [paramKey, val] of Object.entries(params)) {
        template = template.replaceAll(`{{${paramKey}}}`, String(val));
      }
    }
    return template;
  }

  private applyLanguageLocally(next: SupportedLang): void {
    this.lang.set(next);
    if (this.doc?.documentElement) {
      this.doc.documentElement.lang = next;
    }
    if (isPlatformBrowser(this.platformId)) {
      try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
          localStorage.setItem(LANG_STORAGE_KEY, next);
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  private readStoredLang(): SupportedLang | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
        const raw = localStorage.getItem(LANG_STORAGE_KEY);
        if (raw === 'es' || raw === 'en') return raw;
      }
    } catch {
      return null;
    }
    return null;
  }

  private hasStoredAuthToken(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      return (
        typeof localStorage !== 'undefined' &&
        typeof localStorage.getItem === 'function' &&
        !!localStorage.getItem(TOKEN_STORAGE_KEY)
      );
    } catch {
      return false;
    }
  }
}
