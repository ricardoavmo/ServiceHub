import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { AdminValidation } from '../../features/admin/admin-validation';
import { ProfessionalProfile } from '../models/servicehub.models';

describe('AdminValidation - Verificación de cuentas y documentos privados (Tarea 1)', () => {
  it('resuelve correctamente URLs privadas firmadas (/api/archivos/privados) y bloquea rutas arbitrarias', () => {
    TestBed.configureTestingModule({
      imports: [AdminValidation],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AdminValidation);
    const comp = fixture.componentInstance;

    const signed = comp.resolveUrl('/api/archivos/privados?key=private%2Fdocumentos%2Fdni.pdf&expires=999999&sig=abc');
    expect(signed).toContain('/api/archivos/privados?key=');
    expect(comp.resolveUrl('private/documentos/sin-firmar.pdf')).toBeNull();
    expect(comp.resolveUrl('')).toBeNull();
  });

  it('exige motivo de al menos 5 caracteres al rechazar u observar un técnico', () => {
    TestBed.configureTestingModule({
      imports: [AdminValidation],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AdminValidation);
    const comp = fixture.componentInstance;

    const fakePro = {
      id: '99',
      name: 'Técnico Prueba',
      emailVerified: true,
      phoneVerified: true,
      documents: {
        dniUrl: '',
        dniVerified: false,
        policeRecordUrl: '',
        policeRecordVerified: false,
        specialtyCertUrl: '',
        specialtyCertVerified: false,
        selfieUrl: '',
      },
    } as unknown as ProfessionalProfile;

    comp.rejectOrObserve(fakePro, 'rechazado');
    expect(comp.noteErrorProId()).toBe('99');
  });
});
