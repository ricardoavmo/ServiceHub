import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

interface SpecialtyRow {
  id: number;
  nombre: string;
  descripcion?: string;
}

interface CityCoverageRow {
  city: string;
  districts: { id: number; nombre: string }[];
}

@Component({
  selector: 'app-admin-config',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-zinc-900">Configuración, Especialidades y Cobertura</h1>
        <p class="text-sm text-zinc-600 mt-1">
          Administra especialidades, ciudades y distritos de cobertura, comisiones, textos legales y actividad reciente.
        </p>
      </div>

      <!-- 1. Catálogo de Especialidades (Tabla) -->
      <div class="sh-card p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Catálogo de Especialidades</h2>
            <p class="text-xs text-zinc-500">
              Agrega, edita o elimina las especialidades de servicio disponibles en la plataforma.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-xs font-mono-tabular font-semibold text-orange-800">
            {{ specialties().length }} activas
          </span>
        </div>

        <form
          [formGroup]="specialtyForm"
          (ngSubmit)="saveSpecialty()"
          class="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-zinc-50 border border-zinc-200 items-end"
        >
          <div class="md:col-span-4">
            <label for="esp-name" class="block text-xs font-semibold text-zinc-700 mb-1">
              Nombre de especialidad
            </label>
            <input
              id="esp-name"
              type="text"
              formControlName="nombre"
              maxlength="100"
              placeholder="Ej. Carpintería, Pintura..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="md:col-span-5">
            <label for="esp-desc" class="block text-xs font-semibold text-zinc-700 mb-1">
              Descripción
            </label>
            <input
              id="esp-desc"
              type="text"
              formControlName="descripcion"
              maxlength="255"
              placeholder="Breve detalle del servicio técnico..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              [disabled]="specialtyForm.invalid || savingSpecialty()"
              class="flex-1 min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <app-icon [name]="editingSpecialtyId() ? 'check' : 'plus'" [size]="14" />
              <span>{{ editingSpecialtyId() ? 'Actualizar' : 'Crear' }}</span>
            </button>
            @if (editingSpecialtyId()) {
              <button
                type="button"
                (click)="cancelEditSpecialty()"
                class="min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
              >
                Cancelar
              </button>
            }
          </div>
        </form>

        <div class="overflow-x-auto border border-zinc-200 rounded-xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-2.5 font-semibold w-16">ID</th>
                <th class="px-4 py-2.5 font-semibold">Especialidad</th>
                <th class="px-4 py-2.5 font-semibold">Descripción</th>
                <th class="px-4 py-2.5 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (esp of specialties(); track esp.id) {
                <tr class="hover:bg-zinc-50/70">
                  <td class="px-4 py-2.5 font-mono-tabular text-zinc-500">#{{ esp.id }}</td>
                  <td class="px-4 py-2.5 font-bold text-zinc-900">{{ esp.nombre }}</td>
                  <td class="px-4 py-2.5 text-zinc-600">{{ esp.descripcion || '—' }}</td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="startEditSpecialty(esp)"
                        class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        (click)="deleteSpecialty(esp)"
                        class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- 2. Zonas de Cobertura: Ciudades y Distritos (Tabla) -->
      <div class="sh-card p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-zinc-900">Zonas de cobertura (Ciudades y Distritos)</h2>
            <p class="text-xs text-zinc-500">
              Visualiza todas las ciudades habilitadas con sus distritos y agrega nuevas zonas de atención.
            </p>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-xs font-mono-tabular font-semibold text-orange-800">
            {{ coverageByCity().length }} ciudades · {{ store.districtsList().length }} distritos
          </span>
        </div>

        <form
          [formGroup]="districtForm"
          (ngSubmit)="addDistrict()"
          class="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-zinc-50 border border-zinc-200 items-end"
        >
          <div class="sm:col-span-4">
            <label for="dist-city" class="block text-xs font-semibold text-zinc-700 mb-1">
              Ciudad
            </label>
            <input
              id="dist-city"
              type="text"
              formControlName="zona"
              list="cities-datalist"
              placeholder="Ej. Piura, Lima, Arequipa..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
            <datalist id="cities-datalist">
              @for (c of store.citiesList(); track c) {
                <option [value]="c"></option>
              }
            </datalist>
          </div>
          <div class="sm:col-span-5">
            <label for="dist-name" class="block text-xs font-semibold text-zinc-700 mb-1">
              Nombre del distrito
            </label>
            <input
              id="dist-name"
              type="text"
              formControlName="nombre"
              placeholder="Ej. Tambogrande, Chorrillos..."
              class="w-full min-h-[40px] px-3 rounded-xl border border-zinc-200 bg-white text-xs focus:outline-none focus:border-orange-500"
            />
          </div>
          <div class="sm:col-span-3">
            <button
              type="submit"
              [disabled]="districtForm.invalid || savingDistrict()"
              class="w-full min-h-[40px] px-4 sh-btn-primary text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <app-icon name="plus" [size]="14" />
              <span>Agregar zona</span>
            </button>
          </div>
        </form>

        <div class="overflow-x-auto border border-zinc-200 rounded-xl">
          <table class="w-full text-left text-xs">
            <thead class="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
              <tr>
                <th class="px-4 py-2.5 font-semibold w-36">Ciudad</th>
                <th class="px-4 py-2.5 font-semibold w-24 text-center">Distritos</th>
                <th class="px-4 py-2.5 font-semibold">Zonas habilitadas</th>
                <th class="px-4 py-2.5 font-semibold w-28 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              @for (row of coverageByCity(); track row.city) {
                <tr class="hover:bg-zinc-50/70 align-top">
                  <td class="px-4 py-3 font-bold text-zinc-900 whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5">
                      <app-icon name="map-pin" [size]="14" customClass="text-orange-600 shrink-0" />
                      <span>{{ row.city }}</span>
                    </span>
                  </td>
                  <td class="px-4 py-3 text-center font-mono-tabular font-semibold text-zinc-600">
                    {{ row.districts.length }}
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex flex-wrap gap-1.5">
                      @for (d of row.districts; track d.id) {
                        <span class="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-800">
                          <span>{{ d.nombre }}</span>
                          <button
                            type="button"
                            (click)="removeDistrict(d.id, d.nombre)"
                            [attr.aria-label]="'Quitar distrito ' + d.nombre"
                            title="Quitar distrito"
                            class="w-4 h-4 rounded hover:bg-zinc-200 text-zinc-500 hover:text-zinc-900 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <app-icon name="x" [size]="11" />
                          </button>
                        </span>
                      }
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      (click)="removeCity(row.city)"
                      class="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-600 hover:text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <app-icon name="trash" [size]="12" />
                      <span>Quitar</span>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Parámetros de plataforma & Auditoría -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          [formGroup]="configForm"
          (ngSubmit)="saveConfig()"
          class="lg:col-span-7 sh-card p-6 space-y-4"
        >
          <h2 class="text-base font-bold text-zinc-900">Parámetros de plataforma</h2>

          <div>
            <label for="cfg-comm" class="block text-xs font-semibold text-zinc-700 mb-1">
              Porcentaje de comisión ServiceHub (%)
            </label>
            <input
              id="cfg-comm"
              type="number"
              formControlName="commissionPercent"
              min="1"
              max="35"
              class="w-36 min-h-[42px] px-3 rounded-xl border border-zinc-200 text-sm font-mono-tabular"
            />
          </div>

          <div class="p-4 rounded-xl bg-orange-50/50 border border-orange-200 space-y-3">
            <h3 class="text-xs font-bold text-zinc-900">Negociación bilateral de precio y presupuesto</h3>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label for="cfg-max-counter" class="block text-[11px] font-semibold text-zinc-700 mb-1">Máx. contraofertas / parte</label>
                <input id="cfg-max-counter" type="number" min="1" max="20" formControlName="maxContraofertasPorParte" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-offer-ttl" class="block text-[11px] font-semibold text-zinc-700 mb-1">Vigencia oferta (min, 0=sin)</label>
                <input id="cfg-offer-ttl" type="number" min="0" max="10080" formControlName="vigenciaOfertaMinutos" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-min-budget" class="block text-[11px] font-semibold text-zinc-700 mb-1">Presupuesto mín. (S/)</label>
                <input id="cfg-min-budget" type="number" min="1" formControlName="minPresupuestoPlataforma" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-max-budget" class="block text-[11px] font-semibold text-zinc-700 mb-1">Presupuesto máx. (S/)</label>
                <input id="cfg-max-budget" type="number" min="50" formControlName="maxPresupuestoPlataforma" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
            </div>
          </div>

          <div class="p-4 rounded-xl bg-orange-50/50 border border-orange-200 space-y-3">
            <h3 class="text-xs font-bold text-zinc-900">Asignación inteligente multi-técnico y agenda</h3>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label for="cfg-w-dist" class="block text-[11px] font-semibold text-zinc-700 mb-1">Peso distancia (%)</label>
                <input id="cfg-w-dist" type="number" min="0" max="100" formControlName="weightDistance" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-w-rating" class="block text-[11px] font-semibold text-zinc-700 mb-1">Peso calificación (%)</label>
                <input id="cfg-w-rating" type="number" min="0" max="100" formControlName="weightRating" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-w-acc" class="block text-[11px] font-semibold text-zinc-700 mb-1">Peso tasa aceptación (%)</label>
                <input id="cfg-w-acc" type="number" min="0" max="100" formControlName="weightAcceptanceRate" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-w-resp" class="block text-[11px] font-semibold text-zinc-700 mb-1">Peso t. respuesta (%)</label>
                <input id="cfg-w-resp" type="number" min="0" max="100" formControlName="weightResponseTime" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-top-n" class="block text-[11px] font-semibold text-zinc-700 mb-1">Top N técnicos oferta</label>
                <input id="cfg-top-n" type="number" min="1" max="20" formControlName="broadcastTopN" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-bcast-ttl" class="block text-[11px] font-semibold text-zinc-700 mb-1">Límite respuesta (min)</label>
                <input id="cfg-bcast-ttl" type="number" min="1" max="120" formControlName="broadcastTimeoutMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-rad-init" class="block text-[11px] font-semibold text-zinc-700 mb-1">Radio inicial / ampliado (km)</label>
                <div class="grid grid-cols-2 gap-1.5">
                  <input id="cfg-rad-init" type="number" min="1" formControlName="broadcastInitialRadiusKm" aria-label="Radio inicial km" class="w-full min-h-[36px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
                  <input id="cfg-rad-exp" type="number" min="2" formControlName="broadcastExpandedRadiusKm" aria-label="Radio ampliado km" class="w-full min-h-[36px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
                </div>
              </div>
              <div>
                <label for="cfg-travel-buf" class="block text-[11px] font-semibold text-zinc-700 mb-1">Traslado / Duración (min)</label>
                <div class="grid grid-cols-2 gap-1.5">
                  <input id="cfg-travel-buf" type="number" min="5" formControlName="travelBufferMinutes" aria-label="Buffer traslado min" class="w-full min-h-[36px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
                  <input id="cfg-est-dur" type="number" min="30" formControlName="estimatedServiceDurationMinutes" aria-label="Duración servicio min" class="w-full min-h-[36px] px-2 rounded-lg border border-orange-200 bg-white font-mono-tabular" />
                </div>
              </div>
            </div>
          </div>

          <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <h3 class="text-xs font-bold text-zinc-900">Reglas ejecutables de cancelación y No-Show</h3>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label for="cfg-canc-free" class="block text-[11px] font-semibold text-zinc-600 mb-1">Gratis hasta (min antes)</label>
                <input id="cfg-canc-free" type="number" formControlName="cancelFreeWindowMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-canc-part" class="block text-[11px] font-semibold text-zinc-600 mb-1">Franja parcial (min antes)</label>
                <input id="cfg-canc-part" type="number" formControlName="cancelPartialWindowMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-canc-part-pct" class="block text-[11px] font-semibold text-zinc-600 mb-1">Penalidad parcial (%)</label>
                <input id="cfg-canc-part-pct" type="number" formControlName="cancelPartialPenaltyPercent" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-canc-late-pct" class="block text-[11px] font-semibold text-zinc-600 mb-1">Penalidad tardía / ruta (%)</label>
                <input id="cfg-canc-late-pct" type="number" formControlName="cancelLatePenaltyPercent" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-noshow-grace" class="block text-[11px] font-semibold text-zinc-600 mb-1">Tolerancia no-show (min)</label>
                <input id="cfg-noshow-grace" type="number" formControlName="noShowGraceMinutes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-noshow-strikes" class="block text-[11px] font-semibold text-zinc-600 mb-1">Strikes para suspender</label>
                <input id="cfg-noshow-strikes" type="number" formControlName="noShowMaxStrikes" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-noshow-days" class="block text-[11px] font-semibold text-zinc-600 mb-1">Días suspensión técnico</label>
                <input id="cfg-noshow-days" type="number" formControlName="noShowSuspensionDays" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-noshow-fee" class="block text-[11px] font-semibold text-zinc-600 mb-1">Tarifa visita no-show (S/)</label>
                <input id="cfg-noshow-fee" type="number" formControlName="clientNoShowVisitFee" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
              <div>
                <label for="cfg-noshow-dist" class="block text-[11px] font-semibold text-zinc-600 mb-1">Radio GPS no-show (m)</label>
                <input id="cfg-noshow-dist" type="number" formControlName="clientNoShowMaxDistanceMeters" class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-200 bg-white font-mono-tabular" />
              </div>
            </div>
          </div>

          <div>
            <label for="cfg-cancel" class="block text-xs font-semibold text-zinc-700 mb-1">
              Texto legal · Política de cancelación
            </label>
            <textarea
              id="cfg-cancel"
              rows="2"
              formControlName="cancellationPolicy"
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-orange-500"
            ></textarea>
          </div>

          <div>
            <label for="cfg-privacy" class="block text-xs font-semibold text-zinc-700 mb-1">
              Texto legal · Ley de protección de datos
            </label>
            <textarea
              id="cfg-privacy"
              rows="2"
              formControlName="dataProtectionText"
              class="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-orange-500"
            ></textarea>
          </div>

          <button type="submit" class="min-h-[44px] px-5 sh-btn-primary text-xs inline-flex items-center gap-2">
            <app-icon name="settings" [size]="15" />
            <span>Guardar configuración</span>
          </button>
        </form>

        <!-- Audit Log paginado y filtrable -->
        <div class="lg:col-span-5 sh-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-bold text-zinc-900">Registro de actividad (Auditoría)</h2>
            <span class="text-[11px] font-mono-tabular text-zinc-500">
              Pág. {{ auditPage() + 1 }}/{{ auditTotalPages() }} ({{ auditTotalElements() }})
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <input
              type="search"
              [value]="auditActorFilter()"
              (input)="onAuditFilterChange($any($event.target).value, auditActionFilter())"
              placeholder="Filtrar por actor..."
              aria-label="Filtrar auditoría por actor"
              class="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs"
            />
            <input
              type="search"
              [value]="auditActionFilter()"
              (input)="onAuditFilterChange(auditActorFilter(), $any($event.target).value)"
              placeholder="Filtrar acción..."
              aria-label="Filtrar auditoría por acción"
              class="min-h-[34px] px-2.5 rounded-lg border border-zinc-200 bg-white text-xs"
            />
          </div>
          <div class="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            @if (pagedAuditItems().length === 0) {
              <p class="text-xs text-zinc-500 py-4 text-center">Sin registros de actividad recientes.</p>
            } @else {
              @for (entry of pagedAuditItems(); track entry.id) {
                <div class="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-0.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-bold text-zinc-900">{{ entry.action }}</span>
                    <span class="font-mono-tabular text-[11px] text-zinc-500">{{ entry.timestamp }}</span>
                  </div>
                  <p class="text-zinc-700">{{ entry.target }}</p>
                  <p class="text-[11px] text-orange-700 font-medium">Actor: {{ entry.actor }}</p>
                </div>
              }
            }
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 text-xs">
            <button
              type="button"
              [disabled]="auditPage() === 0"
              (click)="changeAuditPage(-1)"
              class="min-h-[32px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              [disabled]="auditPage() + 1 >= auditTotalPages()"
              (click)="changeAuditPage(1)"
              class="min-h-[32px] px-3 rounded-lg border border-zinc-200 bg-white font-semibold text-zinc-700 disabled:opacity-45 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class AdminConfig implements OnInit {
  readonly store = inject(ServiceHubStore);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly specialties = signal<SpecialtyRow[]>([]);
  readonly editingSpecialtyId = signal<number | null>(null);
  readonly savingSpecialty = signal(false);
  readonly savingDistrict = signal(false);

  readonly auditPage = signal(0);
  readonly auditSize = signal(8);
  readonly auditTotalPages = signal(1);
  readonly auditTotalElements = signal(0);
  readonly auditActorFilter = signal('');
  readonly auditActionFilter = signal('');
  readonly remoteAuditItems = signal<{ id: string; actor: string; action: string; target: string; timestamp: string }[] | null>(null);

  readonly pagedAuditItems = computed(() => {
    const remote = this.remoteAuditItems();
    if (remote !== null) return remote;
    const list = this.store.auditLogs();
    const start = this.auditPage() * this.auditSize();
    return list.slice(start, start + this.auditSize());
  });

  readonly coverageByCity = computed<CityCoverageRow[]>(() => {
    const groups = new Map<string, { id: number; nombre: string }[]>();
    for (const d of this.store.districtsList()) {
      const city = (d.zona || 'Lima').trim();
      const arr = groups.get(city) ?? [];
      arr.push({ id: d.id, nombre: d.nombre });
      groups.set(city, arr);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([city, districts]) => ({
        city,
        districts: [...districts].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      }));
  });

  readonly specialtyForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    descripcion: ['', [Validators.maxLength(255)]],
  });

  readonly districtForm = this.fb.nonNullable.group({
    zona: ['Piura', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
  });

  private readonly cfg = this.store.config();
  readonly configForm = this.fb.nonNullable.group({
    commissionPercent: [this.cfg.commissionPercent, [Validators.required, Validators.min(1), Validators.max(35)]],
    maxContraofertasPorParte: [this.cfg.maxContraofertasPorParte ?? 3, [Validators.required, Validators.min(1), Validators.max(20)]],
    vigenciaOfertaMinutos: [this.cfg.vigenciaOfertaMinutos ?? 60, [Validators.required, Validators.min(0), Validators.max(10080)]],
    minPresupuestoPlataforma: [this.cfg.minPresupuestoPlataforma ?? 30, [Validators.required, Validators.min(1)]],
    maxPresupuestoPlataforma: [this.cfg.maxPresupuestoPlataforma ?? 50000, [Validators.required, Validators.min(50)]],
    weightDistance: [this.cfg.weightDistance ?? 35, [Validators.required, Validators.min(0), Validators.max(100)]],
    weightRating: [this.cfg.weightRating ?? 30, [Validators.required, Validators.min(0), Validators.max(100)]],
    weightAcceptanceRate: [this.cfg.weightAcceptanceRate ?? 20, [Validators.required, Validators.min(0), Validators.max(100)]],
    weightResponseTime: [this.cfg.weightResponseTime ?? 15, [Validators.required, Validators.min(0), Validators.max(100)]],
    broadcastTopN: [this.cfg.broadcastTopN ?? 5, [Validators.required, Validators.min(1), Validators.max(20)]],
    broadcastTimeoutMinutes: [this.cfg.broadcastTimeoutMinutes ?? 5, [Validators.required, Validators.min(1), Validators.max(120)]],
    broadcastInitialRadiusKm: [this.cfg.broadcastInitialRadiusKm ?? 8, [Validators.required, Validators.min(1)]],
    broadcastExpandedRadiusKm: [this.cfg.broadcastExpandedRadiusKm ?? 20, [Validators.required, Validators.min(2)]],
    travelBufferMinutes: [this.cfg.travelBufferMinutes ?? 30, [Validators.required, Validators.min(5)]],
    estimatedServiceDurationMinutes: [this.cfg.estimatedServiceDurationMinutes ?? 90, [Validators.required, Validators.min(30)]],
    cancelFreeWindowMinutes: [120, [Validators.required, Validators.min(0)]],
    cancelPartialWindowMinutes: [30, [Validators.required, Validators.min(0)]],
    cancelPartialPenaltyPercent: [50, [Validators.required, Validators.min(0), Validators.max(100)]],
    cancelLatePenaltyPercent: [100, [Validators.required, Validators.min(0), Validators.max(100)]],
    noShowGraceMinutes: [30, [Validators.required, Validators.min(5)]],
    noShowMaxStrikes: [3, [Validators.required, Validators.min(1)]],
    noShowSuspensionDays: [7, [Validators.required, Validators.min(1)]],
    clientNoShowVisitFee: [35, [Validators.required, Validators.min(0)]],
    clientNoShowMaxDistanceMeters: [100, [Validators.required, Validators.min(10)]],
    cancellationPolicy: [this.cfg.cancellationPolicy, [Validators.required]],
    dataProtectionText: [this.cfg.dataProtectionText, [Validators.required]],
  });

  ngOnInit(): void {
    this.loadSpecialties();
    this.loadDistricts();
    this.loadAuditPage();
    this.api.getPublicConfig().subscribe({
      next: (res) => {
        const raw = res as unknown as Record<string, unknown>;
        this.configForm.patchValue({
          commissionPercent: Number(raw['commissionPercent'] ?? 12),
          maxContraofertasPorParte: Number(raw['maxContraofertasPorParte'] ?? 3),
          vigenciaOfertaMinutos: Number(raw['vigenciaOfertaMinutos'] ?? 60),
          minPresupuestoPlataforma: Number(raw['minPresupuestoPlataforma'] ?? 30),
          maxPresupuestoPlataforma: Number(raw['maxPresupuestoPlataforma'] ?? 50000),
          weightDistance: Number(raw['weightDistance'] ?? 35),
          weightRating: Number(raw['weightRating'] ?? 30),
          weightAcceptanceRate: Number(raw['weightAcceptanceRate'] ?? 20),
          weightResponseTime: Number(raw['weightResponseTime'] ?? 15),
          broadcastTopN: Number(raw['broadcastTopN'] ?? 5),
          broadcastTimeoutMinutes: Number(raw['broadcastTimeoutMinutes'] ?? 5),
          broadcastInitialRadiusKm: Number(raw['broadcastInitialRadiusKm'] ?? 8),
          broadcastExpandedRadiusKm: Number(raw['broadcastExpandedRadiusKm'] ?? 20),
          travelBufferMinutes: Number(raw['travelBufferMinutes'] ?? 30),
          estimatedServiceDurationMinutes: Number(raw['estimatedServiceDurationMinutes'] ?? 90),
          cancelFreeWindowMinutes: Number(raw['cancelFreeWindowMinutes'] ?? 120),
          cancelPartialWindowMinutes: Number(raw['cancelPartialWindowMinutes'] ?? 30),
          cancelPartialPenaltyPercent: Number(raw['cancelPartialPenaltyPercent'] ?? 50),
          cancelLatePenaltyPercent: Number(raw['cancelLatePenaltyPercent'] ?? 100),
          noShowGraceMinutes: Number(raw['noShowGraceMinutes'] ?? 30),
          noShowMaxStrikes: Number(raw['noShowMaxStrikes'] ?? 3),
          noShowSuspensionDays: Number(raw['noShowSuspensionDays'] ?? 7),
          clientNoShowVisitFee: Number(raw['clientNoShowVisitFee'] ?? 35),
          clientNoShowMaxDistanceMeters: Number(raw['clientNoShowMaxDistanceMeters'] ?? 100),
          cancellationPolicy: String(raw['cancellationPolicy'] ?? ''),
          dataProtectionText: String(raw['dataProtectionText'] ?? ''),
        });
      },
      error: () => undefined,
    });
  }

  loadSpecialties(): void {
    this.api.getSpecialties().subscribe({
      next: (list) => {
        this.specialties.set(list);
        this.store.specialtiesList.set(list);
        this.store.config.update((c) => ({ ...c, categories: list.map((s) => s.nombre) }));
      },
      error: () => {
        this.store.pushToast('error', 'No se pudo cargar el catálogo de especialidades.');
      },
    });
  }

  loadDistricts(): void {
    this.api.getDistricts().subscribe({
      next: (list) => {
        this.store.districtsList.set(
          list.map((d) => ({ id: d.id, nombre: d.nombre, zona: d.zona || 'Lima' })),
        );
        this.store.config.update((c) => ({ ...c, coverageZones: list.map((d) => d.nombre) }));
      },
      error: () => undefined,
    });
  }

  addDistrict(): void {
    if (this.districtForm.invalid || this.savingDistrict()) return;
    const { zona, nombre } = this.districtForm.getRawValue();
    this.savingDistrict.set(true);
    this.api.createDistrict({ zona: zona.trim(), nombre: nombre.trim() }).subscribe({
      next: (created) => {
        this.savingDistrict.set(false);
        this.districtForm.controls.nombre.reset('');
        this.loadDistricts();
        this.store.pushToast('success', `Distrito "${created.nombre}" agregado en ${created.zona || zona}.`);
      },
      error: (err) => {
        this.savingDistrict.set(false);
        this.store.pushToast('error', err?.error?.message || 'No se pudo agregar el distrito.');
      },
    });
  }

  startEditSpecialty(esp: SpecialtyRow): void {
    this.editingSpecialtyId.set(esp.id);
    this.specialtyForm.patchValue({
      nombre: esp.nombre,
      descripcion: esp.descripcion ?? '',
    });
  }

  cancelEditSpecialty(): void {
    this.editingSpecialtyId.set(null);
    this.specialtyForm.reset({ nombre: '', descripcion: '' });
  }

  saveSpecialty(): void {
    if (this.specialtyForm.invalid || this.savingSpecialty()) return;
    const { nombre, descripcion } = this.specialtyForm.getRawValue();
    const payload = { nombre: nombre.trim(), descripcion: descripcion.trim() };
    const editId = this.editingSpecialtyId();
    this.savingSpecialty.set(true);

    const request$ = editId
      ? this.api.updateSpecialty(editId, payload)
      : this.api.createSpecialty(payload);

    request$.subscribe({
      next: (saved) => {
        this.savingSpecialty.set(false);
        this.cancelEditSpecialty();
        this.loadSpecialties();
        this.store.pushToast(
          'success',
          editId
            ? `Especialidad "${saved.nombre}" actualizada correctamente.`
            : `Especialidad "${saved.nombre}" creada correctamente.`,
        );
      },
      error: (err) => {
        this.savingSpecialty.set(false);
        const msg = err?.error?.message || 'No se pudo guardar la especialidad.';
        this.store.pushToast('error', msg);
      },
    });
  }

  deleteSpecialty(esp: SpecialtyRow): void {
    this.api.deleteSpecialty(esp.id).subscribe({
      next: () => {
        if (this.editingSpecialtyId() === esp.id) {
          this.cancelEditSpecialty();
        }
        this.loadSpecialties();
        this.store.pushToast('info', `Especialidad "${esp.nombre}" eliminada.`);
      },
      error: (err) => {
        const msg =
          err?.error?.message ||
          `No se pudo eliminar "${esp.nombre}" (puede estar en uso por técnicos o solicitudes).`;
        this.store.pushToast('error', msg);
      },
    });
  }

  removeDistrict(id: number, nombre: string): void {
    this.store.deleteDistrict(id, nombre);
  }

  removeCity(city: string): void {
    if (confirm(`¿Seguro que deseas quitar la ciudad "${city}" y todos sus distritos de la cobertura?`)) {
      this.store.deleteCity(city);
    }
  }

  saveConfig(): void {
    if (this.configForm.invalid) return;
    const v = this.configForm.getRawValue();
    this.api.updateAdminConfig({
      commissionPercent: Number(v.commissionPercent),
      maxContraofertasPorParte: Number(v.maxContraofertasPorParte),
      vigenciaOfertaMinutos: Number(v.vigenciaOfertaMinutos),
      minPresupuestoPlataforma: Number(v.minPresupuestoPlataforma),
      maxPresupuestoPlataforma: Number(v.maxPresupuestoPlataforma),
      weightDistance: Number(v.weightDistance),
      weightRating: Number(v.weightRating),
      weightAcceptanceRate: Number(v.weightAcceptanceRate),
      weightResponseTime: Number(v.weightResponseTime),
      broadcastTopN: Number(v.broadcastTopN),
      broadcastTimeoutMinutes: Number(v.broadcastTimeoutMinutes),
      broadcastInitialRadiusKm: Number(v.broadcastInitialRadiusKm),
      broadcastExpandedRadiusKm: Number(v.broadcastExpandedRadiusKm),
      travelBufferMinutes: Number(v.travelBufferMinutes),
      estimatedServiceDurationMinutes: Number(v.estimatedServiceDurationMinutes),
      cancelFreeWindowMinutes: Number(v.cancelFreeWindowMinutes),
      cancelPartialWindowMinutes: Number(v.cancelPartialWindowMinutes),
      cancelPartialPenaltyPercent: Number(v.cancelPartialPenaltyPercent),
      cancelLatePenaltyPercent: Number(v.cancelLatePenaltyPercent),
      noShowGraceMinutes: Number(v.noShowGraceMinutes),
      noShowMaxStrikes: Number(v.noShowMaxStrikes),
      noShowSuspensionDays: Number(v.noShowSuspensionDays),
      clientNoShowVisitFee: Number(v.clientNoShowVisitFee),
      clientNoShowMaxDistanceMeters: Number(v.clientNoShowMaxDistanceMeters),
      cancellationPolicy: v.cancellationPolicy,
      dataProtectionText: v.dataProtectionText,
    }).subscribe({
      next: () => {
        this.store.updatePlatformConfig({
          commissionPercent: Number(v.commissionPercent),
          maxContraofertasPorParte: Number(v.maxContraofertasPorParte),
          vigenciaOfertaMinutos: Number(v.vigenciaOfertaMinutos),
          minPresupuestoPlataforma: Number(v.minPresupuestoPlataforma),
          maxPresupuestoPlataforma: Number(v.maxPresupuestoPlataforma),
          categories: this.store.config().categories,
          coverageZones: this.store.config().coverageZones,
          cancellationPolicy: v.cancellationPolicy,
          dataProtectionText: v.dataProtectionText,
        });
      },
      error: () => this.store.pushToast('error', 'No se pudo guardar la configuración en el servidor.'),
    });
  }

  onAuditFilterChange(actor: string, action: string): void {
    this.auditActorFilter.set(actor);
    this.auditActionFilter.set(action);
    this.auditPage.set(0);
    this.loadAuditPage();
  }

  changeAuditPage(delta: number): void {
    const next = Math.max(0, Math.min(this.auditTotalPages() - 1, this.auditPage() + delta));
    this.auditPage.set(next);
    this.loadAuditPage();
  }

  loadAuditPage(): void {
    if (!this.store.isAuthenticated()) {
      this.auditTotalElements.set(this.store.auditLogs().length);
      this.auditTotalPages.set(Math.max(1, Math.ceil(this.store.auditLogs().length / this.auditSize())));
      return;
    }
    this.api
      .getAdminAuditPaged({
        page: this.auditPage(),
        size: this.auditSize(),
        actor: this.auditActorFilter(),
        accion: this.auditActionFilter(),
      })
      .subscribe({
        next: (res) => {
          this.remoteAuditItems.set(
            (res.content ?? []).map((a) => ({
              id: String(a.id),
              actor: a.actor,
              action: a.action,
              target: a.target,
              timestamp: String(a.timestamp ?? '').replace('T', ' ').slice(0, 16),
            })),
          );
          this.auditTotalElements.set(res.totalElements ?? 0);
          this.auditTotalPages.set(Math.max(1, res.totalPages ?? 1));
        },
        error: () => undefined,
      });
  }
}
