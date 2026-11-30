import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { UserRole } from '../../core/models/servicehub.models';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ApiService } from '../../core/services/api.service';
import { ServiceHubStore } from '../../core/services/servicehub-store';
import { AppIcon } from '../../shared/icon/icon';

const passwordsMatchValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const pass = group.get('password')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!pass || !confirm) return null;
  return pass === confirm ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-auth-view',
  imports: [ReactiveFormsModule, AppIcon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './auth-view.scss',
  template: `
    <section class="auth-viewport grid grid-cols-1 lg:grid-cols-12">
      <!-- Left half: Full-height Corporate Memphis / Alegria editorial panel -->
      <aside class="lg:col-span-6 auth-hero-panel px-6 py-8 sm:px-10 lg:px-14 lg:py-10 flex flex-col justify-between gap-8 lg:min-h-screen lg:sticky lg:top-0 lg:h-screen border-b lg:border-b-0 lg:border-r border-zinc-200/70">
        <!-- Brand mark -->
        <div class="flex items-center justify-between gap-4">
          <div class="inline-flex items-center gap-2.5 text-zinc-900">
            <span class="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <app-icon name="wrench" [size]="18" />
            </span>
            <span class="text-xl font-extrabold font-display tracking-tight">ServiceHub</span>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              data-testid="auth-lang-switcher"
              (click)="i18n.toggleLanguage()"
              [attr.aria-label]="'nav.langSwitchAria' | t"
              class="min-h-[34px] px-2.5 rounded-full bg-white/90 border border-orange-200/80 text-[11px] font-extrabold text-zinc-800 hover:bg-orange-50 inline-flex items-center gap-1 cursor-pointer"
            >
              <span [class.text-orange-700]="i18n.lang() === 'es'">ES</span>
              <span class="text-zinc-400" aria-hidden="true">/</span>
              <span [class.text-orange-700]="i18n.lang() === 'en'">EN</span>
            </button>
            <span class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-orange-200/70 text-[11px] font-bold text-orange-700">
              <app-icon name="shield-check" [size]="13" />
              <span>{{ 'auth.heroBadge' | t }}</span>
            </span>
          </div>
        </div>

        <!-- Headline + Illustration -->
        <div class="space-y-6 max-w-lg mx-auto w-full my-auto">
          <div class="space-y-2.5">
            <h1 class="text-2xl sm:text-3xl xl:text-4xl font-extrabold font-display tracking-tight text-zinc-900 leading-[1.12]">
              {{
                (mode() === 'register'
                  ? 'auth.heroTitleRegister'
                  : mode() === 'recover'
                    ? 'auth.heroTitleRecover'
                    : 'auth.heroTitleLogin') | t
              }}
            </h1>
            <p class="text-xs sm:text-sm text-zinc-600 leading-relaxed">
              {{ 'auth.heroSubtitle' | t }}
            </p>
          </div>

          <div class="auth-illustration-frame w-full max-w-[380px] mx-auto">
            <img
              src="/assets/images/login_alegria_illustration.jpg"
              alt="Ilustración estilo Alegria de técnico profesional colaborando con cliente en hogar"
              class="w-full h-64 sm:h-72 lg:h-[340px] xl:h-[380px] object-cover object-center block"
            />
          </div>
        </div>

        <!-- Minimal trust footer -->
        <div class="grid grid-cols-3 gap-3 max-w-lg mx-auto w-full">
          <div class="rounded-2xl bg-white/80 backdrop-blur-xs border border-white px-3.5 py-2.5">
            <p class="text-xs font-extrabold text-zinc-900">{{ 'auth.trustSecure' | t }}</p>
            <p class="text-[11px] text-zinc-600 mt-0.5 leading-snug">{{ 'auth.trustSecureDesc' | t }}</p>
          </div>
          <div class="rounded-2xl bg-white/80 backdrop-blur-xs border border-white px-3.5 py-2.5">
            <p class="text-xs font-extrabold text-zinc-900">{{ 'auth.trustLive' | t }}</p>
            <p class="text-[11px] text-zinc-600 mt-0.5 leading-snug">{{ 'auth.trustLiveDesc' | t }}</p>
          </div>
          <div class="rounded-2xl bg-white/80 backdrop-blur-xs border border-white px-3.5 py-2.5">
            <p class="text-xs font-extrabold text-zinc-900">{{ 'auth.trustGuide' | t }}</p>
            <p class="text-[11px] text-zinc-600 mt-0.5 leading-snug">{{ 'auth.trustGuideDesc' | t }}</p>
          </div>
        </div>
      </aside>

      <!-- Right half: Full-height clean interactive auth form -->
      <div class="lg:col-span-6 bg-white px-6 py-10 sm:px-10 lg:px-14 xl:px-20 flex flex-col justify-center min-h-screen">
        <div class="w-full max-w-[480px] mx-auto">
          <div class="mb-7 text-center">
            <h2 class="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-zinc-900">
              {{
                (mode() === 'login'
                  ? 'auth.welcomeBack'
                  : mode() === 'register'
                    ? 'auth.createAccount'
                    : mode() === 'verify'
                      ? 'auth.verifyTitle'
                      : 'auth.recoverTitle') | t
              }}
            </h2>
            <p class="text-xs sm:text-sm text-zinc-600 mt-1.5">
              {{
                (mode() === 'login'
                  ? 'auth.subtitleLogin'
                  : mode() === 'register'
                    ? 'auth.subtitleRegister'
                    : mode() === 'verify'
                      ? 'auth.subtitleVerify'
                      : 'auth.subtitleRecover') | t
              }}
            </p>
          </div>

          <!-- Mode tabs -->
          @if (mode() !== 'recover') {
            <div class="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl mb-6">
              <button
                type="button"
                (click)="mode.set('login')"
                class="flex-1 min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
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
                class="flex-1 min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
                [class.bg-white]="mode() === 'register'"
                [class.text-zinc-900]="mode() === 'register'"
                [class.shadow-sm]="mode() === 'register'"
                [class.text-zinc-600]="mode() !== 'register'"
              >
                Crear cuenta
              </button>
              <button
                type="button"
                (click)="mode.set('verify')"
                class="flex-1 min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
                [class.bg-white]="mode() === 'verify'"
                [class.text-zinc-900]="mode() === 'verify'"
                [class.shadow-sm]="mode() === 'verify'"
                [class.text-zinc-600]="mode() !== 'verify'"
              >
                Verificar / Subsanar
              </button>
            </div>
          }

          <!-- Role selector (registration only) -->
          @if (mode() === 'register') {
            <div class="mb-6">
              <span class="block text-xs font-semibold text-zinc-700 mb-2">
                ¿Cómo deseas usar ServiceHub?
              </span>
              <div class="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  (click)="selectedRole.set('cliente')"
                  class="min-h-[54px] px-3.5 py-2.5 rounded-2xl border text-left transition-all flex items-center gap-3"
                  [class.border-orange-600]="selectedRole() === 'cliente'"
                  [class.bg-orange-50/70]="selectedRole() === 'cliente'"
                  [class.ring-2]="selectedRole() === 'cliente'"
                  [class.ring-orange-100]="selectedRole() === 'cliente'"
                  [class.border-zinc-200]="selectedRole() !== 'cliente'"
                  [class.hover:border-zinc-300]="selectedRole() !== 'cliente'"
                >
                  <span
                    class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    [class.bg-orange-600]="selectedRole() === 'cliente'"
                    [class.text-white]="selectedRole() === 'cliente'"
                    [class.bg-zinc-100]="selectedRole() !== 'cliente'"
                    [class.text-zinc-600]="selectedRole() !== 'cliente'"
                  >
                    <app-icon name="user" [size]="16" />
                  </span>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-zinc-900">Soy Cliente</p>
                    <p class="text-[11px] text-zinc-500 truncate">Contratar técnicos</p>
                  </div>
                </button>

                <button
                  type="button"
                  (click)="selectedRole.set('profesional')"
                  class="min-h-[54px] px-3.5 py-2.5 rounded-2xl border text-left transition-all flex items-center gap-3"
                  [class.border-orange-600]="selectedRole() === 'profesional'"
                  [class.bg-orange-50/70]="selectedRole() === 'profesional'"
                  [class.ring-2]="selectedRole() === 'profesional'"
                  [class.ring-orange-100]="selectedRole() === 'profesional'"
                  [class.border-zinc-200]="selectedRole() !== 'profesional'"
                  [class.hover:border-zinc-300]="selectedRole() !== 'profesional'"
                >
                  <span
                    class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    [class.bg-orange-600]="selectedRole() === 'profesional'"
                    [class.text-white]="selectedRole() === 'profesional'"
                    [class.bg-zinc-100]="selectedRole() !== 'profesional'"
                    [class.text-zinc-600]="selectedRole() !== 'profesional'"
                  >
                    <app-icon name="wrench" [size]="16" />
                  </span>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-zinc-900">Soy Técnico</p>
                    <p class="text-[11px] text-zinc-500 truncate">Ofrecer servicios</p>
                  </div>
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
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none">
                    <app-icon name="user" [size]="16" />
                  </span>
                  <input
                    id="login-username"
                    type="text"
                    formControlName="username"
                    placeholder="cliente, tecnico o admin"
                    class="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all"
                  />
                </div>
                @if (loginForm.controls.username.touched && loginForm.controls.username.errors) {
                  <p class="text-xs text-rose-600 mt-1">Ingresa tu nombre de usuario.</p>
                }
              </div>

              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label for="login-pass" class="block text-xs font-semibold text-zinc-700">
                    Contraseña
                  </label>
                  <button
                    type="button"
                    (click)="mode.set('recover')"
                    class="text-[11px] font-semibold text-orange-700 hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none">
                    <app-icon name="lock" [size]="16" />
                  </span>
                  <input
                    id="login-pass"
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    placeholder="Mínimo 6 caracteres"
                    class="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all"
                  />
                  <button
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                    [title]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors"
                  >
                    <app-icon [name]="showPassword() ? 'eye-off' : 'eye'" [size]="17" />
                  </button>
                </div>
                @if (loginForm.controls.password.touched && loginForm.controls.password.errors) {
                  <p class="text-xs text-rose-600 mt-1">La contraseña debe tener al menos 6 caracteres.</p>
                }
              </div>

              <div class="pt-1">
                <p class="text-[11px] font-semibold text-zinc-500 mb-2">Accesos rápidos de demostración</p>
                <div class="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    (click)="fillDemo('cliente', 'cliente123', 'cliente')"
                    class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-800 text-zinc-700 font-medium transition-colors"
                  >
                    Demo Cliente
                  </button>
                  <button
                    type="button"
                    (click)="fillDemo('tecnico', 'tecnico123', 'profesional')"
                    class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-800 text-zinc-700 font-medium transition-colors"
                  >
                    Demo Técnico
                  </button>
                  <button
                    type="button"
                    (click)="fillDemo('admin', 'admin123', 'admin')"
                    class="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-800 text-zinc-700 font-medium transition-colors"
                  >
                    Demo Admin
                  </button>
                </div>
              </div>

              <button
                type="submit"
                class="w-full min-h-[48px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2 mt-2"
              >
                <app-icon name="log-in" [size]="17" />
                <span>Ingresar a ServiceHub</span>
              </button>

              <p class="text-center text-xs text-zinc-500 pt-2">
                ¿Aún no tienes cuenta?
                <button
                  type="button"
                  (click)="mode.set('register')"
                  class="font-bold text-orange-600 hover:underline ml-1"
                >
                  Regístrate gratis aquí
                </button>
              </p>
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
                    maxlength="30"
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
                    inputmode="numeric"
                    maxlength="8"
                    formControlName="dni"
                    (input)="onDniInput($event)"
                    placeholder="8 dígitos"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.dni.touched && registerForm.controls.dni.errors) {
                    <p class="text-xs text-rose-600 mt-1">DNI obligatorio (exactamente 8 dígitos numéricos).</p>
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
                    maxlength="100"
                    formControlName="name"
                    placeholder="Ej. Luis Paredes Quispe"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.name.touched && registerForm.controls.name.errors) {
                    <p class="text-xs text-rose-600 mt-1">Nombre requerido (solo letras, mínimo 3 caracteres).</p>
                  }
                </div>

                <div>
                  <label for="reg-phone" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Teléfono celular
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    maxlength="18"
                    formControlName="phone"
                    placeholder="+51 987 654 321"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.phone.touched && registerForm.controls.phone.errors) {
                    <p class="text-xs text-rose-600 mt-1">Teléfono válido requerido (9 dígitos, opcional +51).</p>
                  }
                </div>
              </div>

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

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="reg-city" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Ciudad
                  </label>
                  <select
                    id="reg-city"
                    formControlName="city"
                    (change)="onRegCityChange()"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
                  >
                    @for (c of store.citiesList(); track c) {
                      <option [value]="c">{{ c }}</option>
                    }
                  </select>
                </div>

                <div>
                  <label for="reg-district" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Distrito
                  </label>
                  <select
                    id="reg-district"
                    formControlName="district"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm bg-white focus:outline-none focus:border-orange-500"
                  >
                    @for (dist of store.getDistrictsByCity(registerForm.controls.city.value); track dist) {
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
                    maxlength="200"
                    formControlName="address"
                    placeholder="Av. Larco 450, Dpto 301"
                    class="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                  />
                  @if (registerForm.controls.address.touched && registerForm.controls.address.errors) {
                    <p class="text-xs text-rose-600 mt-1">La dirección es obligatoria (mínimo 6 caracteres).</p>
                  }
                </div>
              }

              @if (selectedRole() === 'profesional') {
                <div class="pt-3 border-t border-zinc-200 space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-bold text-zinc-900">Perfil técnico y documentación</span>
                    <span class="px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[11px] text-orange-800 font-semibold">
                      Sujeto a revisión del administrador
                    </span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label for="reg-spec" class="block text-xs font-semibold text-zinc-700 mb-1">
                        Especialidad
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

                  <!-- Private Document Uploads (DNI frente/reverso, selfie con DNI, antecedentes o certificado) -->
                  <div class="space-y-3">
                    <div class="p-3 rounded-xl bg-orange-50/70 border border-orange-200 text-xs space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-bold text-orange-950 flex items-center gap-1.5">
                          <app-icon name="shield-check" [size]="15" customClass="text-orange-600" />
                          <span>Documentación privada obligatoria</span>
                        </span>
                        <span class="font-mono-tabular font-bold text-orange-700">
                          {{ uploadedDocsCount() }}/4 requisitos
                        </span>
                      </div>
                      <p class="text-[11px] text-orange-900/85 leading-relaxed">
                        Los archivos se guardan en almacenamiento privado con URL firmadas temporales (nunca públicas): DNI frente, DNI reverso, selfie con DNI y antecedentes o certificado.
                      </p>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div
                        class="p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors"
                        [class.border-orange-300]="!!docFiles().dniFront"
                        [class.bg-orange-50/40]="!!docFiles().dniFront"
                        [class.border-rose-400]="docsError() && !docFiles().dniFront"
                        [class.bg-rose-50/50]="docsError() && !docFiles().dniFront"
                        [class.border-zinc-200]="!docFiles().dniFront && !docsError()"
                        [class.bg-zinc-50]="!docFiles().dniFront && !docsError()"
                      >
                        <div class="min-w-0">
                          <p class="font-semibold text-zinc-900">1. DNI (frente)</p>
                          <p class="truncate text-[11px] text-zinc-500 mt-0.5">
                            {{ docFiles().dniFront || 'Obligatorio · PDF, JPG o PNG' }}
                          </p>
                        </div>
                        <label class="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                          {{ docFiles().dniFront ? 'Cambiar' : 'Subir' }}
                          <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachDoc('dniFront', $event)" />
                        </label>
                      </div>

                      <div
                        class="p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors"
                        [class.border-orange-300]="!!docFiles().dniBack"
                        [class.bg-orange-50/40]="!!docFiles().dniBack"
                        [class.border-rose-400]="docsError() && !docFiles().dniBack"
                        [class.bg-rose-50/50]="docsError() && !docFiles().dniBack"
                        [class.border-zinc-200]="!docFiles().dniBack && !docsError()"
                        [class.bg-zinc-50]="!docFiles().dniBack && !docsError()"
                      >
                        <div class="min-w-0">
                          <p class="font-semibold text-zinc-900">2. DNI (reverso)</p>
                          <p class="truncate text-[11px] text-zinc-500 mt-0.5">
                            {{ docFiles().dniBack || 'Obligatorio · PDF, JPG o PNG' }}
                          </p>
                        </div>
                        <label class="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                          {{ docFiles().dniBack ? 'Cambiar' : 'Subir' }}
                          <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachDoc('dniBack', $event)" />
                        </label>
                      </div>

                      <div
                        class="p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors"
                        [class.border-orange-300]="!!docFiles().selfie"
                        [class.bg-orange-50/40]="!!docFiles().selfie"
                        [class.border-rose-400]="docsError() && !docFiles().selfie"
                        [class.bg-rose-50/50]="docsError() && !docFiles().selfie"
                        [class.border-zinc-200]="!docFiles().selfie && !docsError()"
                        [class.bg-zinc-50]="!docFiles().selfie && !docsError()"
                      >
                        <div class="min-w-0">
                          <p class="font-semibold text-zinc-900">3. Selfie con DNI</p>
                          <p class="truncate text-[11px] text-zinc-500 mt-0.5">
                            {{ docFiles().selfie || 'Obligatorio · Rostro + DNI legible' }}
                          </p>
                        </div>
                        <label class="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                          {{ docFiles().selfie ? 'Cambiar' : 'Subir' }}
                          <input type="file" accept="image/*" class="hidden" (change)="attachDoc('selfie', $event)" />
                        </label>
                      </div>

                      <div
                        class="p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors"
                        [class.border-orange-300]="!!docFiles().police || !!docFiles().cert"
                        [class.bg-orange-50/40]="!!docFiles().police || !!docFiles().cert"
                        [class.border-rose-400]="docsError() && !docFiles().police && !docFiles().cert"
                        [class.bg-rose-50/50]="docsError() && !docFiles().police && !docFiles().cert"
                        [class.border-zinc-200]="!docFiles().police && !docFiles().cert && !docsError()"
                        [class.bg-zinc-50]="!docFiles().police && !docFiles().cert && !docsError()"
                      >
                        <div class="min-w-0">
                          <p class="font-semibold text-zinc-900">4. Antecedentes o Certificado</p>
                          <p class="truncate text-[11px] text-zinc-500 mt-0.5">
                            {{ docFiles().police || docFiles().cert || 'Antecedentes PNP o Certificado técnico' }}
                          </p>
                        </div>
                        <label class="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                          {{ docFiles().police || docFiles().cert ? 'Cambiar' : 'Subir' }}
                          <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachDoc('police', $event)" />
                        </label>
                      </div>
                    </div>

                    @if (docsError()) {
                      <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-2">
                        <app-icon name="alert-triangle" [size]="15" customClass="text-rose-600 shrink-0" />
                        <span>Adjunta DNI (frente y reverso), selfie con DNI y antecedentes o certificado ({{ uploadedDocsCount() }}/4).</span>
                      </div>
                    }
                  </div>
                </div>
              }

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label for="reg-pass" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Contraseña de acceso
                  </label>
                  <div class="relative">
                    <input
                      id="reg-pass"
                      [type]="showRegPassword() ? 'text' : 'password'"
                      formControlName="password"
                      placeholder="Mínimo 6 caracteres"
                      class="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      (click)="showRegPassword.set(!showRegPassword())"
                      [attr.aria-label]="showRegPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                      class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                    >
                      <app-icon [name]="showRegPassword() ? 'eye-off' : 'eye'" [size]="16" />
                    </button>
                  </div>
                  @if (registerForm.controls.password.touched && registerForm.controls.password.errors) {
                    <p class="text-xs text-rose-600 mt-1">La contraseña debe tener al menos 6 caracteres.</p>
                  }
                </div>

                <div>
                  <label for="reg-confirm-pass" class="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Confirmar contraseña
                  </label>
                  <div class="relative">
                    <input
                      id="reg-confirm-pass"
                      [type]="showRegConfirmPassword() ? 'text' : 'password'"
                      formControlName="confirmPassword"
                      placeholder="Repite tu contraseña"
                      class="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      (click)="showRegConfirmPassword.set(!showRegConfirmPassword())"
                      [attr.aria-label]="showRegConfirmPassword() ? 'Ocultar confirmación' : 'Mostrar confirmación'"
                      class="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                    >
                      <app-icon [name]="showRegConfirmPassword() ? 'eye-off' : 'eye'" [size]="16" />
                    </button>
                  </div>
                  @if (registerForm.controls.confirmPassword.touched && registerForm.controls.confirmPassword.errors) {
                    <p class="text-xs text-rose-600 mt-1">Confirma tu contraseña.</p>
                  } @else if (registerForm.controls.confirmPassword.touched && registerForm.errors?.['passwordMismatch']) {
                    <p class="text-xs text-rose-600 mt-1">Las contraseñas no coinciden.</p>
                  }
                </div>
              </div>

              <!-- Consentimiento Ley N° 29733 -->
              <div class="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                <label class="flex items-start gap-2.5 cursor-pointer text-xs text-zinc-700 leading-relaxed">
                  <input
                    type="checkbox"
                    formControlName="privacyAccepted"
                    class="mt-0.5 w-4 h-4 rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
                  />
                  <span>
                    He leído y acepto la
                    <button
                      type="button"
                      (click)="showPrivacyPolicyModal.set(!showPrivacyPolicyModal())"
                      class="font-bold text-orange-700 hover:underline"
                    >
                      Política de Privacidad y tratamiento de datos personales (Ley N° 29733 - Perú)
                    </button>
                    ({{ store.config().privacyPolicyVersion || 'v1.0-2026' }}).
                  </span>
                </label>
                @if (showPrivacyPolicyModal()) {
                  <div class="p-3 rounded-lg bg-white border border-orange-200 text-[11px] text-zinc-600 leading-relaxed">
                    {{ store.config().dataProtectionText }}
                  </div>
                }
                @if (registerForm.controls.privacyAccepted.touched && registerForm.controls.privacyAccepted.errors) {
                  <p class="text-xs text-rose-600 font-semibold">
                    Debes aceptar expresamente la Política de Privacidad (Ley N° 29733) para crear tu cuenta.
                  </p>
                }
              </div>

              <button
                type="submit"
                class="w-full min-h-[48px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="check-circle" [size]="17" />
                <span>
                  {{
                    selectedRole() === 'profesional'
                      ? 'Enviar solicitud para revisión del administrador'
                      : 'Crear cuenta de Cliente e iniciar guía'
                  }}
                </span>
              </button>
            </form>
          }

          <!-- VERIFY OTP & RESUBMIT DOCUMENTS (Postulantes / Cuentas pendientes) -->
          @if (mode() === 'verify') {
            <div class="space-y-4">
              <div class="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-900">
                <p class="font-bold">Verificación de contacto (OTP 6 dígitos) y subsanación documental</p>
                <p class="mt-0.5">
                  Un técnico requiere correo y teléfono verificados antes de que el administrador pueda aprobar su cuenta.
                </p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="ver-user" class="block text-xs font-semibold text-zinc-700 mb-1">Usuario</label>
                  <input
                    id="ver-user"
                    type="text"
                    [value]="verifyUsername()"
                    (input)="verifyUsername.set($any($event.target).value)"
                    placeholder="ej. carlos.tecnico"
                    class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
                <div>
                  <label for="ver-pass" class="block text-xs font-semibold text-zinc-700 mb-1">Contraseña (para estado/reenvío)</label>
                  <input
                    id="ver-pass"
                    type="password"
                    [value]="verifyPassword()"
                    (input)="verifyPassword.set($any($event.target).value)"
                    placeholder="Tu contraseña"
                    class="w-full min-h-[42px] px-3 rounded-xl border border-zinc-200 text-sm"
                  />
                </div>
              </div>

              <!-- OTP Correo y Teléfono -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-zinc-900">Correo electrónico</span>
                    @if (verifyEmailDone()) {
                      <span class="text-emerald-700 font-bold">Verificado ✓</span>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="sendPendingOtp('EMAIL')"
                    class="w-full min-h-[34px] px-3 rounded-lg bg-white border border-zinc-300 font-semibold text-zinc-800 hover:border-orange-400"
                  >
                    Enviar OTP al correo
                  </button>
                  @if (verifyEmailSandbox()) {
                    <p class="font-mono-tabular font-bold text-orange-800">Dev OTP: {{ verifyEmailSandbox() }}</p>
                  }
                  <div class="flex gap-1.5">
                    <input
                      type="text"
                      maxlength="6"
                      [value]="verifyEmailCode()"
                      (input)="verifyEmailCode.set($any($event.target).value)"
                      placeholder="6 dígitos"
                      class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white font-mono-tabular"
                    />
                    <button
                      type="button"
                      (click)="confirmPendingOtp('EMAIL')"
                      class="px-3 rounded-lg sh-btn-primary text-xs shrink-0"
                    >
                      OK
                    </button>
                  </div>
                </div>

                <div class="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-zinc-900">Teléfono celular</span>
                    @if (verifyPhoneDone()) {
                      <span class="text-emerald-700 font-bold">Verificado ✓</span>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="sendPendingOtp('TELEFONO')"
                    class="w-full min-h-[34px] px-3 rounded-lg bg-white border border-zinc-300 font-semibold text-zinc-800 hover:border-orange-400"
                  >
                    Enviar OTP al celular
                  </button>
                  @if (verifyPhoneSandbox()) {
                    <p class="font-mono-tabular font-bold text-orange-800">Dev OTP: {{ verifyPhoneSandbox() }}</p>
                  }
                  <div class="flex gap-1.5">
                    <input
                      type="text"
                      maxlength="6"
                      [value]="verifyPhoneCode()"
                      (input)="verifyPhoneCode.set($any($event.target).value)"
                      placeholder="6 dígitos"
                      class="w-full min-h-[36px] px-2.5 rounded-lg border border-zinc-300 bg-white font-mono-tabular"
                    />
                    <button
                      type="button"
                      (click)="confirmPendingOtp('TELEFONO')"
                      class="px-3 rounded-lg sh-btn-primary text-xs shrink-0"
                    >
                      OK
                    </button>
                  </div>
                </div>
              </div>

              <!-- Consulta de observación y reenvío documental -->
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <button
                  type="button"
                  (click)="loadPendingStatus()"
                  class="w-full min-h-[40px] px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-800"
                >
                  Consultar estado de postulación y observaciones
                </button>

                @if (pendingAppStatus(); as st) {
                  <div class="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
                    <div class="flex items-center justify-between">
                      <span class="font-bold text-zinc-900">{{ st.nombre }}</span>
                      <span class="px-2 py-0.5 rounded bg-orange-100 text-orange-900 font-bold uppercase">
                        {{ st.approvalStatus }}
                      </span>
                    </div>
                    @if (st.approvalNote) {
                      <div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                        <span class="font-bold">Motivo / Observación:</span> {{ st.approvalNote }}
                      </div>
                    }
                    <div class="grid grid-cols-2 gap-2">
                      <label class="p-2.5 rounded-lg bg-white border border-zinc-200 cursor-pointer text-center font-semibold hover:border-orange-300">
                        {{ resubmitFiles().dniFront || 'Nuevo DNI frente' }}
                        <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachResubmitDoc('dniFront', $event)" />
                      </label>
                      <label class="p-2.5 rounded-lg bg-white border border-zinc-200 cursor-pointer text-center font-semibold hover:border-orange-300">
                        {{ resubmitFiles().dniBack || 'Nuevo DNI reverso' }}
                        <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachResubmitDoc('dniBack', $event)" />
                      </label>
                      <label class="p-2.5 rounded-lg bg-white border border-zinc-200 cursor-pointer text-center font-semibold hover:border-orange-300">
                        {{ resubmitFiles().selfie || 'Nueva Selfie con DNI' }}
                        <input type="file" accept="image/*" class="hidden" (change)="attachResubmitDoc('selfie', $event)" />
                      </label>
                      <label class="p-2.5 rounded-lg bg-white border border-zinc-200 cursor-pointer text-center font-semibold hover:border-orange-300">
                        {{ resubmitFiles().police || 'Nuevos Antecedentes / Cert.' }}
                        <input type="file" accept=".pdf,image/*" class="hidden" (change)="attachResubmitDoc('police', $event)" />
                      </label>
                    </div>
                    <button
                      type="button"
                      (click)="submitResubmission()"
                      class="w-full min-h-[42px] sh-btn-primary text-xs"
                    >
                      Reenviar documentos corregidos a revisión
                    </button>
                  </div>
                }
              </div>
            </div>
          }

          <!-- RECOVER PASSWORD -->
          @if (mode() === 'recover') {
            <form [formGroup]="recoverForm" (ngSubmit)="submitRecover()" class="space-y-4">
              <p class="text-sm text-zinc-600">
                Ingresa tu correo registrado para recibir un enlace temporal de recuperación.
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

              @if (recoverMessage()) {
                <div class="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800 flex items-center gap-2">
                  <app-icon name="check-circle" [size]="16" />
                  <span>{{ recoverMessage() }}</span>
                </div>
              }
              @if (recoverError()) {
                <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {{ recoverError() }}
                </div>
              }

              <button
                type="submit"
                [disabled]="recoverLoading()"
                class="w-full min-h-[46px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <app-icon name="send" [size]="16" />
                <span>{{ recoverLoading() ? 'Enviando...' : 'Enviar enlace de recuperación' }}</span>
              </button>

              <button
                type="button"
                (click)="mode.set('login')"
                class="w-full min-h-[40px] text-xs font-semibold text-zinc-600 hover:text-orange-700 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>← Volver a iniciar sesión</span>
              </button>
            </form>
          }

          <p class="text-[11px] text-zinc-400 text-center mt-8">
            ServiceHub · Protección de datos conforme a la Ley N° 29733
          </p>
        </div>
      </div>
    </section>
  `,
})
export class AuthView {
  readonly store = inject(ServiceHubStore);
  readonly i18n = inject(I18nService);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register' | 'recover' | 'verify'>('login');
  readonly selectedRole = signal<UserRole>('cliente');
  readonly showPassword = signal<boolean>(false);
  readonly showRegPassword = signal<boolean>(false);
  readonly showRegConfirmPassword = signal<boolean>(false);
  readonly showPrivacyPolicyModal = signal<boolean>(false);
  readonly recoverSent = signal<boolean>(false);
  readonly recoverLoading = signal<boolean>(false);
  readonly recoverMessage = signal<string>('');
  readonly recoverError = signal<string>('');

