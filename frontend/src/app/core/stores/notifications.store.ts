import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { AppNotification, UserRole } from '../models/servicehub.models';
import { ApiService } from '../services/api.service';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly api = inject(ApiService);

  readonly notifications = signal<AppNotification[]>([]);
  readonly toasts = signal<ToastMessage[]>([]);

  createRoleNotificationsComputed(activeRole: Signal<UserRole>) {
    return computed(() => {
      const role = activeRole();
      return this.notifications().filter((n) => n.targetRole === role);
    });
  }

  syncNotificationsFromBackend(role: UserRole, hasToken: boolean): void {
    if (!hasToken) return;
    this.api.getNotifications(role).subscribe({
      next: (list) => {
        const mapped: AppNotification[] = list.map((n) => ({
          id: String(n.id),
          targetRole: (n.targetRole as UserRole) || role,
          title: n.title,
          message: n.message,
          type: (n.type as AppNotification['type']) || 'sistema',
          read: !!n.read,
          createdAt: n.createdAt ? n.createdAt.slice(0, 16).replace('T', ' ') : 'Reciente',
          contractId: n.solicitud?.id ? String(n.solicitud.id) : undefined,
        }));
        this.notifications.update((prev) => {
          const others = prev.filter((item) => item.targetRole !== role);
          return [...mapped, ...others];
        });
      },
      error: noop,
    });
  }

  markNotificationsRead(role: UserRole, hasToken: boolean): void {
    this.notifications.update((list) =>
      list.map((n) => (n.targetRole === role ? { ...n, read: true } : n)),
    );
    if (hasToken) {
      this.api.markNotificationsRead(role).subscribe({ error: noop });
    }
  }

  dismissToast(id: string): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  pushToast(tone: ToastMessage['tone'], text: string): void {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.toasts.update((list) => [...list.slice(-2), { id, tone, text }]);
    setTimeout(() => this.dismissToast(id), 4200);
  }

  pushNotification(
    targetRole: UserRole,
    title: string,
    message: string,
    type: AppNotification['type'],
    contractId?: string,
  ): void {
    this.notifications.update((list) => [
      {
        id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetRole,
        title,
        message,
        type,
        contractId,
        read: false,
        createdAt: 'Ahora',
      },
      ...list,
    ]);
  }
}
