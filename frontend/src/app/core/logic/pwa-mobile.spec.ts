import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PwaService } from '../services/pwa.service';
import { PwaBanner } from '../../shared/pwa-banner/pwa-banner';

describe('PWA & Web Push Integration (Tarea 5)', () => {
  it('convierte claves públicas VAPID Base64URL y muestra banner offline reactivamente', () => {
    TestBed.configureTestingModule({
      imports: [PwaBanner],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const pwa = TestBed.inject(PwaService);
    const keyBytes = pwa.urlBase64ToUint8Array('BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFg');
    expect(keyBytes.length).toBeGreaterThan(20);

    const fixture = TestBed.createComponent(PwaBanner);
    pwa.isOnline.set(false);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Modo sin conexión activo');
  });

  it('vincula suscripción Web Push con POST /api/notificaciones/push-subscription', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const pwa = TestBed.inject(PwaService);
    const httpMock = TestBed.inject(HttpTestingController);

    const promise = pwa.enableWebPush();

    const prefReq = httpMock.expectOne((r) => r.url.endsWith('/notificaciones/preferencias'));
    prefReq.flush({ preferencias: [], vapidPublicKey: '' });

    await new Promise((resolve) => setTimeout(resolve, 10));

    const pushReq = httpMock.expectOne((r) => r.url.endsWith('/notificaciones/push-subscription'));
    expect(pushReq.request.method).toBe('POST');
    expect(pushReq.request.body.endpoint).toContain('https://');
    pushReq.flush({ id: 1, endpoint: pushReq.request.body.endpoint });

    const result = await promise;
    expect(result.ok).toBe(true);
    expect(pwa.pushSubscribed()).toBe(true);
  });
});