  readonly docsError = signal<boolean>(false);

  readonly docFiles = signal({
    dniFront: '',
    dniBack: '',
    selfie: '',
    police: '',
    cert: '',
  });

  readonly docKeys = signal({
    dniFront: '',
    dniBack: '',
    selfie: '',
    police: '',
    cert: '',
  });

  readonly uploadedDocsCount = computed(() => {
    const d = this.docKeys();
    return [d.dniFront, d.dniBack, d.selfie, d.police || d.cert].filter(Boolean).length;
  });

  readonly verifyUsername = signal('');
  readonly verifyPassword = signal('');
  readonly verifyEmailCode = signal('');
  readonly verifyPhoneCode = signal('');
  readonly verifyEmailSandbox = signal('');
  readonly verifyPhoneSandbox = signal('');
  readonly verifyEmailDone = signal(false);
  readonly verifyPhoneDone = signal(false);
  readonly pendingAppStatus = signal<{
    nombre: string;
    approvalStatus: string;
    approvalNote?: string | null;
  } | null>(null);
  readonly resubmitFiles = signal({ dniFront: '', dniBack: '', selfie: '', police: '' });
  readonly resubmitKeys = signal({ dniFront: '', dniBack: '', selfie: '', police: '' });

  readonly loginForm = this.fb.nonNullable.group({
    username: ['cliente', [Validators.required, Validators.minLength(3)]],
    password: ['cliente123', [Validators.required, Validators.minLength(6)]],
  });

