import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { environment } from '../../../environments/environment';
import { TOKEN_STORAGE_KEY } from '../interceptors/auth.interceptor';

/** Cliente ligero STOMP sobre WebSocket nativo autenticado con JWT para suscribirse a chat y tracking en tiempo real. */
@Injectable({ providedIn: 'root' })
export class WsService {
  private readonly platformId = inject(PLATFORM_ID);
  private socket: WebSocket | null = null;
  private connected = false;
  private activeToken: string | null = null;
  private subCounter = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Map<string, (body: unknown) => void>();
  private readonly subscribedTopics = new Set<string>();
  private readonly subIds = new Map<string, string>();

  private getStoredToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
        ? localStorage.getItem(TOKEN_STORAGE_KEY)
        : null;
    } catch {
      return null;
    }
  }

  connect(): void {
    const token = this.getStoredToken();
    if (!isPlatformBrowser(this.platformId) || !token) return;

    if (this.socket) {
      if (this.activeToken === token) return;
      this.disconnect(false);
    }

    try {
      this.activeToken = token;
      this.socket = new WebSocket(environment.wsUrl);
      this.socket.onopen = () => {
        this.socket?.send(
          `CONNECT\naccept-version:1.2\nheart-beat:10000,10000\nAuthorization:Bearer ${token}\n\n\0`,
        );
      };
      this.socket.onmessage = (event) => {
        const data = String(event.data);
        if (data.startsWith('CONNECTED')) {
          this.connected = true;
          this.subscribedTopics.clear();
          this.subIds.clear();
          this.listeners.forEach((_cb, topic) => this.sendSubscribe(topic));
          return;
        }
        if (data.startsWith('MESSAGE')) {
          const destMatch = data.match(/destination:([^\r\n]+)/);
          const crlfIdx = data.indexOf('\r\n\r\n');
          const lfIdx = data.indexOf('\n\n');
          const bodyIndex = crlfIdx !== -1 ? crlfIdx + 4 : lfIdx !== -1 ? lfIdx + 2 : -1;
          if (destMatch && bodyIndex !== -1) {
            const dest = destMatch[1].trim();
            const rawBody = data.slice(bodyIndex).replace(/\0/g, '').trim();
            try {
              const parsed = JSON.parse(rawBody);
              this.listeners.get(dest)?.(parsed);
            } catch {
              // Ignorar frames no JSON
            }
          }
        }
      };
      this.socket.onclose = () => {
        this.connected = false;
        this.socket = null;
        this.activeToken = null;
        this.subscribedTopics.clear();
        this.subIds.clear();
        if (this.listeners.size > 0 && !!this.getStoredToken() && !this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 3000);
        }
      };
      this.socket.onerror = () => {
        this.socket?.close();
      };
    } catch {
      this.socket = null;
      this.activeToken = null;
    }
  }

  subscribe(topic: string, callback: (body: unknown) => void): void {
    this.listeners.set(topic, callback);
    this.connect();
    if (this.connected && !this.subscribedTopics.has(topic)) {
      this.sendSubscribe(topic);
    }
  }

  unsubscribe(topic: string): void {
    this.listeners.delete(topic);
    if (this.subscribedTopics.has(topic)) {
      this.subscribedTopics.delete(topic);
      const subId = this.subIds.get(topic);
      this.subIds.delete(topic);
      if (this.socket && this.connected && subId) {
        this.socket.send(`UNSUBSCRIBE\nid:${subId}\n\n\0`);
      }
    }
  }

  disconnect(clearListeners = false): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.activeToken = null;
    this.connected = false;
    this.subscribedTopics.clear();
    this.subIds.clear();
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.onerror = null;
      try {
        this.socket.close();
      } catch {
        // Ignorar errores al cerrar WebSocket
      }
      this.socket = null;
    }
    if (clearListeners) {
      this.listeners.clear();
    }
  }

  private sendSubscribe(topic: string): void {
    if (!this.socket || !this.connected || this.subscribedTopics.has(topic)) return;
    this.subscribedTopics.add(topic);
    const id = `sub-${++this.subCounter}`;
    this.subIds.set(topic, id);
    this.socket.send(`SUBSCRIBE\nid:${id}\ndestination:${topic}\n\n\0`);
  }
}
