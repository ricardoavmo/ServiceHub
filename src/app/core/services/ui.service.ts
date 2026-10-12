import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';

@Injectable({ providedIn: 'root' })
export class UiService {
  readonly search = signal<string>('');
  readonly sidebarCollapsed = signal<boolean>(false);
  readonly mobileMenuOpen = signal<boolean>(false);

  readonly toast = signal<{ title: string; message: string; kind: ToastKind } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  showToast(title: string, message: string, kind: ToastKind = 'success'): void {
    this.toast.set({ title, message, kind });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }

  hideToast(): void {
    this.toast.set(null);
  }
}