  readonly registerForm = this.fb.nonNullable.group(
    {
      username: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(30),
          Validators.pattern(/^(?!\.)(?!.*\.\.)(?!.*\.$)[A-Za-z0-9._]{3,30}$/),
        ],
      ],
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(100),
          Validators.pattern(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]{3,100}$/),
        ],
      ],
      phone: [
        '',
        [Validators.required, Validators.pattern(/^(\+51[\s-]?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/)],
      ],
      email: [
        '',
        [Validators.required, Validators.pattern(/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/)],
      ],
      city: ['Lima', [Validators.required]],
      district: ['Miraflores', [Validators.required]],
      address: ['Av. José Pardo 410, Miraflores', [Validators.required, Validators.minLength(6), Validators.maxLength(200)]],
      specialty: ['Gasfitería'],
      yearsExperience: [4, [Validators.required, Validators.min(1), Validators.max(50)]],
      baseRate: [85, [Validators.required, Validators.min(30), Validators.max(50000)]],
      bio: [
        'Técnico especialista con experiencia en instalaciones domiciliarias, mantenimiento preventivo y atención rápida.',
        [Validators.required, Validators.minLength(15), Validators.maxLength(500)],
      ],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(100),
          Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/),
        ],
      ],
      confirmPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
      privacyAccepted: [false, [Validators.requiredTrue]],
    },
    { validators: [passwordsMatchValidator] },
  );

  onDniInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '').slice(0, 8);
    if (input.value !== digitsOnly) {
      input.value = digitsOnly;
    }
    this.registerForm.controls.dni.setValue(digitsOnly);
  }

  onRegCityChange(): void {
    const city = this.registerForm.controls.city.value;
    const districts = this.store.getDistrictsByCity(city);
    if (districts.length > 0 && !districts.includes(this.registerForm.controls.district.value)) {
      this.registerForm.controls.district.setValue(districts[0]);
    }
  }

  readonly recoverForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  attachDoc(key: 'dniFront' | 'dniBack' | 'selfie' | 'police' | 'cert', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.docFiles.update((prev) => ({ ...prev, [key]: file.name }));
    this.api.uploadVerificationDocument(file).subscribe({
      next: (res) => {
        const privateKey = res.objectKey || '';
        this.docKeys.update((prev) => ({ ...prev, [key]: privateKey }));
        if (this.uploadedDocsCount() === 4) {
          this.docsError.set(false);
        }
      },
      error: (err) => {
        this.docFiles.update((prev) => ({ ...prev, [key]: '' }));
        this.docKeys.update((prev) => ({ ...prev, [key]: '' }));
        this.store.pushToast('error', err?.error?.error || err?.error?.message || 'No se pudo subir el archivo.');
      },
    });
  }

  attachResubmitDoc(key: 'dniFront' | 'dniBack' | 'selfie' | 'police', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.resubmitFiles.update((prev) => ({ ...prev, [key]: file.name }));
    this.api.uploadVerificationDocument(file).subscribe({
      next: (res) => {
        this.resubmitKeys.update((prev) => ({ ...prev, [key]: res.objectKey || '' }));
      },
      error: (err) => {
        this.resubmitFiles.update((prev) => ({ ...prev, [key]: '' }));
        this.store.pushToast('error', err?.error?.error || 'No se pudo subir el documento.');
      },
    });
  }

  sendPendingOtp(canal: 'EMAIL' | 'TELEFONO'): void {
    const u = this.verifyUsername().trim();
    if (!u) {
      this.store.pushToast('error', 'Ingresa primero tu nombre de usuario.');
      return;
    }
    this.api.sendVerificationOtp(canal, u).subscribe({
      next: (res) => {
        if (canal === 'EMAIL') this.verifyEmailSandbox.set(res.sandboxCode ?? '');
        else this.verifyPhoneSandbox.set(res.sandboxCode ?? '');
        this.store.pushToast('success', `Código enviado a ${res.maskedDestination} (vigencia 10 min).`);
      },
      error: (err) => {
        this.store.pushToast('error', err?.error?.message || err?.error?.error || 'No se pudo enviar el código OTP.');
      },
    });
  }

  confirmPendingOtp(canal: 'EMAIL' | 'TELEFONO'): void {
    const u = this.verifyUsername().trim();
    const code = (canal === 'EMAIL' ? this.verifyEmailCode() : this.verifyPhoneCode()).trim();
    if (!u || code.length !== 6) {
      this.store.pushToast('error', 'Ingresa tu usuario y el código numérico de 6 dígitos.');
      return;
    }
    this.api.confirmVerificationOtp(canal, code, u).subscribe({
      next: (res) => {
        this.verifyEmailDone.set(res.emailVerified);
        this.verifyPhoneDone.set(res.phoneVerified);
        this.store.pushToast('success', `Verificación de ${canal.toLowerCase()} completada.`);
      },
      error: (err) => {
        this.store.pushToast('error', err?.error?.error || 'Código incorrecto o expirado.');
      },
    });
  }

  loadPendingStatus(): void {
    const u = this.verifyUsername().trim();
    const p = this.verifyPassword();
    if (!u || !p) {
      this.store.pushToast('error', 'Ingresa tu usuario y contraseña para consultar el estado.');
      return;
    }
    this.api.getPendingApplicationStatus(u, p).subscribe({
      next: (st) => {
        this.pendingAppStatus.set(st);
        this.verifyEmailDone.set(st.emailVerified);
        this.verifyPhoneDone.set(st.phoneVerified);
      },
      error: (err) => {
        this.store.pushToast('error', err?.error?.message || err?.error?.error || 'Credenciales inválidas.');
      },
    });
  }

  submitResubmission(): void {
    const u = this.verifyUsername().trim();
    const p = this.verifyPassword();
    const k = this.resubmitKeys();
    this.api
      .resubmitVerificationDocuments({
        username: u,
        password: p,
        dniUrl: k.dniFront || undefined,
        dniBackUrl: k.dniBack || undefined,
        selfieUrl: k.selfie || undefined,
        policeRecordUrl: k.police || undefined,
      })
      .subscribe({
        next: () => {
          this.store.pushToast('success', 'Documentación reenviada. Tu postulación volvió a revisión.');
          this.loadPendingStatus();
        },
        error: (err) => {
          this.store.pushToast('error', err?.error?.error || 'Adjunta al menos un documento actualizado.');
        },
      });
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
      const route =
        actualRole === 'cliente'
          ? '/cliente'
          : actualRole === 'profesional'
            ? '/profesional'
            : '/admin';
      this.router.navigateByUrl(route);
    });
  }

  submitRegister(): void {
    const role = this.selectedRole();
    const missingDocs = role === 'profesional' && this.uploadedDocsCount() < 4;
    if (missingDocs) {
      this.docsError.set(true);
    } else {
      this.docsError.set(false);
    }

    if (this.registerForm.invalid || missingDocs) {
      this.registerForm.markAllAsTouched();
      if (missingDocs && this.registerForm.valid) {
        this.store.pushToast(
          'error',
          `Faltan documentos por subir (${this.uploadedDocsCount()}/4). Adjunta todos los archivos obligatorios.`,
        );
      } else if (this.registerForm.errors?.['passwordMismatch']) {
        this.store.pushToast('error', 'Las contraseñas no coinciden. Verifica ambos campos.');
      } else {
        this.store.pushToast(
          'error',
          'Debes completar todos los campos obligatorios marcados en rojo antes de continuar.',
        );
      }
      return;
    }
    const val = this.registerForm.getRawValue();
    const parts = val.name.trim().split(/\s+/);
    const nombre = parts[0] || val.name.trim();
    const apellido = parts.slice(1).join(' ') || 'Usuario';

    const matchedSpec = this.store
      .specialtiesList()
      .find((s) => s.nombre.toLowerCase() === val.specialty.toLowerCase());

    const keys = this.docKeys();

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
        bio: role === 'profesional' ? val.bio.trim() : undefined,
        aniosExperiencia: role === 'profesional' ? Number(val.yearsExperience) : undefined,
        tarifaBase: role === 'profesional' ? Number(val.baseRate) : undefined,
        dniUrl: role === 'profesional' ? keys.dniFront : undefined,
        dniBackUrl: role === 'profesional' ? keys.dniBack : undefined,
        policeRecordUrl: role === 'profesional' ? (keys.police || undefined) : undefined,
        specialtyCertUrl: role === 'profesional' ? (keys.cert || undefined) : undefined,
        selfieUrl: role === 'profesional' ? keys.selfie : undefined,
        privacyAccepted: val.privacyAccepted,
        privacyPolicyVersion: this.store.config().privacyPolicyVersion || 'v1.0-2026',
      },
      (pendingApproval, registeredRole) => {
        if (pendingApproval) {
          this.verifyUsername.set(val.username.trim().toLowerCase());
          this.verifyPassword.set(val.password);
          this.mode.set('verify');
        } else {
          const target = registeredRole === 'profesional' ? '/profesional' : '/cliente';
          this.router.navigateByUrl(target);
        }
      },
    );
  }

  submitRecover(): void {
    if (this.recoverForm.invalid || this.recoverLoading()) {
      this.recoverForm.markAllAsTouched();
      return;
    }
    this.recoverLoading.set(true);
    this.recoverMessage.set('');
    this.recoverError.set('');

    this.api.forgotPassword(this.recoverForm.controls.email.value.trim()).subscribe({
      next: (res) => {
        this.recoverLoading.set(false);
        this.recoverSent.set(true);
        this.recoverMessage.set(
          res.message ||
            'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.',
        );
      },
      error: (err) => {
        this.recoverLoading.set(false);
        this.recoverError.set(
          err?.error?.message ||
            err?.error?.error ||
            'No se pudo procesar tu solicitud en este momento. Intenta más tarde.',
        );
      },
    });
  }
}
