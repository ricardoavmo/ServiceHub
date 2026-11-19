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
          <span class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-orange-200/70 text-[11px] font-bold text-orange-700">
            <app-icon name="shield-check" [size]="13" />
            <span>Servicios a domicilio</span>
          </span>
        </div>

        <!-- Headline + Illustration -->
        <div class="space-y-6 max-w-lg mx-auto w-full my-auto">
          <div class="space-y-2.5">
            <h1 class="text-2xl sm:text-3xl xl:text-4xl font-extrabold font-display tracking-tight text-zinc-900 leading-[1.12]">
              {{
                mode() === 'register'
                  ? 'Crea tu cuenta y empieza en minutos'
                  : mode() === 'recover'
                    ? 'Recupera el acceso a tu cuenta'
                    : 'Técnicos confiables en la puerta de tu hogar'
              }}
            </h1>
            <p class="text-xs sm:text-sm text-zinc-600 leading-relaxed">
              Conecta con especialistas en gasfitería, electricidad, carpintería y más con seguimiento en tiempo real, chat directo y pago protegido.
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
            <p class="text-xs font-extrabold text-zinc-900">100% JWT</p>
            <p class="text-[11px] text-zinc-500 mt-0.5 leading-snug">Roles protegidos</p>
          </div>
          <div class="rounded-2xl bg-white/80 backdrop-blur-xs border border-white px-3.5 py-2.5">
            <p class="text-xs font-extrabold text-zinc-900">En vivo</p>
            <p class="text-[11px] text-zinc-500 mt-0.5 leading-snug">Ruta y chat</p>
          </div>
          <div class="rounded-2xl bg-white/80 backdrop-blur-xs border border-white px-3.5 py-2.5">
            <p class="text-xs font-extrabold text-zinc-900">Guía</p>
            <p class="text-[11px] text-zinc-500 mt-0.5 leading-snug">Tour inicial</p>
          </div>
        </div>
      </aside>

      <!-- Right half: Full-height clean interactive auth form -->
      <div class="lg:col-span-6 bg-white px-6 py-10 sm:px-10 lg:px-14 xl:px-20 flex flex-col justify-center min-h-screen">
        <div class="w-full max-w-[480px] mx-auto">
          <div class="mb-7">
            <p class="text-xs font-bold uppercase tracking-wider text-fuchsia-700">
              Acceso unificado
            </p>
            <h2 class="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-zinc-900 mt-1">
              {{
                mode() === 'login'
                  ? 'Bienvenido de vuelta'
                  : mode() === 'register'
                    ? 'Crea tu cuenta'
                    : 'Restablecer contraseña'
              }}
            </h2>
            <p class="text-xs sm:text-sm text-zinc-500 mt-1.5">
              {{
                mode() === 'login'
                  ? 'Ingresa tus credenciales para acceder a tu panel.'
                  : mode() === 'register'
                    ? 'Regístrate como cliente o técnico y recorre nuestra guía interactiva.'
                    : 'Te enviaremos un enlace temporal para recuperar tu clave.'
              }}
            </p>
          </div>

          <!-- Mode tabs -->
          <div class="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl mb-6">
            <button
              type="button"
              (click)="mode.set('login')"
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap"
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
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap"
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
              class="flex-1 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap"
              [class.bg-white]="mode() === 'recover'"
              [class.text-zinc-900]="mode() === 'recover'"
              [class.shadow-sm]="mode() === 'recover'"
              [class.text-zinc-600]="mode() !== 'recover'"
            >
              Recuperar clave
            </button>
          </div>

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
                    (click)="showPassword.set(!showPassword())"
                    class="text-[11px] font-semibold text-orange-700 hover:underline"
                  >
                    {{ showPassword() ? 'Ocultar' : 'Mostrar' }}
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
                    class="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-zinc-200 text-sm focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition-all"
                  />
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
                    <span class="text-xs font-bold text-zinc-900">Perfil técnico y documentación</span>
                    <span class="text-[11px] text-emerald-700 font-semibold">Activación inmediata</span>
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

                  <!-- Document Uploads -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">DNI vigente</p>
                        <p class="text-zinc-500 truncate text-[11px]">{{ docFiles().dni }}</p>
                      </div>
                      <label class="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('dni', $event)" />
                      </label>
                    </div>

                    <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Antecedentes PNP</p>
                        <p class="text-zinc-500 truncate text-[11px]">{{ docFiles().police }}</p>
                      </div>
                      <label class="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('police', $event)" />
                      </label>
                    </div>

                    <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Certificado técnico</p>
                        <p class="text-zinc-500 truncate text-[11px]">{{ docFiles().cert }}</p>
                      </div>
                      <label class="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('cert', $event)" />
                      </label>
                    </div>

                    <div class="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
                      <div class="min-w-0">
                        <p class="font-semibold text-zinc-800">Foto perfil</p>
                        <p class="text-zinc-500 truncate text-[11px]">{{ docFiles().photo }}</p>
                      </div>
                      <label class="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-semibold text-zinc-700 cursor-pointer hover:bg-zinc-100 shrink-0">
                        Subir
                        <input type="file" class="hidden" (change)="attachDoc('photo', $event)" />
                      </label>
                    </div>
                  </div>
                </div>
              }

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
                class="w-full min-h-[48px] sh-btn-primary text-sm inline-flex items-center justify-center gap-2"
              >
                <app-icon name="check-circle" [size]="17" />
                <span>
                  {{
                    selectedRole() === 'profesional'
                      ? 'Crear cuenta de Técnico e iniciar guía'
                      : 'Crear cuenta de Cliente e iniciar guía'
                  }}
                </span>
              </button>
            </form>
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
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register' | 'recover'>('login');
  readonly selectedRole = signal<UserRole>('cliente');
  readonly showPassword = signal<boolean>(false);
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

    const docs = this.docFiles();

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
        dniUrl: role === 'profesional' ? docs.dni : undefined,
        policeRecordUrl: role === 'profesional' ? docs.police : undefined,
        specialtyCertUrl: role === 'profesional' ? docs.cert : undefined,
        selfieUrl: role === 'profesional' ? docs.photo : undefined,
      },
      (pendingApproval, registeredRole) => {
        if (pendingApproval) {
          this.mode.set('login');
        } else {
          const target = registeredRole === 'profesional' ? '/profesional' : '/cliente';
          this.router.navigateByUrl(target);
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
