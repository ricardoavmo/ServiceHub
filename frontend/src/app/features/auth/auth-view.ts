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
    <section class="auth-shell">
      <div class="auth-container space-y-5" [class.auth-container--wide]="mode() === 'register'">
        <!-- Central Minimalist Card -->
        <div class="sh-card auth-card">
          <!-- Header -->
          <div class="text-center mb-7">
            <div class="w-11 h-11 rounded-xl bg-orange-600 text-white flex items-center justify-center mx-auto">
              <app-icon name="wrench" [size]="20" />
            </div>
            <h1 class="auth-title font-bold text-zinc-900 mt-4 tracking-tight">
              @switch (mode()) {
                @case ('login') {
                  Bienvenido de nuevo
                }
                @case ('register') {
                  Crea tu cuenta
                }
                @case ('recover') {
                  Recuperar acceso
                }
              }
            </h1>
            <p class="auth-subtitle text-zinc-600 mt-1.5">
              @switch (mode()) {
                @case ('login') {
                  Ingresa a tu cuenta de ServiceHub.
                }
                @case ('register') {
                  Elige tu perfil y completa tus datos.
                }
                @case ('recover') {
                  Te enviaremos un enlace a tu correo registrado.
                }
              }
            </p>
          </div>

          <!-- Two-option segmented control -->
          @if (mode() !== 'recover') {
            <div
              role="tablist"
              aria-label="Modo de acceso"
              class="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl mb-6"
            >
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="mode() === 'login'"
                (click)="mode.set('login')"
                class="auth-focus auth-transition flex-1 min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                [class.bg-white]="mode() === 'login'"
                [class.text-zinc-900]="mode() === 'login'"
                [class.shadow-sm]="mode() === 'login'"
                [class.text-zinc-600]="mode() !== 'login'"
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="mode() === 'register'"
                (click)="mode.set('register')"
                class="auth-focus auth-transition flex-1 min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                [class.bg-white]="mode() === 'register'"
                [class.text-zinc-900]="mode() === 'register'"
                [class.shadow-sm]="mode() === 'register'"
                [class.text-zinc-600]="mode() !== 'register'"
              >
                Crear cuenta
              </button>
            </div>
          }

          <!-- LOGIN FORM -->
          @if (mode() === 'login') {
            <form [formGroup]="loginForm" (ngSubmit)="submitLogin()" class="space-y-5" novalidate>
              <div>
                <label for="login-username" class="block text-sm font-medium text-zinc-700 mb-2">
                  Usuario
                </label>
                <input
                  id="login-username"
                  type="text"
                  formControlName="username"
                  autocomplete="username"
                  placeholder="cliente, tecnico o admin"
                  [attr.aria-invalid]="loginForm.controls.username.touched && !!loginForm.controls.username.errors"
                  class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                />
                <div aria-live="polite">
                  @if (loginForm.controls.username.touched && loginForm.controls.username.errors) {
                    <p class="text-xs text-rose-600 mt-1.5">Ingresa tu usuario.</p>
                  }
                </div>
              </div>

              <div>
                <label for="login-pass" class="block text-sm font-medium text-zinc-700 mb-2">
                  Contraseña
                </label>
                <div class="relative">
                  <input
                    id="login-pass"
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="current-password"
                    placeholder="Mínimo 6 caracteres"
                    [attr.aria-invalid]="loginForm.controls.password.touched && !!loginForm.controls.password.errors"
                    class="auth-input w-full min-h-[48px] pl-4 pr-12 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                  />
                  <button
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                    [attr.aria-pressed]="showPassword()"
                    class="auth-focus absolute right-0 top-0 h-full min-w-[48px] min-h-[48px] flex items-center justify-center text-zinc-500 hover:text-zinc-800 rounded-r-xl"
                  >
                    @if (showPassword()) {
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                        <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                        <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                        <path d="m2 2 20 20" />
                      </svg>
                    } @else {
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    }
                  </button>
                </div>
                <div aria-live="polite">
                  @if (loginForm.controls.password.touched && loginForm.controls.password.errors) {
                    <p class="text-xs text-rose-600 mt-1.5">Mínimo 6 caracteres.</p>
                  }
                </div>
                <div class="flex justify-end mt-1">
                  <button
                    type="button"
                    (click)="mode.set('recover')"
                    class="auth-focus auth-transition min-h-[44px] px-1 text-xs font-medium text-zinc-600 hover:text-orange-600 transition-colors"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                class="auth-focus w-full min-h-[48px] sh-btn-primary text-base font-semibold"
              >
                Ingresar
              </button>

              <!-- Collapsible demo accounts (closed by default) -->
              <details class="auth-demo pt-4 border-t border-zinc-100">
                <summary class="auth-focus min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer select-none list-none">
                  <span>Probar con una cuenta demo</span>
                  <app-icon name="chevron-right" [size]="14" customClass="text-zinc-400" />
                </summary>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                  <button
                    type="button"
                    (click)="fillDemo('cliente', 'cliente123', 'cliente')"
                    class="auth-focus auth-transition min-h-[44px] px-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors"
                  >
                    Demo Cliente
                  </button>
                  <button
                    type="button"
                    (click)="fillDemo('tecnico', 'tecnico123', 'profesional')"
                    class="auth-focus auth-transition min-h-[44px] px-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors"
                  >
                    Demo Técnico
                  </button>
                  <button
                    type="button"
                    (click)="fillDemo('admin', 'admin123', 'admin')"
                    class="auth-focus auth-transition min-h-[44px] px-3 py-2 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition-colors"
                  >
                    Demo Admin
                  </button>
                </div>
              </details>
            </form>
          }

          <!-- REGISTER FORM -->
          @if (mode() === 'register') {
            <form [formGroup]="registerForm" (ngSubmit)="submitRegister()" class="space-y-6" novalidate>
              <!-- Role selector -->
              <div>
                <span class="block text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2.5">
                  Tipo de cuenta
                </span>
                <div class="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    (click)="selectedRole.set('cliente')"
                    class="auth-focus auth-transition min-h-[48px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                    [class.border-orange-600]="selectedRole() === 'cliente'"
                    [class.bg-orange-50]="selectedRole() === 'cliente'"
                    [class.text-orange-800]="selectedRole() === 'cliente'"
                    [class.border-zinc-200]="selectedRole() !== 'cliente'"
                    [class.text-zinc-700]="selectedRole() !== 'cliente'"
                  >
                    <app-icon name="user" [size]="16" />
                    <span>Cliente</span>
                  </button>
                  <button
                    type="button"
                    (click)="selectedRole.set('profesional')"
                    class="auth-focus auth-transition min-h-[48px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                    [class.border-orange-600]="selectedRole() === 'profesional'"
                    [class.bg-orange-50]="selectedRole() === 'profesional'"
                    [class.text-orange-800]="selectedRole() === 'profesional'"
                    [class.border-zinc-200]="selectedRole() !== 'profesional'"
                    [class.text-zinc-700]="selectedRole() !== 'profesional'"
                  >
                    <app-icon name="wrench" [size]="16" />
                    <span>Profesional</span>
                  </button>
                </div>
              </div>

              <!-- Section 1: Cuenta -->
              <div class="space-y-4">
                <h2 class="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Cuenta
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="reg-username" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Usuario
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      formControlName="username"
                      autocomplete="username"
                      placeholder="ej. luis.paredes"
                      [attr.aria-invalid]="registerForm.controls.username.touched && !!registerForm.controls.username.errors"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                    <div aria-live="polite">
                      @if (registerForm.controls.username.touched && registerForm.controls.username.errors) {
                        <p class="text-xs text-rose-600 mt-1">Mínimo 3 caracteres.</p>
                      }
                    </div>
                  </div>

                  <div>
                    <label for="reg-email" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Correo electrónico
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      formControlName="email"
                      autocomplete="email"
                      placeholder="usuario@correo.pe"
                      [attr.aria-invalid]="registerForm.controls.email.touched && !!registerForm.controls.email.errors"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                    <div aria-live="polite">
                      @if (registerForm.controls.email.touched && registerForm.controls.email.errors) {
                        <p class="text-xs text-rose-600 mt-1">Correo inválido.</p>
                      }
                    </div>
                  </div>
                </div>

                <div>
                  <label for="reg-pass" class="block text-sm font-medium text-zinc-700 mb-1.5">
                    Contraseña
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    formControlName="password"
                    autocomplete="new-password"
                    placeholder="Mínimo 6 caracteres"
                    [attr.aria-invalid]="registerForm.controls.password.touched && !!registerForm.controls.password.errors"
                    class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                  />
                  <div aria-live="polite">
                    @if (registerForm.controls.password.touched && registerForm.controls.password.errors) {
                      <p class="text-xs text-rose-600 mt-1">Mínimo 6 caracteres.</p>
                    }
                  </div>
                </div>
              </div>

              <!-- Section 2: Datos personales -->
              <div class="pt-5 border-t border-zinc-200 space-y-4">
                <h2 class="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Datos personales
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="reg-name" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Nombre completo
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      formControlName="name"
                      autocomplete="name"
                      placeholder="Ej. Luis Paredes Quispe"
                      [attr.aria-invalid]="registerForm.controls.name.touched && !!registerForm.controls.name.errors"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                    <div aria-live="polite">
                      @if (registerForm.controls.name.touched && registerForm.controls.name.errors) {
                        <p class="text-xs text-rose-600 mt-1">Mínimo 3 letras.</p>
                      }
                    </div>
                  </div>

                  <div>
                    <label for="reg-dni" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      DNI
                    </label>
                    <input
                      id="reg-dni"
                      type="text"
                      formControlName="dni"
                      placeholder="8 dígitos"
                      [attr.aria-invalid]="registerForm.controls.dni.touched && !!registerForm.controls.dni.errors"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                    <div aria-live="polite">
                      @if (registerForm.controls.dni.touched && registerForm.controls.dni.errors) {
                        <p class="text-xs text-rose-600 mt-1">Mínimo 8 dígitos.</p>
                      }
                    </div>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label for="reg-phone" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Teléfono celular
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      formControlName="phone"
                      autocomplete="tel"
                      placeholder="+51 987 654 321"
                      [attr.aria-invalid]="registerForm.controls.phone.touched && !!registerForm.controls.phone.errors"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                    <div aria-live="polite">
                      @if (registerForm.controls.phone.touched && registerForm.controls.phone.errors) {
                        <p class="text-xs text-rose-600 mt-1">Mínimo 9 dígitos.</p>
                      }
                    </div>
                  </div>

                  <div>
                    <label for="reg-district" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Distrito base
                    </label>
                    <select
                      id="reg-district"
                      formControlName="district"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 bg-white focus:border-orange-500"
                    >
                      @for (dist of store.config().coverageZones; track dist) {
                        <option [value]="dist">{{ dist }}</option>
                      }
                    </select>
                  </div>
                </div>

                @if (selectedRole() === 'cliente') {
                  <div>
                    <label for="reg-address" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Dirección de domicilio
                    </label>
                    <input
                      id="reg-address"
                      type="text"
                      formControlName="address"
                      autocomplete="street-address"
                      placeholder="Av. Larco 450, Dpto 301"
                      class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    />
                  </div>
                }
              </div>

              <!-- Section 3: Profesional (conditional) -->
              @if (selectedRole() === 'profesional') {
                <div class="pt-5 border-t border-zinc-200 space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      Perfil profesional y documentos
                    </h2>
                    <span class="text-xs text-fuchsia-700 font-medium">Pasa a revisión del Admin</span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="sm:col-span-2">
                      <label for="reg-spec" class="block text-sm font-medium text-zinc-700 mb-1.5">
                        Especialidad principal
                      </label>
                      <select
                        id="reg-spec"
                        formControlName="specialty"
                        class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 bg-white focus:border-orange-500"
                      >
                        @for (cat of store.config().categories; track cat) {
                          <option [value]="cat">{{ cat }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label for="reg-exp" class="block text-sm font-medium text-zinc-700 mb-1.5">
                        Años de experiencia
                      </label>
                      <input
                        id="reg-exp"
                        type="number"
                        formControlName="yearsExperience"
                        min="1"
                        max="50"
                        class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label for="reg-rate" class="block text-sm font-medium text-zinc-700 mb-1.5">
                        Tarifa base (S/)
                      </label>
                      <input
                        id="reg-rate"
                        type="number"
                        formControlName="baseRate"
                        min="30"
                        max="500"
                        class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 focus:border-orange-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label for="reg-bio" class="block text-sm font-medium text-zinc-700 mb-1.5">
                      Descripción técnica y experiencia
                    </label>
                    <textarea
                      id="reg-bio"
                      rows="2"
                      formControlName="bio"
                      placeholder="Detalla tus herramientas, certificaciones y reparaciones..."
                      [attr.aria-invalid]="registerForm.controls.bio.touched && !!registerForm.controls.bio.errors"
                      class="auth-input w-full px-4 py-3 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                    ></textarea>
                    <div aria-live="polite">
                      @if (registerForm.controls.bio.touched && registerForm.controls.bio.errors) {
                        <p class="text-xs text-rose-600 mt-1">Mínimo 15 caracteres.</p>
                      }
                    </div>
                  </div>

                  <!-- Simulated Document Uploads -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">DNI vigente</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().dni }}</p>
                      </div>
                      <label class="auth-focus min-h-[44px] px-3 inline-flex items-center rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('dni', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Antecedentes policiales</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().police }}</p>
                      </div>
                      <label class="auth-focus min-h-[44px] px-3 inline-flex items-center rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('police', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Certificado especialidad</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().cert }}</p>
                      </div>
                      <label class="auth-focus min-h-[44px] px-3 inline-flex items-center rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('cert', $event)" />
                      </label>
                    </div>

                    <div class="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Foto perfil / rostro</p>
                        <p class="text-zinc-500 truncate">{{ docFiles().photo }}</p>
                      </div>
                      <label class="auth-focus min-h-[44px] px-3 inline-flex items-center rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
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
                      <span>Código 492018 verificado</span>
                    </p>
                  } @else {
                    <p class="text-zinc-500 mt-0.5">Pulsa para validar tu código OTP</p>
                  }
                </div>
                <button
                  type="button"
                  (click)="otpVerified.set(true)"
                  class="auth-focus auth-transition min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors"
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

              <button
                type="submit"
                class="auth-focus w-full min-h-[48px] sh-btn-primary text-base font-semibold"
              >
                {{
                  selectedRole() === 'profesional'
                    ? 'Enviar registro a revisión'
                    : 'Registrar cuenta'
                }}
              </button>
            </form>
          }

          <!-- RECOVER PASSWORD -->
          @if (mode() === 'recover') {
            <form [formGroup]="recoverForm" (ngSubmit)="submitRecover()" class="space-y-5" novalidate>
              <div>
                <label for="rec-email" class="block text-sm font-medium text-zinc-700 mb-2">
                  Correo electrónico
                </label>
                <input
                  id="rec-email"
                  type="email"
                  formControlName="email"
                  autocomplete="email"
                  placeholder="usuario@correo.pe"
                  [attr.aria-invalid]="recoverForm.controls.email.touched && !!recoverForm.controls.email.errors"
                  class="auth-input w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500"
                />
                <div aria-live="polite">
                  @if (recoverForm.controls.email.touched && recoverForm.controls.email.errors) {
                    <p class="text-xs text-rose-600 mt-1.5">Ingresa un correo válido.</p>
                  }
                </div>
              </div>

              <div aria-live="polite">
                @if (recoverSent()) {
                  <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                    <app-icon name="check-circle" [size]="16" customClass="shrink-0" />
                    <span>Enlace enviado a {{ recoverForm.controls.email.value }} (simulado).</span>
                  </div>
                }
              </div>

              <button
                type="submit"
                class="auth-focus w-full min-h-[48px] sh-btn-primary text-base font-semibold"
              >
                Enviar enlace
              </button>

              <div class="text-center">
                <button
                  type="button"
                  (click)="mode.set('login')"
                  class="auth-focus auth-transition min-h-[44px] px-3 text-xs font-medium text-zinc-600 hover:text-orange-600 inline-flex items-center gap-1.5 transition-colors"
                >
                  <app-icon name="arrow-left" [size]="14" />
                  <span>Volver</span>
                </button>
              </div>
            </form>
          }
        </div>

        <!-- Single-line trust indicator -->
        <p class="text-xs text-zinc-500 flex items-center justify-center gap-1.5 text-center px-2">
          <app-icon name="shield-check" [size]="15" customClass="text-orange-600 shrink-0" />
          <span>Profesionales con identidad y documentos verificados</span>
        </p>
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
  readonly showPassword = signal<boolean>(false);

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
