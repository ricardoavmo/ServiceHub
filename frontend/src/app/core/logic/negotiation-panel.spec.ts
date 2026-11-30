import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ContractNegotiationState, ServiceContract } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { NegotiationPanel } from '../../shared/negotiation-panel/negotiation-panel';

function createMockContract(): ServiceContract {
  return {
    id: '501',
    code: 'SH-2026-501',
    clientId: '1',
    clientName: 'Roberto Gómez',
    proId: '2',
    proName: 'Carlos Soto',
    proSpecialty: 'INFORMATICA',
    proAvatarUrl: '',
    title: 'Configuración de red',
    description: 'Cableado estructurado',
    district: 'Miraflores',
    address: 'Av. Larco 100',
    clientLocation: { lat: -12.12, lng: -77.03 },
    proCurrentLocation: null,
    routeProgress: 0,
    etaMinutes: 0,
    scheduledDate: '2026-12-02',
    scheduledTime: '10:00',
    urgency: 'normal',
    proposedBudget: 100,
    agreedAmount: 100,
    extraAdjustmentAmount: 0,
    extraAdjustmentApproved: false,
    commissionRate: 12,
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
    createdAt: '2026-11-30 10:00',
  };
}

describe('NegotiationPanel - Turnos, rondas, confirmación final y manejo de 409 (Tarea 2)', () => {
  it('muestra "Esperando respuesta" y oculta botones de acción cuando la última oferta es del propio usuario', () => {
    TestBed.configureTestingModule({
      imports: [NegotiationPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(NegotiationPanel);
    const state: ContractNegotiationState = {
      solicitudId: 501,
      estadoContrato: 'NEGOCIACION',
      ofertaVigente: {
        id: '10',
        byRole: 'cliente',
        byName: 'Roberto Gómez',
        amount: 120,
        comment: 'Mi oferta',
        estado: 'PENDIENTE',
        ronda: 1,
        createdAt: '2026-11-30T10:05:00',
        remainingSeconds: 1800,
      },
      turnoDe: 'profesional',
      maxContraofertasPorParte: 3,
      vigenciaOfertaMinutos: 60,
      minPresupuesto: 30,
      maxPresupuesto: 50000,
      commissionPercent: 12,
      rondasUsadasCliente: 1,
      rondasRestantesCliente: 2,
      rondasUsadasProfesional: 1,
      rondasRestantesProfesional: 2,
      historial: [],
    };

    fixture.componentRef.setInput('contract', createMockContract());
    fixture.componentRef.setInput('viewerRole', 'cliente');
    fixture.componentRef.setInput('initialState', state);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="waiting-turn-banner"]')?.textContent).toContain(
      'Esperando respuesta de el técnico',
    );
    expect(el.querySelector('[data-testid="btn-open-accept-confirm"]')).toBeNull();
    expect(el.querySelector('[data-testid="btn-toggle-counter"]')).toBeNull();
  });

  it('muestra rondas usadas, oculta contraoferta al agotar el límite y abre diálogo de confirmación con comisión', () => {
    TestBed.configureTestingModule({
      imports: [NegotiationPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(ServiceHubStore);
    store.isAuthenticated.set(true);
    const httpMock = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(NegotiationPanel);
    const stateExhausted: ContractNegotiationState = {
      solicitudId: 501,
      estadoContrato: 'NEGOCIACION',
      ofertaVigente: {
        id: '25',
        byRole: 'profesional',
        byName: 'Carlos Soto',
        amount: 200,
        comment: 'Última oferta del técnico',
        estado: 'PENDIENTE',
        ronda: 5,
        createdAt: '2026-11-30T10:15:00',
        remainingSeconds: 900,
      },
      turnoDe: 'cliente',
      maxContraofertasPorParte: 3,
      vigenciaOfertaMinutos: 60,
      minPresupuesto: 30,
      maxPresupuesto: 50000,
      commissionPercent: 12,
      rondasUsadasCliente: 3,
      rondasRestantesCliente: 0,
      rondasUsadasProfesional: 3,
      rondasRestantesProfesional: 0,
      historial: [],
    };

    fixture.componentRef.setInput('contract', createMockContract());
    fixture.componentRef.setInput('viewerRole', 'cliente');
    fixture.componentRef.setInput('initialState', stateExhausted);
    fixture.detectChanges();

    // Consumir GET inicial de sincronización si se disparó
    httpMock.match((req) => req.url.endsWith('/contratos/501/negociacion')).forEach((r) => r.flush(stateExhausted));
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Cliente: Contraoferta 3 de 3');
    expect(el.querySelector('[data-testid="exhausted-rounds-banner"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="btn-toggle-counter"]')).toBeNull();
    expect(el.querySelector('[data-testid="btn-reject-negotiation"]')?.textContent).toContain('Rechazar y cerrar');

    // Abrir modal de confirmación final de precio
    const acceptBtn = el.querySelector('[data-testid="btn-open-accept-confirm"]') as HTMLButtonElement;
    expect(acceptBtn).not.toBeNull();
    acceptBtn.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[data-testid="accept-confirmation-dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Al aceptar, ambas partes quedan comprometidas con este precio.');
    expect(dialog.textContent).toContain('24.00'); // 12% comisión sobre S/ 200
    expect(dialog.textContent).toContain('176.00'); // Neto técnico S/ 176

    // Simular respuesta 409 al confirmar (p. ej. la oferta cambió) -> muestra banner y refresca estado
    const confirmFinalBtn = el.querySelector('[data-testid="btn-confirm-final-accept"]') as HTMLButtonElement;
    confirmFinalBtn.click();

    const putReq = httpMock.expectOne((req) => req.method === 'PUT' && req.url.endsWith('/contratos/501/aceptar'));
    expect(putReq.request.body).toEqual({ ofertaId: 25 });
    putReq.flush(
      { message: 'La oferta indicada ya no es la vigente.' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.conflictBanner()).toContain('La oferta indicada ya no es la vigente.');
    // Limpiar peticiones de refresco disparadas tras el 409
    httpMock.match(() => true);
  });
});
