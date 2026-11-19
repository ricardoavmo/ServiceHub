import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ServiceContract } from '../../core/models/servicehub.models';
import { AppIcon } from '../icon/icon';

@Component({
  selector: 'app-contract-detail-summary',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hasTechnicalInfo() || showBreakdownAlways()) {
      <div class="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <app-icon name="clipboard-check" [size]="15" />
            </span>
            <p class="font-bold text-zinc-900">Detalle técnico y montos del servicio</p>
          </div>
          @if (totalExtras() > 0) {
            <span class="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-semibold text-[11px]">
              + S/ {{ totalExtras().toFixed(2) }} adicionales
            </span>
          }
        </div>

        @if (contract().diagnosis) {
          <div class="p-3 rounded-xl bg-white border border-zinc-200 space-y-1">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Diagnóstico técnico
            </p>
            <p class="text-zinc-800 leading-relaxed">{{ contract().diagnosis }}</p>
          </div>
        }

        @if (contract().executionNotes) {
          <div class="p-3 rounded-xl bg-white border border-zinc-200 space-y-1">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Resumen y recomendaciones
            </p>
            <p class="text-zinc-700 leading-relaxed">{{ contract().executionNotes }}</p>
          </div>
        }

        @if (contract().materials.length > 0) {
          <div class="p-3 rounded-xl bg-white border border-zinc-200 space-y-2">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Materiales adicionales ({{ contract().materials.length }})
            </p>
            <div class="divide-y divide-zinc-100">
              @for (mat of contract().materials; track mat.id) {
                <div class="py-1.5 flex items-center justify-between gap-2">
                  <span class="text-zinc-800 font-medium">{{ mat.name }}</span>
                  <span class="font-mono-tabular font-semibold text-zinc-900">
                    S/ {{ mat.cost.toFixed(2) }}
                  </span>
                </div>
              }
            </div>
          </div>
        }

        <!-- Economic breakdown -->
        <div class="p-3 rounded-xl bg-white border border-orange-200 space-y-1.5">
          <div class="flex items-center justify-between text-zinc-600">
            <span>Tarifa acordada del servicio</span>
            <span class="font-mono-tabular font-semibold text-zinc-900">
              S/ {{ contract().agreedAmount.toFixed(2) }}
            </span>
          </div>

          @if (totalExtras() > 0) {
            <div class="flex items-center justify-between text-zinc-600">
              <span>
                {{
                  contract().extraAdjustmentReason || 'Materiales y adicionales'
                }}
              </span>
              <span class="font-mono-tabular font-semibold text-orange-700">
                + S/ {{ totalExtras().toFixed(2) }}
              </span>
            </div>
          }

          <div class="flex items-center justify-between pt-2 border-t border-zinc-100 text-sm">
            <span class="font-bold text-zinc-900">Total a pagar</span>
            <span class="font-mono-tabular font-extrabold text-orange-700">
              S/ {{ grandTotal().toFixed(2) }}
            </span>
          </div>
        </div>
      </div>
    }
  `,
})
export class ContractDetailSummary {
  readonly contract = input.required<ServiceContract>();
  readonly showBreakdownAlways = input<boolean>(false);

  readonly materialsSum = computed(() =>
    this.contract().materials.reduce((acc, m) => acc + (Number(m.cost) || 0), 0),
  );

  readonly totalExtras = computed(() => {
    const c = this.contract();
    return Math.max(c.extraAdjustmentAmount || 0, this.materialsSum());
  });

  readonly grandTotal = computed(() => {
    const base = Math.max(0, this.contract().agreedAmount || 0);
    return Math.round((base + this.totalExtras()) * 100) / 100;
  });

  readonly hasTechnicalInfo = computed(() => {
    const c = this.contract();
    return Boolean(
      (c.diagnosis && c.diagnosis.trim().length > 0) ||
        (c.executionNotes && c.executionNotes.trim().length > 0) ||
        c.materials.length > 0 ||
        this.totalExtras() > 0,
    );
  });
}
