import { Injectable, inject, signal } from '@angular/core';
import { ChatMessage, UserRole } from '../models/servicehub.models';
import { ApiService } from '../services/api.service';
import { WsService } from '../services/ws.service';
import { AuthStore } from './auth.store';
import { CatalogStore } from './catalog.store';
import { NotificationsStore } from './notifications.store';

const noop = (): void => undefined;

@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly api = inject(ApiService);
  private readonly ws = inject(WsService);
  private readonly auth = inject(AuthStore);
  private readonly catalog = inject(CatalogStore);
  private readonly notifications = inject(NotificationsStore);

  readonly chats = signal<ChatMessage[]>([]);

  loadChatMessages(contractId: string): void {
    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId === null) return;
    this.api.getChatMessages(numericId).subscribe({
      next: (list) => {
        const mapped: ChatMessage[] = list.map((m) => ({
          id: String(m.id),
          contractId,
          senderRole: (m.senderRole as UserRole) || 'cliente',
          senderName: m.senderName,
          text: m.text,
          timestamp: m.timestamp ? m.timestamp.slice(11, 16) : 'Reciente',
        }));
        this.chats.update((prev) => {
          const others = prev.filter((msg) => msg.contractId !== contractId);
          return [...others, ...mapped];
        });
      },
      error: noop,
    });
  }

  subscribeContractChat(contractId: string): void {
    this.ws.subscribe(`/topic/contratos/${contractId}/chat`, (msg: unknown) => {
      const m = msg as {
        id?: number;
        senderRole: UserRole;
        senderName: string;
        text: string;
        timestamp?: string;
      };
      const msgId = String(m.id ?? Date.now());
      this.chats.update((prev) => {
        if (prev.some((existing) => existing.id === msgId)) return prev;
        return [
          ...prev,
          {
            id: msgId,
            contractId,
            senderRole: m.senderRole,
            senderName: m.senderName,
            text: m.text,
            timestamp: m.timestamp ? m.timestamp.slice(11, 16) : 'Ahora',
          },
        ];
      });
    });
  }

  sendChatMessage(contractId: string, text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    const role = this.auth.activeRole();
    const senderName =
      role === 'cliente'
        ? (this.catalog.activeClient()?.name ?? this.auth.currentUserName())
        : role === 'profesional'
          ? (this.catalog.activePro()?.name ?? this.auth.currentUserName())
          : 'Mediación ServiceHub';

    const numericId = this.auth.hasBackendAuth(contractId);
    if (numericId !== null) {
      this.api
        .sendChatMessage(numericId, { senderRole: role, senderName, text: trimmed })
        .subscribe({
          next: (saved) => {
            const msgId = String(saved.id);
            this.chats.update((prev) => {
              if (prev.some((m) => m.id === msgId)) return prev;
              return [
                ...prev,
                {
                  id: msgId,
                  contractId,
                  senderRole: role,
                  senderName: saved.senderName || senderName,
                  text: saved.text || trimmed,
                  timestamp: saved.timestamp ? saved.timestamp.slice(11, 16) : 'Ahora',
                },
              ];
            });
          },
          error: () => {
            this.notifications.pushToast('error', 'No se pudo enviar el mensaje.');
          },
        });
      return;
    }

    this.chats.update((list) => [
      ...list,
      {
        id: `msg-${Date.now()}`,
        contractId,
        senderRole: role,
        senderName,
        text: trimmed,
        timestamp: 'Ahora',
      },
    ]);
  }
}
