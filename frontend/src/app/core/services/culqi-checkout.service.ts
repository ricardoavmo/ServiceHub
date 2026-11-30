import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';

export interface CulqiTokenResult {
  token: string;
  idempotencyKey: string;
  provider: 'CULQI';
}

declare global {
  interface Window {
    Culqi?: {
      publicKey: string;
      settings: (cfg: Record<string, unknown>) => void;
      options: (cfg: Record<string, unknown>) => void;
      open: () => void;
      token?: { id?: string };
      error?: { user_message?: string };
    };
    culqi?: () => void;
  }
}

/**
 * Servicio de tokenización de pagos en el navegador con Culqi v4 SDK.
 * El número de tarjeta / CVV NUNCA se envía ni guarda en el backend de ServiceHub:
 * solo se envía el token efímero (tok_... o yape_...) y una clave de idempotencia.
 */
@Injectable({ providedIn: 'root' })
export class CulqiCheckoutService {
  private readonly platformId = inject(PLATFORM_ID);
  private sdkLoaded = false;

  async tokenizeInBrowser(params: {
    contractId: string;
    amountSoles: number;
    paymentMethod: 'Yape / Plin' | 'Tarjeta' | 'Efectivo';
    customerEmail: string;
  }): Promise<CulqiTokenResult> {
    const idempotencyKey = `sh-pay-${params.contractId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (params.paymentMethod === 'Efectivo') {
      return {
        token: `tok_cash_${params.contractId}`,
        idempotencyKey,
        provider: 'CULQI',
      };
    }

    // Si hay clave pública Culqi configurada en el entorno y estamos en navegador, usar Culqi.js v4
    if (isPlatformBrowser(this.platformId) && environment.culqiPublicKey) {
      await this.loadCulqiSdk();
      return this.openCulqiCheckoutModal(params, idempotencyKey);
    }

    // Modo sandbox local: genera token efímero en el navegador sin enviar datos sensibles de tarjeta
    const prefix = params.paymentMethod === 'Yape / Plin' ? 'yape_test_' : 'tok_test_';
    const randomPart = Math.random().toString(36).slice(2, 14);
    return {
      token: `${prefix}${randomPart}`,
      idempotencyKey,
      provider: 'CULQI',
    };
  }

  private loadCulqiSdk(): Promise<void> {
    if (this.sdkLoaded || (typeof window !== 'undefined' && window.Culqi)) {
      this.sdkLoaded = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.culqi.com/js/v4';
      script.async = true;
      script.onload = () => {
        this.sdkLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error('No se pudo cargar el SDK de Culqi.'));
      document.head.appendChild(script);
    });
  }

  private openCulqiCheckoutModal(
    params: { contractId: string; amountSoles: number; customerEmail: string },
    idempotencyKey: string,
  ): Promise<CulqiTokenResult> {
    return new Promise((resolve, reject) => {
      const culqi = window.Culqi;
      if (!culqi) {
        reject(new Error('Culqi SDK no disponible.'));
        return;
      }
      culqi.publicKey = environment.culqiPublicKey;
      culqi.settings({
        title: 'ServiceHub',
        currency: 'PEN',
        amount: Math.round(params.amountSoles * 100),
      });
      culqi.options({
        lang: 'es',
        paymentMethods: { tarjeta: true, yape: true },
      });
      window.culqi = () => {
        if (culqi.token?.id) {
          resolve({ token: culqi.token.id, idempotencyKey, provider: 'CULQI' });
        } else {
          reject(new Error(culqi.error?.user_message || 'No se pudo tokenizar el pago en Culqi.'));
        }
      };
      culqi.open();
    });
  }
}
