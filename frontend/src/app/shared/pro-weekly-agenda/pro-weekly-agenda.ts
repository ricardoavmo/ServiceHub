import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AgendaBlockout, WeeklyScheduleSlot } from '../../core/models/servicehub.models';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../icon/icon';

interface ActiveAppointmentItem {
  solicitudId: number;
  codigo: string;
  titulo: string;
  estado: string;
  fechaProgramada: string;
  horaProgramada: string;
  duracionEstimadaMin: number;
  distrito: string;
  direccion: string;
}

const DAYS_CATALOG = [
  { dia: 1, short: 'Lun', full: 'Lunes' },
  { dia: 2, short: 'Mar', full: 'Martes' },
  { dia: 3, short: 'Mié', full: 'Miércoles' },
  { dia: 4, short: 'Jue', full: 'Jueves' },
  { dia: 5, short: 'Vie', full: 'Viernes' },
  { dia: 6, short: 'Sáb', full: 'Sábado' },
  { dia: 7, short: 'Dom', full: 'Domingo' },
];

@Component({
  selector: 'app-pro-weekly-agenda',
  imports: [FormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sh-card p-5 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
            <app-icon name="calendar" [size]="18" />
          </span>
          <div>
            <h2 class="text-base font-bold text-zinc-900">Calendario semanal y bloqueos de agenda</h2>
            <p class="text-xs text-zinc-600">
              Evita citas solapadas automáticamente considerando duración estimada ({{ durationMin() }} min) y traslado real entre domicilios (mín. {{ travelBufferMin() }} min).
            </p>
          </div>
        </div>
        <button
          type="button"
          [disabled]="savingSlots()"
          (click)="saveWeeklyAvailability()"
          class="min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <app-icon name="check" [size]="14" />
          <span>{{ savingSlots() ? 'Guardando...' : 'Guardar horario semanal' }}</span>
        </button>
      </div>

      <!-- Calendario semanal (Lunes a Domingo) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
        @for (slot of slots(); track slot.diaSemana) {
          <div
            class="p-3 rounded-xl border space-y-2 transition-colors"
            [class.bg-orange-50/50]="slot.activo"
            [class.border-orange-200]="slot.activo"
            [class.bg-zinc-50]="!slot.activo"
            [class.border-zinc-200]="!slot.activo"
          >
            <label class="flex items-center justify-between gap-1.5 text-xs font-bold cursor-pointer">
              <span class="text-zinc-900">{{ dayLabel(slot.diaSemana) }}</span>
              <input
                type="checkbox"
                class="accent-orange-600"
                [(ngModel)]="slot.activo"
                [attr.aria-label]="'Activar ' + dayLabel(slot.diaSemana)"
              />
            </label>
            @if (slot.activo) {
              <div class="space-y-1.5 text-[11px]">
                <div>
                  <span class="block text-zinc-500 mb-0.5">Inicio</span>
                  <input
                    type="time"
                    [(ngModel)]="slot.horaInicio"
                    [attr.aria-label]="'Hora inicio ' + dayLabel(slot.diaSemana)"
                    class="w-full min-h-[34px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <span class="block text-zinc-500 mb-0.5">Fin</span>
                  <input
                    type="time"
                    [(ngModel)]="slot.horaFin"
                    [attr.aria-label]="'Hora fin ' + dayLabel(slot.diaSemana)"
                    class="w-full min-h-[34px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular text-xs"
                  />
                </div>
              </div>
            } @else {
              <p class="text-[11px] text-zinc-400 py-4 text-center">Descanso</p>
            }

            @if (appointmentsForDay(slot.diaSemana).length > 0) {
              <div class="pt-1.5 border-t border-orange-200/70 space-y-1">
                @for (cita of appointmentsForDay(slot.diaSemana); track cita.solicitudId) {
                  <div class="px-2 py-1 rounded bg-white border border-orange-200 text-[10px]">
                    <p class="font-mono-tabular font-bold text-orange-800">{{ cita.horaProgramada }} · {{ cita.codigo }}</p>
                    <p class="text-zinc-600 truncate">{{ cita.distrito }}</p>
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>

      <!-- Bloqueos puntuales (vacaciones, citas médicas, emergencias personales) -->
      <div class="pt-4 border-t border-zinc-100 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-6 p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
          <h3 class="text-xs font-bold text-zinc-900">Registrar bloqueo de agenda (vacaciones o cita personal)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label for="blk-start" class="block text-[11px] font-semibold text-zinc-700 mb-1">Desde</label>
              <input
                id="blk-start"
                type="datetime-local"
                [(ngModel)]="blockStart"
                class="w-full min-h-[38px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular text-xs"
              />
            </div>
            <div>
              <label for="blk-end" class="block text-[11px] font-semibold text-zinc-700 mb-1">Hasta</label>
              <input
                id="blk-end"
                type="datetime-local"
                [(ngModel)]="blockEnd"
                class="w-full min-h-[38px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular text-xs"
              />
            </div>
          </div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              [(ngModel)]="blockReason"
              maxlength="180"
              placeholder="Ej. Vacaciones familiares, cita médica..."
              aria-label="Motivo del bloqueo de agenda"
              class="flex-1 min-h-[38px] px-3 rounded-lg border border-zinc-200 bg-white text-xs"
            />
            <button
              type="button"
              [disabled]="savingBlock()"
              (click)="addBlockout()"
              class="min-h-[38px] px-3.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer shrink-0"
            >
              Bloquear fechas
            </button>
          </div>
        </div>

        <div class="lg:col-span-6 space-y-2">
          <h3 class="text-xs font-bold text-zinc-900">Bloqueos activos ({{ blockouts().length }})</h3>
          @if (blockouts().length === 0) {
            <p class="text-xs text-zinc-500 p-3 rounded-xl bg-zinc-50 border border-dashed border-zinc-200">
              No tienes bloqueos registrados. Tu disponibilidad semanal rige normalmente.
            </p>
          } @else {
            <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
              @for (b of blockouts(); track b.id) {
                <div class="px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <p class="font-semibold text-zinc-900 truncate">{{ b.motivo }}</p>
                    <p class="text-[11px] font-mono-tabular text-zinc-500">
                      {{ formatIso(b.fechaInicio) }} → {{ formatIso(b.fechaFin) }}
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="removeBlockout(b.id)"
                    [attr.aria-label]="'Eliminar bloqueo ' + b.motivo"
                    class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    Quitar
                  </button>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class ProWeeklyAgenda implements OnInit {
  private readonly api = inject(ApiService);
  private readonly store = inject(ServiceHubStore);

  readonly slots = signal<WeeklyScheduleSlot[]>(
    DAYS_CATALOG.map((d) => ({
      diaSemana: d.dia,
      horaInicio: '08:00',
      horaFin: '19:00',
      activo: d.dia <= 6,
    })),
  );
  readonly blockouts = signal<AgendaBlockout[]>([]);
  readonly activeAppointments = signal<ActiveAppointmentItem[]>([]);
  readonly durationMin = signal(90);
  readonly travelBufferMin = signal(30);
  readonly savingSlots = signal(false);
  readonly savingBlock = signal(false);

  blockStart = '';
  blockEnd = '';
  blockReason = '';

  ngOnInit(): void {
    this.loadAgenda();
  }

  dayLabel(dia: number): string {
    return DAYS_CATALOG.find((d) => d.dia === dia)?.full ?? `Día ${dia}`;
  }

  appointmentsForDay(diaSemana: number): ActiveAppointmentItem[] {
    return this.activeAppointments().filter((a) => {
      if (!a.fechaProgramada) return false;
      const dt = new Date(`${a.fechaProgramada}T12:00:00`);
      if (Number.isNaN(dt.getTime())) return false;
      const jsDay = dt.getDay(); // 0=Dom..6=Sáb
      const isoDay = jsDay === 0 ? 7 : jsDay;
      return isoDay === diaSemana;
    });
  }

  formatIso(raw: string): string {
    return raw ? raw.replace('T', ' ').slice(0, 16) : '';
  }

  loadAgenda(): void {
    if (!this.store.isAuthenticated()) return;
    this.api.getMyAgenda().subscribe({
      next: (res) => {
        this.durationMin.set(res.estimatedServiceDurationMinutes ?? 90);
        this.travelBufferMin.set(res.travelBufferMinutes ?? 30);
        if (res.disponibilidad?.length) {
          const byDay = new Map(res.disponibilidad.map((s) => [s.diaSemana, s]));
          this.slots.set(
            DAYS_CATALOG.map((d) => {
              const found = byDay.get(d.dia);
              return found
                ? {
                    id: found.id,
                    diaSemana: found.diaSemana,
                    horaInicio: found.horaInicio.slice(0, 5),
                    horaFin: found.horaFin.slice(0, 5),
                    activo: found.activo,
                  }
                : { diaSemana: d.dia, horaInicio: '08:00', horaFin: '19:00', activo: false };
            }),
          );
        }
        this.blockouts.set(res.bloqueos ?? []);
        this.activeAppointments.set(res.citasActivas ?? []);
      },
      error: () => undefined,
    });
  }

  saveWeeklyAvailability(): void {
    if (this.savingSlots()) return;
    this.savingSlots.set(true);
    const payload = this.slots().map((s) => ({
      diaSemana: s.diaSemana,
      horaInicio: s.horaInicio.slice(0, 5),
      horaFin: s.horaFin.slice(0, 5),
      activo: s.activo,
    }));
    this.api.updateMyWeeklyAvailability(payload).subscribe({
      next: () => {
        this.savingSlots.set(false);
        this.store.pushToast('success', 'Disponibilidad semanal actualizada correctamente.');
        this.loadAgenda();
      },
      error: (err) => {
        this.savingSlots.set(false);
        this.store.pushToast(
          'error',
          err?.error?.message || err?.error?.error || 'Verifica las horas de inicio y fin de cada día.',
        );
      },
    });
  }

  addBlockout(): void {
    if (!this.blockStart || !this.blockEnd) {
      this.store.pushToast('error', 'Indica la fecha/hora de inicio y fin del bloqueo.');
      return;
    }
    this.savingBlock.set(true);
    const inicio = this.blockStart.length === 16 ? `${this.blockStart}:00` : this.blockStart;
    const fin = this.blockEnd.length === 16 ? `${this.blockEnd}:00` : this.blockEnd;
    this.api
      .createAgendaBlockout({
        fechaInicio: inicio,
        fechaFin: fin,
        motivo: this.blockReason.trim() || 'Bloqueo de agenda',
      })
      .subscribe({
        next: () => {
          this.savingBlock.set(false);
          this.blockStart = '';
          this.blockEnd = '';
          this.blockReason = '';
          this.store.pushToast('success', 'Bloqueo de agenda registrado.');
          this.loadAgenda();
        },
        error: (err) => {
          this.savingBlock.set(false);
          this.store.pushToast('error', err?.error?.message || err?.error?.error || 'No se pudo crear el bloqueo.');
        },
      });
  }

  removeBlockout(id: number): void {
    this.api.deleteAgendaBlockout(id).subscribe({
      next: () => {
        this.blockouts.update((list) => list.filter((b) => b.id !== id));
        this.store.pushToast('info', 'Bloqueo eliminado de tu agenda.');
      },
      error: () => this.store.pushToast('error', 'No se pudo eliminar el bloqueo.'),
    });
  }
}
