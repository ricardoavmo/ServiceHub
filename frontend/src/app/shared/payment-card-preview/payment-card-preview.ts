import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type CardBrand = 'visa' | 'mastercard' | 'amex' | 'diners' | 'discover' | null;

@Component({
  selector: 'app-payment-card-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card-scene {
      perspective: 1100px;
    }
    .card-inner {
      position: relative;
      width: 100%;
      height: 196px;
      transform-style: preserve-3d;
      transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .card-inner.is-flipped {
      transform: rotateY(180deg);
    }
    .card-face {
      position: absolute;
      inset: 0;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      border-radius: 1.1rem;
      overflow: hidden;
    }
    .card-back {
      transform: rotateY(180deg);
    }
    .card-sheen {
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 82% 14%, rgba(255, 255, 255, 0.16), transparent 52%),
        linear-gradient(125deg, rgba(255, 255, 255, 0.08) 0%, transparent 46%);
      pointer-events: none;
    }
  `,
  template: `
    <div class="card-scene max-w-sm mx-auto w-full select-none">
      <div class="card-inner" [class.is-flipped]="flipped()">
        <!-- FRONT -->
        <div
          class="card-face p-5 text-white shadow-xl flex flex-col justify-between transition-all duration-500"
          [class]="cardBgClass()"
        >
          <div class="card-sheen"></div>

          <!-- Top Row: EMV Chip + Contactless + Recognized Brand Logo -->
          <div class="relative z-10 flex items-center justify-between h-9">
            <div class="flex items-center gap-2.5">
              <div class="w-11 h-8 rounded-md bg-gradient-to-br from-amber-100 via-amber-300 to-amber-500 border border-amber-200/70 relative overflow-hidden shadow-inner">
                <div class="absolute inset-x-0 top-1/2 h-[1px] bg-amber-900/30"></div>
                <div class="absolute inset-y-0 left-1/3 w-[1px] bg-amber-900/30"></div>
                <div class="absolute inset-y-0 right-1/3 w-[1px] bg-amber-900/30"></div>
              </div>
              <!-- Contactless icon -->
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="text-white/55">
                <path d="M8.5 16.5a5 5 0 0 1 0-9" />
                <path d="M12 19a9 9 0 0 1 0-14" />
                <path d="M15.5 21.5a13 13 0 0 1 0-19" />
              </svg>
            </div>

            <!-- Brand Logo (only rendered if BIN matches a known brand) -->
            @switch (cardBrand()) {
              @case ('mastercard') {
                <div class="flex items-center gap-1.5" aria-label="Mastercard">
                  <svg width="42" height="26" viewBox="0 0 42 26" fill="none">
                    <circle cx="15" cy="13" r="10" fill="#EB001B" />
                    <circle cx="27" cy="13" r="10" fill="#F79E1B" fill-opacity="0.92" />
                  </svg>
                </div>
              }
              @case ('visa') {
                <span class="text-xl font-black italic tracking-tight text-white drop-shadow-sm">
                  VISA
                </span>
              }
              @case ('amex') {
                <span class="px-2 py-0.5 rounded bg-white/15 border border-white/30 text-xs font-extrabold tracking-widest">
                  AMEX
                </span>
              }
              @case ('diners') {
                <span class="text-xs font-extrabold tracking-widest uppercase text-white/95">
                  DINERS CLUB
                </span>
              }
              @case ('discover') {
                <span class="text-xs font-extrabold tracking-widest uppercase text-amber-300">
                  DISCOVER
                </span>
              }
            }
          </div>

          <!-- Card Number -->
          <div class="relative z-10 py-1">
            <p class="font-mono-tabular text-lg sm:text-[1.22rem] font-bold tracking-[0.18em] text-white drop-shadow-sm">
              {{ formattedNumber() }}
            </p>
          </div>

          <!-- Footer: Cardholder & Expiry -->
          <div class="relative z-10 flex items-end justify-between gap-4">
            <div class="min-w-0">
              <p class="text-[9px] uppercase tracking-[0.14em] text-white/60 mb-0.5">Titular</p>
              <p class="text-xs font-bold uppercase tracking-wider truncate text-white/95">
                {{ displayHolder() }}
              </p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-[9px] uppercase tracking-[0.14em] text-white/60 mb-0.5">Vence</p>
              <p class="font-mono-tabular text-xs font-bold tracking-wider text-white/95">
                {{ displayExpiry() }}
              </p>
            </div>
          </div>
        </div>

        <!-- BACK -->
        <div
          class="card-face card-back text-white shadow-xl flex flex-col justify-between transition-all duration-500"
          [class]="cardBgClass()"
        >
          <div class="w-full h-11 bg-black/85 mt-5"></div>

          <div class="px-5 space-y-1.5">
            <p class="text-[10px] uppercase tracking-wider text-white/70 text-right">
              Código de seguridad (CVV)
            </p>
            <div class="h-9 rounded-lg bg-white/95 px-3 flex items-center justify-end shadow-inner">
              <span class="font-mono-tabular text-sm font-extrabold tracking-[0.25em] text-zinc-900">
                {{ displayCvv() }}
              </span>
            </div>
          </div>

          <div class="px-5 pb-4 flex items-center justify-between text-[10px] text-white/60">
            <span>Pago cifrado</span>
            @if (cardBrand(); as brand) {
              <span class="font-bold uppercase tracking-wider text-white/90">{{ brand }}</span>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PaymentCardPreview {
  readonly cardNumber = input<string>('');
  readonly cardHolder = input<string>('');
  readonly expiry = input<string>('');
  readonly cvv = input<string>('');
  readonly flipped = input<boolean>(false);

  readonly cardBrand = computed<CardBrand>(() => {
    const digits = this.cardNumber().replace(/\D/g, '');
    if (!digits) return null;
    if (/^4/.test(digits)) return 'visa';
    if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) {
      return 'mastercard';
    }
    if (/^3[47]/.test(digits)) return 'amex';
    if (/^(30[0-5]|36|38)/.test(digits)) return 'diners';
    if (/^(6011|65)/.test(digits)) return 'discover';
    return null;
  });

  readonly cardBgClass = computed(() => {
    switch (this.cardBrand()) {
      case 'visa':
        return 'bg-gradient-to-br from-slate-900 via-blue-950 to-sky-900';
      case 'mastercard':
        return 'bg-gradient-to-br from-zinc-950 via-zinc-900 to-orange-800';
      case 'amex':
        return 'bg-gradient-to-br from-zinc-900 via-emerald-950 to-teal-900';
      case 'diners':
        return 'bg-gradient-to-br from-zinc-900 via-slate-800 to-zinc-700';
      case 'discover':
        return 'bg-gradient-to-br from-zinc-900 via-amber-950 to-orange-700';
      default:
        return 'bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-700';
    }
  });

  readonly formattedNumber = computed(() => {
    const digits = this.cardNumber().replace(/\D/g, '').slice(0, 16);
    const padded = digits.padEnd(16, '•');
    return `${padded.slice(0, 4)} ${padded.slice(4, 8)} ${padded.slice(8, 12)} ${padded.slice(12, 16)}`;
  });

  readonly displayHolder = computed(() => {
    const clean = this.cardHolder().trim();
    return clean.length > 0 ? clean : 'NOMBRE DEL TITULAR';
  });

  readonly displayExpiry = computed(() => {
    const clean = this.expiry().trim();
    return clean.length > 0 ? clean : 'MM/AA';
  });

  readonly displayCvv = computed(() => {
    const digits = this.cvv().replace(/\D/g, '').slice(0, 4);
    return digits.length > 0 ? digits : '•••';
  });
}
