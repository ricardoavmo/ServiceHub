import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AppIcon } from '../../shared/icon/icon';

const passwordsMatchValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const pass = group.get('newPassword')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!pass || !confirm) return null;
  return pass === confirm ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="min-h-screen bg-zinc-50 flex items-center justify-center px-4 py-10">
      <div class="w-full max-w-md bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div class="text-center space-y-2">
          <div class="w-11 h-11 rounded-xl bg-orange-600 text-white flex items-center justify-center mx-auto shadow-sm">
            <app-icon name="lock" [size]="20" />
          </div>
          <h1 class="text-2xl font-extrabold text-zinc-900 tracking-tight">
            Crear nueva contraseña
          </h1>
          <p class="text-xs text-zinc-500">
            Ingresa una contraseña segura de al menos 8 caracteres, incluyendo una letra y un número.
          </p>
        </div>

        @if (!token()) {
          <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-2">
            <p class="font-semibold">Enlace incompleto o inválido</p>
            <p>No se encontró el token de recuperación en la URL. Solicita un nuevo enlace desde la pantalla de acceso.</p>
          </div>
          <a
            routerLink="/acceso"
            class="w-full min-h-[44px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
          >
            <span>Volver a iniciar sesión</span>
          </a>
        } @else if (successMessage()) {
          <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-1">
            <p class="font-bold">¡Contraseña actualizada!</p>
            <p>{{ successMessage() }}</p>
          </div>
          <a
            routerLink="/acceso"
            class="w-full min-h-[44px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
          >
            <span>Ir a iniciar sesión</span>
          </a>
        } @else {
          <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
            <div>
              <label for="rp-pass" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Nueva contraseña
              </label>
              <input
                id="rp-pass"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="newPassword"
                placeholder="Mínimo 8 caracteres (letras y números)"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
              />
              @if (form.controls.newPassword.touched && form.controls.newPassword.errors) {
                <p class="text-xs text-rose-600 mt-1">
                  La contraseña debe tener al menos 8 caracteres, incluyendo una letra y un número.
                </p>
              }
            </div>

            <div>
              <label for="rp-confirm" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                Confirmar nueva contraseña
              </label>
              <input
                id="rp-confirm"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="confirmPassword"
                placeholder="Repite tu nueva contraseña"
                class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
              />
              @if (form.controls.confirmPassword.touched && form.errors?.['passwordMismatch']) {
                <p class="text-xs text-rose-600 mt-1">Las contraseñas no coinciden.</p>
              }
            </div>

            <label class="inline-flex items-center gap-2 text-xs text-zinc-600 cursor-pointer">
              <input
                type="checkbox"
                class="accent-orange-600"
                [checked]="showPassword()"
                (change)="showPassword.set(!showPassword())"
              />
              <span>Mostrar contraseñas</span>
            </label>

            @if (errorMessage()) {
              <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {{ errorMessage() }}
              </div>
            }

            <button
              type="submit"
              [disabled]="isSubmitting()"
              class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{{ isSubmitting() ? 'Guardando...' : 'Restablecer contraseña' }}</span>
            </button>

            <a
              routerLink="/acceso"
              class="w-full min-h-[40px] text-xs font-semibold text-zinc-600 hover:text-orange-700 inline-flex items-center justify-center"
            >
              ← Volver a iniciar sesión
            </a>
          </form>
        }
      </div>
    </section>
  `,
})
export class ResetPasswordView {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  readonly token = signal(this.route.snapshot.queryParamMap.get('token')?.trim() ?? '');
  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');

  readonly form = this.fb.nonNullable.group(
    {
      newPassword: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/),
        ],
      ],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatchValidator] },
  );

  submit(): void {
    if (this.form.invalid || this.isSubmitting() || !this.token()) {
      this.form.markAllAsTouched();
      return;
    }
    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.api.resetPassword(this.token(), this.form.controls.newPassword.value).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.successMessage.set(
          res.message || 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.',
        );
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.error ||
            err?.error?.message ||
            'El enlace es inválido o ha expirado. Solicita uno nuevo.',
        );
      },
    });
  }
}
