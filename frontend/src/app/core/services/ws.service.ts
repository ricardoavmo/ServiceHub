import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';

/** Cliente ligero STOMP sobre WebSocket nativo para suscribirse a chat y tracking en tiempo real. */
@Injectable({ providedIn: 'root' })
export class WsService {
  private readonly platformId = inject(PLATFORM_ID);
  private socket: WebSocket | null = null;
  private connected = false;
  private subCounter = 0;
  private readonly listeners = new Map<string, (body: unknown) => void>();
  private readonly pendingTopics: string[] = [];

  connect(): void {
    if (!isPlatformBrowser(this.platformId) || this.socket) return;
    try {
      this.socket = new WebSocket(environment.wsUrl);
      this.socket.onopen = () => {
        this.socket?.send('CONNECT\naccept-version:1.2\nheart-beat:10000,10000\n\n\0');
      };
      this.socket.onmessage = (event) => {
        const data = String(event.data);
        if (data.startsWith('CONNECTED')) {
          this.connected = true;
          while (this.pendingTopics.length > 0) {
            const topic = this.pendingTopics.shift();
            if (topic) this.sendSubscribe(topic);
          }
          return;
        }
        if (data.startsWith('MESSAGE')) {
          const destMatch = data.match(/destination:([^\n]+)/);
          const bodyIndex = data.indexOf('\n\n');
          if (destMatch && bodyIndex !== -1) {
            const dest = destMatch[1].trim();
            const rawBody = data.slice(bodyIndex + 2).replace(/\0/g, '').trim();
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
      };
    } catch {
      this.socket = null;
    }
  }

  subscribe(topic: string, callback: (body: unknown) => void): void {
    this.listeners.set(topic, callback);
    this.connect();
    if (this.connected) {
      this.sendSubscribe(topic);
    } else if (!this.pendingTopics.includes(topic)) {
      this.pendingTopics.push(topic);
    }
  }

  private sendSubscribe(topic: string): void {
    if (!this.socket || !this.connected) return;
    const id = `sub-${++this.subCounter}`;
    this.socket.send(`SUBSCRIBE\nid:${id}\ndestination:${topic}\n\n\0`);
  }
}
