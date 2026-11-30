import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AdminDashboard } from '../../features/admin/admin-dashboard';

describe('AdminDashboard Metrics & Exports (Tarea 4)', () => {
  it('renderiza KPIs ejecutivos incluyendo rondas medias de negociación, tasa de fallidas y botones Excel/PDF', () => {
    TestBed.configureTestingModule({
      imports: [AdminDashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    const fixture = TestBed.createComponent(AdminDashboard);
    fixture.componentInstance.avgNegotiationRounds.set(2.35);
    fixture.componentInstance.failedNegotiationRatePct.set(14.5);
    fixture.componentInstance.avgAcceptanceMinutes.set(8.4);
    fixture.componentInstance.avgArrivalMinutes.set(21.2);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('2.35 rondas');
    expect(text).toContain('14.5%');
    expect(text).toContain('8.4m / 21.2m');
    expect(text).toContain('Resumen Excel');
    expect(text).toContain('Resumen PDF');
    expect(text).toContain('Mapa de calor de demanda por zona');
  });
});
