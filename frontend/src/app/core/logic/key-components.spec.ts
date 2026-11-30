import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AdminValidation } from '../../features/admin/admin-validation';
import { ClientCatalog } from '../../features/client/client-catalog';
import { RequestServiceModal } from '../../features/client/request-service-modal';
import { ProfessionalProfile } from '../models/servicehub.models';
import { ServiceHubStore } from '../services/servicehub-store';

function createMockPro(overrides: Partial<ProfessionalProfile> = {}): ProfessionalProfile {
  return {
    id: '201',
    name: 'Jorge Ramírez',
    email: 'jorge.ramirez@correo.pe',
    phone: '+51 988111222',
    avatarUrl: '',
    specialties: ['Electricidad'],
    primarySpecialty: 'Electricidad',
    primarySpecialtyId: 2,
    yearsExperience: 6,
    verifiedByHub: true,
    approvalStatus: 'aprobado',
    accountStatus: 'activo',
    emailVerified: true,
    phoneVerified: true,
    availableNow: true,
    rating: 4.9,
    reviewCount: 18,
    recommendPercent: 98,
    completedJobs: 42,
    baseRate: 90,
    coverageDistricts: ['Miraflores', 'San Isidro'],
    primaryDistrict: 'Miraflores',
    location: { lat: -12.121, lng: -77.029 },
    bio: 'Especialista en tableros y puestas a tierra.',
    schedule: 'Lun–Sáb 08:00 - 20:00',
    documents: {
      dniUrl: '/api/archivos/privados?key=private/dni-frente.jpg&sig=demo',
      dniBackUrl: '/api/archivos/privados?key=private/dni-reverso.jpg&sig=demo',
      selfieUrl: '/api/archivos/privados?key=private/selfie.jpg&sig=demo',
      policeRecordUrl: '/api/archivos/privados?key=private/antecedentes.pdf&sig=demo',
      specialtyCertUrl: '',
      dniVerified: false,
      policeRecordVerified: false,
      specialtyCertVerified: false,
      selfieVerified: false,
    },
    portfolio: [],
    reviews: [],
    joinedAt: '2026-01-15',
    ...overrides,
  };
}

describe('Pruebas de componentes clave (Tarea 7)', () => {
  it('ClientCatalog filtra técnicos por texto y abre el modal de solicitud abierta', () => {
    TestBed.configureTestingModule({
      imports: [ClientCatalog],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(ServiceHubStore);
    const httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(() => true);

    store.professionals.set([
      createMockPro({ id: '1', name: 'Jorge Electricista', primarySpecialty: 'Electricidad' }),
      createMockPro({ id: '2', name: 'Mario Gasfitero', primarySpecialty: 'Gasfitería', specialties: ['Gasfitería'] }),
    ]);

    const fixture = TestBed.createComponent(ClientCatalog);
    fixture.detectChanges();

    store.updateCatalogFilters({ searchQuery: 'Mario' });
    fixture.detectChanges();

    expect(store.filteredProfessionals().length).toBe(1);
    expect(store.filteredProfessionals()[0].name).toBe('Mario Gasfitero');

    fixture.componentInstance.showOpenRequestModal.set(true);
    fixture.detectChanges();
    const dialog = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
  });

  it('RequestServiceModal valida campos requeridos, límites de presupuesto y fechas pasadas', () => {
    TestBed.configureTestingModule({
      imports: [RequestServiceModal],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    const httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(() => true);

    const fixture = TestBed.createComponent(RequestServiceModal);
    fixture.componentRef.setInput('professional', createMockPro());
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    // Inicialmente inválido sin título, descripción ni dirección
    expect(comp.form.valid).toBe(false);

    comp.form.patchValue({
      title: 'Cortocircuito en cocina',
      description: 'Saltó la llave térmica al encender el horno eléctrico.',
      address: 'Calle Schell 340 Dpto 402',
      proposedBudget: 10, // Menor al mínimo S/ 30
    });
    expect(comp.form.controls.proposedBudget.valid).toBe(false);

    comp.form.patchValue({
      proposedBudget: 120,
      scheduledDate: '2020-01-01',
      scheduledTime: '09:00',
    });
    expect(comp.form.errors?.['pastDateTime']).toBe(true);

    comp.form.patchValue({
      scheduledDate: '2029-12-15',
      scheduledTime: '11:00',
    });
    expect(comp.form.valid).toBe(true);
  });

  it('AdminValidation impide aprobar técnico sin correo/teléfono verificados y abre visor de documento privado', () => {
    TestBed.configureTestingModule({
      imports: [AdminValidation],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(ServiceHubStore);
    const httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(() => true);

    const pendingUnverified = createMockPro({
      id: '305',
      name: 'Luis Postulante',
      approvalStatus: 'pendiente',
      accountStatus: 'pendiente',
      emailVerified: true,
      phoneVerified: false,
    });
    store.professionals.set([pendingUnverified]);

    const fixture = TestBed.createComponent(AdminValidation);
    fixture.detectChanges();
    httpMock.match(() => true);

    // Intentar aprobar sin teléfono verificado dispara toast de error y mantiene estado pendiente
    fixture.componentInstance.approve(pendingUnverified);
    const lastToast = store.toasts()[store.toasts().length - 1];
    expect(lastToast?.tone).toBe('error');
    expect(lastToast?.text).toContain('verificar su correo y teléfono');

    // Abrir visor privado PDF
    fixture.componentInstance.openViewer(
      'Antecedentes Policiales',
      'http://localhost:8080/api/archivos/privados?key=private/antecedentes.pdf&sig=demo',
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.viewerIsPdf()).toBe(true);
    const modal = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Antecedentes Policiales');
  });
});
