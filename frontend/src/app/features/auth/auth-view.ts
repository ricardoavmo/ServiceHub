import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { UserRole } from '../../core/models/servicehub.models';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

@Component({
  selector: 'app-auth-view',
  imports: [ReactiveFormsModule, AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth-view.scss',
  template: `
    <section class="auth-shell py-6 px-4 sm:px-6">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <!-- Left narrative & trust overview -->
        <div class="lg:col-span-5 space-y-6">
          <div>
            <p class="text-xs font-semibold text-fuchsia-700 tracking-wide">
              Acceso unificado · Verificación biométrica y documental
            </p>
            <h1 class="text-2xl sm:text-3xl font-bold text-zinc-900 mt-2">
              Ingresa o registra tu cuenta en ServiceHub
            </h1>
            <p class="text-sm text-zinc-600 mt-3 leading-relaxed">
              Los técnicos pasan por validación documental (DNI, antecedentes policiales y certificados de especialidad) antes de aparecer en el catálogo público.
            </p>
          </div>

          <div class="sh-card p-5 space-y-4">
            <h2 class="text-sm font-bold text-zinc-900">Flujo rápido de verificación</h2>
            <div class="space-y-3 text-xs text-zinc-600">
              <div class="flex items-start gap-3">
                <app-icon name="shield-check" [size]="18" customClass="text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <p class="font-semibold text-zinc-800">Profesionales verificados</p>
                  <p>Al registrarse como profesional, su perfil queda "Pendiente de aprobación" hasta validación del administrador.</p>
                </div>
              </div>
              <div class="flex items-start gap-3">
                <app-icon name="lock" [size]="18" customClass="text-fuchsia-700 shrink-0 mt-0.5" />
                <div>
                  <p class="font-semibold text-zinc-800">Verificación de correo y celular</p>
                  <p>Código de seguridad simulado (OTP) y recuperación de acceso sin contraseñas expuestas.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right interactive auth card -->
        <div class="lg:col-span-7 sh-card p-6 sm:p-8">
          <!-- Mode tabs -->
          <div class="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl mb-6">
            <button
              type="button"
              (click)="mode.set('login')"
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              [class.bg-white]="mode() === 'login'"
              [class.text-zinc-900]="mode() === 'login'"
              [class.shadow-sm]="mode() === 'login'"
              [class.text-zinc-600]="mode() !== 'login'"
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              (click)="mode.set('register')"
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              [class.bg-white]="mode() === 'register'"
              [class.text-zinc-900]="mode() === 'register'"
              [class.shadow-sm]="mode() === 'register'"
              [class.text-zinc-600]="mode() !== 'register'"
            >
              Crear cuenta
            </button>
            <button
              type="button"
              (click)="mode.set('recover')"
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              [class.bg-white]="mode() === 'recover'"
              [class.text-zinc-900]="mode() === 'recover'"
              [class.shadow-sm]="mode() === 'recover'"
              [class.text-zinc-600]="mode() !== 'recover'"
            >
              Recuperar clave
            </button>
          </div>

          <!-- Role selector (only for registration; login role comes from JWT) -->
          @if (mode() === 'register') {
            <div class="mb-6">
              <span class="block text-xs font-semibold text-zinc-700 mb-2">Tipo de cuenta a registrar</span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="selectedRole.set('cliente')"
                  class="min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  [class.border-orange-600]="selectedRole() === 'cliente'"
                  [class.bg-orange-50]="selectedRole() === 'cliente'"
                  [class.text-orange-800]="selectedRole() === 'cliente'"
                  [class.border-zinc-200]="selectedRole() !== 'cliente'"
                  [class.text-zinc-700]="selectedRole() !== 'cliente'"
                >
                  <app-icon name="user" [size]="15" />
                  <span>Cliente</span>
                </button>
                <button
                  type="button"
                  (click)="selectedRole.set('profesional')"
                  class="min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  [class.border-orange-600]="selectedRole() === 'profesional'"
                  [class.bg-orange-50]="selectedRole() === 'profesional'"
                  [class.text-orange-800]="selectedRole() === 'profesional'"
                  [class.border-zinc-200]="selectedRole() !== 'profesional'"
                  [class.text-zinc-700]="selectedRole() !== 'profesional'"
                >
                  <app-icon name="wrench" [size]="15" />
                  <span>Profesional</span>
                </button>
              </div>
            </div>
          }

          <!-- LOGIN FORM -->
          @if (mode() === 'login') {
            <form [formGroup]="loginForm" (ngSubmit)="submitLogin()" class="space-y-4">
              <div>
                <label for="login-username" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Usuario
                </label>
                <input
                  id="login-username"
                  type="text"
                  formControlName="username"
                  placeholder="cliente, tecnico o admin"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                />
                @if (loginForm.controls.username.touched && loginForm.controls.username.errors) {
                  <p class="text-xs text-rose-600 mt-1">Ingresa tu nombre de usuario.</p>
                }
              </div>

              <div>
                <label for="login-pass" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Contraseña
                </label>
                <input
                  id="login-pass"
                  type="password"
                  formControlName="password"
                  placeholder="Mínimo 6 caracteres"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                />
                @if (loginForm.controls.password.touched && loginForm.controls.password.errors) {
                  <p class="text-xs text-rose-600 mt-1">La contraseña debe tener al menos 6 caracteres.</p>
                }
              </div>

              <div class="flex flex-wrap gap-2 text-xs">
                <button type="button" (click)="fillDemo('cliente', 'cliente123', 'cliente')" class="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700">
                  Demo Cliente
                </button>
                <button type="button" (click)="fillDemo('tecnico', 'tecnico123', 'profesional')" class="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700">
                  Demo Técnico
                </button>
                <button type="button" (click)="fillDemo('admin', 'admin123', 'admin')" class="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700">
                  Demo Admin
                </button>
              </div>

              <button
                type="submit"
                class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="log-in" [size]="17" />
                <span>Ingresar</span>
              </button>
            </form>
          }

          <!-- REGISTER FORM -->
          @if (mode() === 'register') {
            <form [formGroup]="registerForm" (ngSubmit)="submitRegister()" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="reg-username" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Nombre de usuario
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    formControlName="username"
                    placeholder="ej. luis.paredes"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.username.touched && registerForm.controls.username.errors) {
                    <p class="text-xs text-rose-600 mt-1">Usuario de 3 a 30 caracteres (letras, números, . o _).</p>
                  }
                </div>

                <div>
                  <label for="reg-dni" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    DNI
                  </label>
                  <input
                    id="reg-dni"
                    type="text"
                    formControlName="dni"
                    placeholder="8 dígitos"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.dni.touched && registerForm.controls.dni.errors) {
                    <p class="text-xs text-rose-600 mt-1">DNI obligatorio (mínimo 8 dígitos).</p>
                  }
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="reg-name" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Nombre completo
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    formControlName="name"
                    placeholder="Ej. Luis Paredes Quispe"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.name.touched && registerForm.controls.name.errors) {
                    <p class="text-xs text-rose-600 mt-1">Nombre requerido (mínimo 3 letras).</p>
                  }
                </div>

                <div>
                  <label for="reg-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Teléfono celular
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    formControlName="phone"
                    placeholder="+51 987 654 321"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.phone.touched && registerForm.controls.phone.errors) {
                    <p class="text-xs text-rose-600 mt-1">Teléfono válido requerido (mínimo 9 dígitos).</p>
                  }
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="reg-email" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Correo electrónico
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    formControlName="email"
                    placeholder="usuario@correo.pe"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.email.touched && registerForm.controls.email.errors) {
                    <p class="text-xs text-rose-600 mt-1">Formato de correo inválido.</p>
                  }
                </div>

                <div>
                  <label for="reg-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Distrito base
                  </label>
                  <select
                    id="reg-district"
                    formControlName="district"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
                  >
                    @for (dist of store.config().coverageZones; track dist) {
                      <option [value]="dist">{{ dist }}</option>
                    }
                  </select>
                </div>
              </div>

              @if (selectedRole() === 'cliente') {
                <div>
                  <label for="reg-address" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Dirección de domicilio
                  </label>
                  <input
                    id="reg-address"
                    type="text"
                    formControlName="address"
                    placeholder="Av. Larco 450, Dpto 301"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>
              }

              @if (selectedRole() === 'profesional') {
                <div class="pt-3 border-t border-zinc-200 space-y-4">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-zinc-900">Especialidad y documentación obligatoria</span>
                    <span class="text-xs text-fuchsia-700 font-medium">Pasa a revisión del Admin</span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label for="reg-spec" class="block text-xs font-semibold text-zinc-700 mb-1">
                        Especialidad principal
                      </label>
                      <select
                        id="reg-spec"
                        formControlName="specialty"
                        class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm bg-white"
                      >
                        @for (cat of store.config().categories; track cat) {
                          <option [value]="cat">{{ cat }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label for="reg-exp" class="block text-xs font-semibold text-zinc-700 mb-1">
                        Años experiencia
                      </label>
                      <input
                        id="reg-exp"
                        type="number"
                        formControlName="yearsExperience"
                        min="1"
                        max="50"
                        class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm"
                      />
                    </div>
                    <div>
                      <label for="reg-rate" class="block text-xs font-semibold text-zinc-700 mb-1">
                        Tarifa base (S/)
                      </label>
                      <input
                        id="reg-rate"
                        type="number"
                        formControlName="baseRate"
                        min="30"
                        max="500"
                        class="w-full min-h-[44px] px-3 rounded-xl border border-zinc-200 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label for="reg-bio" class="block text-xs font-semibold text-zinc-700 mb-1">
                      Descripción técnica y experiencia
                    </label>
                    <textarea
                      id="reg-bio"
                      rows="2"
                      formControlName="bio"
                      placeholder="Detalla tus herramientas, certificaciones y tipo de reparaciones..."
                      class="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                    ></textarea>
                    @if (registerForm.controls.bio.touched && registerForm.controls.bio.errors) {
                      <p class="text-xs text-rose-600 mt-1">Describe tu experiencia (mínimo 15 caracteres).</p>
                    }
                  </div>

                  <!-- Simulated Document Uploads -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">DNI vigente</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().dni }}</p>
                      </div>
                      <label class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('dni', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Antecedentes policiales</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().police }}</p>
                      </div>
                      <label class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('police', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Certificado especialidad</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().cert }}</p>
                      </div>
                      <label class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('cert', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Foto perfil / rostro</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().photo }}</p>
                      </div>
                      <label class="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('photo', $event)" />
                      </label>
                    </div>
                  </div>
                </div>
              }

              <!-- OTP Verification Simulation -->
              <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                <div class="text-xs">
                  <p class="font-semibold text-zinc-800">Verificación de correo / teléfono (simulada)</p>
                  @if (otpVerified()) {
                    <p class="text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
                      <app-icon name="check-circle" [size]="14" />
                      <span>Código 492018 verificado correctamente</span>
                    </p>
                  } @else {
                    <p class="text-zinc-500 mt-0.5">Pulsa para validar tu código OTP al instante</p>
                  }
                </div>
                <button
                  type="button"
                  (click)="otpVerified.set(true)"
                  class="px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors"
                  [class.bg-emerald-50]="otpVerified()"
                  [class.border-emerald-200]="otpVerified()"
                  [class.text-emerald-800]="otpVerified()"
                  [class.bg-white]="!otpVerified()"
                  [class.border-zinc-200]="!otpVerified()"
                  [class.text-zinc-800]="!otpVerified()"
                >
                  {{ otpVerified() ? 'Verificado' : 'Enviar y verificar OTP' }}
                </button>
              </div>

              <div>
                <label for="reg-pass" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Contraseña de acceso
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  formControlName="password"
                  placeholder="Mínimo 6 caracteres"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                />
                @if (registerForm.controls.password.touched && registerForm.controls.password.errors) {
                  <p class="text-xs text-rose-600 mt-1">La contraseña debe tener al menos 6 caracteres.</p>
                }
              </div>

              <button
                type="submit"
                class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="check-circle" [size]="17" />
                <span>
                  {{
                    selectedRole() === 'profesional'
                      ? 'Enviar registro y documentos a revisión'
                      : 'Registrar cuenta'
                  }}
                </span>
              </button>
            </form>
          }

          <!-- RECOVER PASSWORD -->
          @if (mode() === 'recover') {
            <form [formGroup]="recoverForm" (ngSubmit)="submitRecover()" class="space-y-4">
              <p class="text-sm text-zinc-600">
                Ingresa tu correo o teléfono registrado para recibir un código temporal de recuperación.
              </p>
              <div>
                <label for="rec-email" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Correo electrónico registrado
                </label>
                <input
                  id="rec-email"
                  type="email"
                  formControlName="email"
                  placeholder="usuario@correo.pe"
                  class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                />
                @if (recoverForm.controls.email.touched && recoverForm.controls.email.errors) {
                  <p class="text-xs text-rose-600 mt-1">Ingresa un correo electrónico válido.</p>
                }
              </div>

              @if (recoverSent()) {
                <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                  <app-icon name="check-circle" [size]="16" />
                  <span>Enlace de restablecimiento enviado a {{ recoverForm.controls.email.value }} (simulado).</span>
                </div>
              }

              <button
                type="submit"
                class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="send" [size]="16" />
                <span>Enviar enlace de recuperación</span>
              </button>
            </form>
          }
        </div>
      </div>
    </section>
  `,
})
export class AuthView {
  readonly store = inject(ServiceHubStore);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register' | 'recover'>('login');
  readonly selectedRole = signal<UserRole>('cliente');
  readonly otpVerified = signal<boolean>(true);
  readonly recoverSent = signal<boolean>(false);

  readonly docFiles = signal({
    dni: 'DNI_escaneado_2026.pdf',
    police: 'Certificado_Antecedentes_PNP.pdf',
    cert: 'Certificado_Especialidad_Tecnica.pdf',
    photo: 'Foto_rostro_verificacion.jpg',
  });

  readonly loginForm = this.fb.nonNullable.group({
    username: ['cliente', [Validators.required, Validators.minLength(3)]],
    password: ['cliente123', [Validators.required, Validators.minLength(6)]],
  });

  readonly registerForm = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3)]],
    dni: ['', [Validators.required, Validators.minLength(8)]],
    name: ['', [Validators.required, Validators.minLength(3)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+0-9\s-]{9,18}$/)]],
    email: ['', [Validators.required, Validators.email]],
    district: ['Miraflores', [Validators.required]],
    address: ['Av. José Pardo 410, Miraflores'],
    specialty: ['Gasfitería'],
    yearsExperience: [4, [Validators.required, Validators.min(1)]],
    baseRate: [85, [Validators.required, Validators.min(30)]],
    bio: [
      'Técnico especialista con experiencia en instalaciones domiciliarias, mantenimiento preventivo y atención rápida.',
      [Validators.required, Validators.minLength(15)],
    ],
    password: ['123456', [Validators.required, Validators.minLength(6)]],
  });

  readonly recoverForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  attachDoc(key: 'dni' | 'police' | 'cert' | 'photo', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.docFiles.update((prev) => ({ ...prev, [key]: file.name }));
  }

  fillDemo(username: string, password: string, role: UserRole): void {
    this.selectedRole.set(role);
    this.loginForm.patchValue({ username, password });
  }

  submitLogin(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const role = this.selectedRole();
    const { username, password } = this.loginForm.getRawValue();
    this.store.loginWithBackend(username, password, role, (actualRole) => {
      const route = actualRole === 'cliente' ? '/cliente' : actualRole === 'profesional' ? '/profesional' : '/admin';
      this.router.navigateByUrl(route);
    });
  }

  submitRegister(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    const val = this.registerForm.getRawValue();
    const role = this.selectedRole();
    const parts = val.name.trim().split(/\s+/);
    const nombre = parts[0] || val.name.trim();
    const apellido = parts.slice(1).join(' ') || 'Usuario';

    const matchedSpec = this.store
      .specialtiesList()
      .find((s) => s.nombre.toLowerCase() === val.specialty.toLowerCase());

    this.store.registerWithBackend(
      {
        username: val.username.trim().toLowerCase(),
        password: val.password,
        rol: role === 'profesional' ? 'TECNICO' : 'CLIENTE',
        nombre,
        apellido,
        dni: val.dni.trim(),
        email: val.email.trim(),
        telefono: val.phone.trim(),
        direccion: val.address,
        distrito: val.district,
        especialidadId: role === 'profesional' ? (matchedSpec?.id ?? 1) : undefined,
      },
      (pendingApproval) => {
        if (pendingApproval) {
          this.mode.set('login');
        } else {
          this.router.navigateByUrl('/cliente');
        }
      },
    );
  }

  submitRecover(): void {
    if (this.recoverForm.invalid) {
      this.recoverForm.markAllAsTouched();
      return;
    }
    this.recoverSent.set(true);
  }
}
