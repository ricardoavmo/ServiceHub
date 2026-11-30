import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { App } from '../../app';
import { NegotiationPanel } from '../../shared/negotiation-panel/negotiation-panel';
import { ContractNegotiationState, ServiceContract } from '../models/servicehub.models';
import { ServiceHubStore } from '../services/servicehub-store';
import { I18nService } from './i18n.service';

describe('Idioma (ES/EN) y Accesibilidad WCAG 2.1 AA (Tarea 6)', () => {
  it('cambia entre Español e Inglés, sincroniza <html lang> e interpola parámetros', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('es', false);
    expect(i18n.lang()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(i18n.t('catalog.myRequestsBtn', { count: 4 })).toBe('Mis solicitudes (4)');

    i18n.setLanguage('en', false);
    expect(i18n.lang()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(i18n.t('catalog.myRequestsBtn', { count: 4 })).toBe('My requests (4)');
  });

  it('expone enlace saltar al contenido, región aria-live en toasts y traducción viva en barra superior', () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(ServiceHubStore);
    const i18n = TestBed.inject(I18nService);
    const httpMock = TestBed.inject(HttpTestingController);

    // Drenar llamadas iniciales de catálogo/configuración del store
    httpMock.match(() => true);

    i18n.setLanguage('es', false);
    store.loginDemo('cliente', 'valeria@correo.pe');

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    // 1. Skip-to-content link + main#main-content
    const skipLink = host.querySelector('a.skip-to-content') as HTMLAnchorElement | null;
    expect(skipLink).not.toBeNull();
    expect(skipLink?.getAttribute('href')).toBe('#main-content');
    expect(skipLink?.textContent?.trim()).toBe('Saltar al contenido principal');
    expect(host.querySelector('main#main-content')).not.toBeNull();

    // 2. Región aria-live para toasts
    const liveRegion = host.querySelector('[data-testid="toast-live-region"]');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');

    // 3. Cambio de idioma en caliente mediante el botón ES/EN
    const langBtn = host.querySelector('[data-testid="lang-switcher"]') as HTMLButtonElement;
    expect(langBtn).not.toBeNull();
    expect(host.textContent).toContain('Catálogo');

    langBtn.click();
    fixture.detectChanges();

    expect(i18n.lang()).toBe('en');
    expect(skipLink?.textContent?.trim()).toBe('Skip to main content');
    expect(host.textContent).toContain('Catalog');
    expect(host.textContent).toContain('Requests');
  });

  it('atrapa foco (cdkTrapFocus), soporta tecla Escape y traduce el modal de confirmación de precio', () => {
    TestBed.configureTestingModule({
      imports: [NegotiationPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const i18n = TestBed.inject(I18nService);
    const httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(() => true);

    i18n.setLanguage('en', false);

    const mockContract: ServiceContract = {
      id: '901',
      code: 'SH-901',
      clientId: '1',
      clientName: 'Valeria Mendoza',
      proId: '2',
      proName: 'Carlos Quispe',
      proSpecialty: 'Electricidad',
      proAvatarUrl: '',
      title: 'Revisión de tablero',
      description: 'Tablero principal',
      district: 'Miraflores',
      address: 'Av. Larco 500',
      clientLocation: { lat: -12.12, lng: -77.03 },
      proCurrentLocation: { lat: -12.11, lng: -77.02 },
      routeProgress: 0,
      etaMinutes: 15,
      scheduledDate: '2026-12-10',
      scheduledTime: '10:00',
      urgency: 'normal',
      proposedBudget: 150,
      agreedAmount: 0,
      extraAdjustmentAmount: 0,
      extraAdjustmentApproved: false,
      commissionRate: 0.1,
      status: 'negociacion',
      verificationCode: '1234',
      problemPhotos: [],
      beforePhotos: [],
      afterPhotos: [],
      checklist: [],
      materials: [],
      executionNotes: '',
      negotiationHistory: [],
      timeline: [],
      createdAt: '2026-12-01T10:00:00',
    };

    const initialNegState: ContractNegotiationState = {
      solicitudId: 901,
      estadoContrato: 'NEGOCIACION',
      turnoDe: 'cliente',
      maxContraofertasPorParte: 3,
      vigenciaOfertaMinutos: 60,
      minPresupuesto: 30,
      maxPresupuesto: 50000,
      commissionPercent: 10,
      rondasUsadasCliente: 0,
      rondasRestantesCliente: 3,
      rondasUsadasProfesional: 1,
      rondasRestantesProfesional: 2,
      ofertaVigente: {
        id: '55',
        byRole: 'profesional',
        byName: 'Carlos Quispe',
        amount: 180,
        comment: 'Incluye cableado',
        createdAt: '2026-12-01T10:05:00',
        estado: 'PENDIENTE',
        ronda: 1,
      },
      historial: [],
    };

    const fixture = TestBed.createComponent(NegotiationPanel);
    fixture.componentRef.setInput('contract', mockContract);
    fixture.componentRef.setInput('viewerRole', 'cliente');
    fixture.componentRef.setInput('initialState', initialNegState);
    fixture.detectChanges();

    // Drenar petición GET /negociacion
    httpMock.match(() => true);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Bilateral price negotiation');

    // Abrir modal de confirmación final
    const openBtn = host.querySelector('[data-testid="btn-open-accept-confirm"]') as HTMLButtonElement;
    expect(openBtn).not.toBeNull();
    openBtn.click();
    fixture.detectChanges();

    const dialog = host.querySelector('[data-testid="accept-confirmation-dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.textContent).toContain('Final price confirmation');
    expect(dialog.textContent).toContain('By accepting, both parties are committed to this price.');
    // CdkTrapFocus crea anclas tabindex="0" alrededor del diálogo
    expect(host.querySelectorAll('.cdk-focus-trap-anchor').length).toBeGreaterThanOrEqual(2);

    // Cerrar con tecla Escape
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="accept-confirmation-dialog"]')).toBeNull();

    // Restaurar español por defecto
    i18n.setLanguage('es', false);
  });
});
