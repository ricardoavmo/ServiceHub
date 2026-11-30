import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ServiceContract } from '../models/servicehub.models';
import { ReschedulePanel } from '../../shared/reschedule-panel/reschedule-panel';
import { ProWeeklyAgenda } from '../../shared/pro-weekly-agenda/pro-weekly-agenda';

function buildContract(): ServiceContract {
  return {
    id: 'con-reprog-1',
    code: 'SH-2026-0099',
    clientId: '1',
    clientName: 'Roberto Gómez',
    proId: '2',
    proName: 'Carlos Quispe',
    proSpecialty: 'Gasfitería',
    proAvatarUrl: '/assets/images/pro_gasfitero_1794952087926.jpg',
    title: 'Mantenimiento de terma',
    description: 'Revisión preventiva completa.',
    district: 'Miraflores',
    address: 'Av. Larco 345',
    clientLocation: { lat: -12.1181, lng: -77.0282 },
    proCurrentLocation: null,
    routeProgress: 0,
    etaMinutes: 0,
    scheduledDate: '2026-12-10',
    scheduledTime: '10:00',
    urgency: 'normal',
    proposedBudget: 120,
    agreedAmount: 120,
    extraAdjustmentAmount: 0,
    extraAdjustmentApproved: false,
    commissionRate: 12,
    status: 'aceptada',
    verificationCode: '1234',
    problemPhotos: [],
    beforePhotos: [],
    afterPhotos: [],
    checklist: [],
    materials: [],
    executionNotes: '',
    negotiationHistory: [],
    timeline: [],
    createdAt: '2026-11-30T10:00:00',
  };
}

describe('ReschedulePanel & ProWeeklyAgenda (Tarea 3)', () => {
  it('impide confirmar la propia propuesta de reprogramación y exige confirmación de la contraparte', () => {
    TestBed.configureTestingModule({
      imports: [ReschedulePanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const fixture = TestBed.createComponent(ReschedulePanel);
    fixture.componentRef.setInput('contract', buildContract());
    fixture.componentRef.setInput('viewerRole', 'cliente');
    fixture.componentInstance.proposals.set([
      {
        id: 50,
        solicitudId: 99,
        proposedByRole: 'cliente',
        proposedByName: 'Roberto Gómez',
        nuevaFecha: '2026-12-11',
        nuevaHora: '15:00',
        motivo: 'Cambio de turno',
        estado: 'PENDIENTE',
        createdAt: '2026-11-30T10:30:00',
      },
    ]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Esperando confirmación de el técnico');
    expect(text).not.toContain('Confirmar nuevo horario');

    // Al verlo el técnico, sí aparece el botón de confirmación bilateral
    fixture.componentRef.setInput('viewerRole', 'profesional');
    fixture.detectChanges();
    const textPro = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(textPro).toContain('Confirmar nuevo horario');
    expect(textPro).toContain('Rechazar y mantener cita');
  });

  it('renderiza los 7 días del calendario semanal del técnico con bloqueos de agenda', () => {
    TestBed.configureTestingModule({
      imports: [ProWeeklyAgenda],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const fixture = TestBed.createComponent(ProWeeklyAgenda);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Lunes');
    expect(text).toContain('Sábado');
    expect(text).toContain('Domingo');
    expect(text).toContain('Registrar bloqueo de agenda');
  });
});
