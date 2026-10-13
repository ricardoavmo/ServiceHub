import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';
import { Rol } from '../../core/models/api.models';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="login">
      <!-- Panel de marca -->
      <aside class="brand-panel">
        <div class="brand">
          <div class="brand-mark"><app-icon name="logo" [size]="22" /></div>
          <span class="brand-name">ServiceHub</span>
        </div>

        <div class="brand-copy">
          <h1>Gestiona cada servicio técnico, de la solicitud al cierre.</h1>
          <p>Panel de pruebas conectado a la API de ServiceHub. Autenticación JWT, roles y todo el ciclo de vida de las solicitudes.</p>
        </div>

        <ul class="points">
          <li><span class="pt-icon"><app-icon name="shield" [size]="18" /></span><div><strong>Acceso por roles</strong><span>Administrador, técnico y cliente con permisos distintos.</span></div></li>
          <li><span class="pt-icon"><app-icon name="zap" [size]="18" /></span><div><strong>Asignación inteligente</strong><span>Por distrito y calificación del técnico.</span></div></li>
          <li><span class="pt-icon"><app-icon name="terminal" [size]="18" /></span><div><strong>Consola de endpoints</strong><span>Prueba cada ruta de ENDPOINTS.md en vivo.</span></div></li>
        </ul>
      </aside>

      <!-- Formulario -->
      <main class="form-panel">
        <div class="form-card">
          <div class="mode-row">
            <span class="mode-label">Origen de datos</span>
            <div class="segmented" role="group" aria-label="Origen de datos">
              <button type="button" class="seg-btn" [class.active]="auth.apiMode() === 'mock'" (click)="auth.setApiMode('mock')"><app-icon name="zap" [size]="14" /> Simulado</button>
              <button type="button" class="seg-btn" [class.active]="auth.apiMode() === 'live'" (click)="auth.setApiMode('live')"><app-icon name="server" [size]="14" /> Backend :8080</button>
            </div>
          </div>

          <h2 class="form-title">{{ tab() === 'login' ? 'Inicia sesión' : 'Crea tu cuenta' }}</h2>
          <p class="form-sub">{{ tab() === 'login' ? 'Usa tus credenciales o entra con un perfil de demostración.' : 'Los clientes acceden al instante; los técnicos requieren aprobación.' }}</p>

          <div class="segmented tabs" role="tablist">
            <button type="button" class="seg-btn" [class.active]="tab() === 'login'" (click)="switchTab('login')" role="tab">Iniciar sesión</button>
            <button type="button" class="seg-btn" [class.active]="tab() === 'register'" (click)="switchTab('register')" role="tab">Registrarse</button>
          </div>

          @if (error()) {
            <div class="alert alert-error" role="alert"><app-icon name="alert-circle" [size]="18" /><span>{{ error() }}</span></div>
          }
          @if (success()) {
            <div class="alert alert-ok" role="status"><app-icon name="check-circle" [size]="18" /><span>{{ success() }}</span></div>
          }

          @if (tab() === 'login') {
            <div class="demo">
              <span class="label">Perfiles de demostración</span>
              <div class="demo-grid">
                <button type="button" class="demo-btn" (click)="fill('admin', 'admin123')"><app-icon name="shield" [size]="16" /> Admin</button>
                <button type="button" class="demo-btn" (click)="fill('carlos.tecnico', 'tec123')"><app-icon name="wrench" [size]="16" /> Técnico</button>
                <button type="button" class="demo-btn" (click)="fill('maria.cliente', 'cli123')"><app-icon name="user" [size]="16" /> Cliente</button>
              </div>
            </div>

            <form class="form-stack" (ngSubmit)="onLogin()">
              <div class="field">
                <label class="label" for="l-user">Usuario</label>
                <div class="input-icon-wrap">
                  <app-icon name="user" [size]="17" />
                  <input id="l-user" class="input" name="username" [(ngModel)]="username" autocomplete="username" required />
                </div>
              </div>
              <div class="field">
                <label class="label" for="l-pass">Contraseña</label>
                <div class="input-icon-wrap">
                  <app-icon name="lock" [size]="17" />
                  <input id="l-pass" class="input" type="password" name="password" [(ngModel)]="password" autocomplete="current-password" required />
                </div>
              </div>
              <button type="submit" class="btn btn-primary btn-block" [disabled]="loading()">
                {{ loading() ? 'Verificando…' : 'Entrar al panel' }}
                @if (!loading()) { <app-icon name="arrow-right" [size]="17" /> }
              </button>
            </form>
          } @else {
            <form class="form-stack" (ngSubmit)="onRegister()">
              <div class="field">
                <span class="label">Tipo de cuenta</span>
                <div class="role-choice">
                  <button type="button" class="role-opt" [class.active]="regRole === 'CLIENTE'" (click)="regRole = 'CLIENTE'">
                    <app-icon name="user" [size]="18" /><span><strong>Cliente</strong><small>Acceso inmediato</small></span>
                  </button>
                  <button type="button" class="role-opt" [class.active]="regRole === 'TECNICO'" (click)="regRole = 'TECNICO'">
                    <app-icon name="wrench" [size]="18" /><span><strong>Técnico</strong><small>Requiere aprobación</small></span>
                  </button>
                </div>
              </div>
              <div class="field">
                <label class="label" for="r-user">Usuario</label>
                <div class="input-icon-wrap"><app-icon name="user" [size]="17" /><input id="r-user" class="input" name="rUser" [(ngModel)]="regUsername" required /></div>
              </div>
              <div class="field">
                <label class="label" for="r-mail">Correo electrónico</label>
                <div class="input-icon-wrap"><app-icon name="mail" [size]="17" /><input id="r-mail" class="input" type="email" name="rMail" [(ngModel)]="regEmail" required /></div>
              </div>
              <div class="field">
                <label class="label" for="r-pass">Contraseña</label>
                <div class="input-icon-wrap"><app-icon name="lock" [size]="17" /><input id="r-pass" class="input" type="password" name="rPass" [(ngModel)]="regPassword" minlength="6" required /></div>
              </div>
              <button type="submit" class="btn btn-primary btn-block" [disabled]="loading()">{{ loading() ? 'Registrando…' : 'Crear cuenta' }}</button>
            </form>
          }
        </div>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100vh; }
    .login { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); height: 100vh; }

    .brand-panel { background: var(--nav-bg); color: var(--nav-ink); padding: 40px 56px; display: flex; flex-direction: column; justify-content: space-between; gap: 32px; overflow-y: auto; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-mark { width: 44px; height: 44px; border-radius: var(--r-md); background: var(--brand-coral); color: #fff; display: grid; place-items: center; box-shadow: var(--shadow-coral-glow); }
    .brand-name { font-weight: 800; font-size: 1.25rem; }
    .brand-copy h1 { font-size: clamp(1.75rem, 2.6vw, 2.5rem); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; max-width: 18ch; }
    .brand-copy p { margin-top: 16px; color: var(--nav-ink-2); max-width: 46ch; font-size: 1rem; line-height: 1.6; }
    .points { list-style: none; display: flex; flex-direction: column; gap: 18px; }
    .points li { display: flex; gap: 14px; align-items: flex-start; }
    .points strong { display: block; font-weight: 700; }
    .points span:not(.pt-icon) { color: var(--nav-ink-2); font-size: 0.875rem; }
    .pt-icon { width: 38px; height: 38px; border-radius: var(--r-md); background: #1E1E28; border: 1px solid var(--nav-line); display: grid; place-items: center; color: var(--brand-coral); flex-shrink: 0; }

    .form-panel { display: grid; place-items: center; padding: 32px; overflow-y: auto; background: var(--brand-canvas); }
    .form-card { width: 100%; max-width: 460px; padding: 36px; background: var(--brand-surface); border-radius: var(--r-3-5xl); border: 1px solid var(--brand-border); box-shadow: var(--shadow-elevated); display: flex; flex-direction: column; gap: 18px; }
    .mode-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .mode-label { font-size: 0.8125rem; font-weight: 600; color: var(--ink-3); }
    .form-title { font-size: 1.75rem; font-weight: 800; letter-spacing: -0.02em; }
    .form-sub { color: var(--ink-3); margin-top: -10px; }
    .tabs { width: 100%; }
    .tabs .seg-btn { flex: 1; justify-content: center; height: 34px; }

    .demo { display: flex; flex-direction: column; gap: 8px; }
    .demo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .demo-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 38px; border: 1px solid var(--line-strong); background: var(--surface); border-radius: var(--r-full); font-size: 0.8125rem; font-weight: 700; color: var(--ink-2); transition: all 0.15s var(--ease); }
    .demo-btn:hover { border-color: var(--brand-coral); color: var(--brand-coral); background: var(--brand-coral-soft); box-shadow: var(--shadow-coral-glow); }

    .alert { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--r-md); font-size: 0.8125rem; font-weight: 600; }
    .alert-error { background: var(--danger-soft); color: var(--danger); }
    .alert-ok { background: var(--success-soft); color: var(--success); }

    .role-choice { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .role-opt { display: flex; align-items: center; gap: 10px; padding: 12px 14px; text-align: left; border: 1px solid var(--line-strong); background: var(--surface); border-radius: var(--r-2xl); color: var(--ink-2); transition: all 0.15s var(--ease); }
    .role-opt span { display: flex; flex-direction: column; line-height: 1.25; }
    .role-opt small { color: var(--ink-3); font-size: 0.75rem; }
    .role-opt.active { border-color: var(--brand-purple); background: var(--brand-purple-soft); color: var(--brand-purple); box-shadow: var(--shadow-purple-glow); }

    @media (max-width: 900px) {
      .login { grid-template-columns: minmax(0, 1fr); }
      .brand-panel { display: none; }
    }
  `]
})
export class LoginComponent {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly tab = signal<'login' | 'register'>('login');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  username = 'admin';
  password = 'admin123';

  regUsername = '';
  regEmail = '';
  regPassword = '';
  regRole: Rol = 'CLIENTE';

  switchTab(t: 'login' | 'register'): void {
    this.tab.set(t);
    this.error.set(null);
    this.success.set(null);
  }

  fill(user: string, pass: string): void {
    this.username = user;
    this.password = pass;
    this.error.set(null);
  }

  async onLogin(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.api.login({ username: this.username, password: this.password });
      if (this.auth.apiMode() === 'live') {
        // En modo real el AuthResponse trae token y rol; se guarda la sesión.
        const token = this.auth.token();
        if (!token) throw new Error('El servidor no devolvió un token.');
      }
      await this.router.navigate(['/resumen']);
    } catch (err: any) {
      this.error.set(err.error?.mensaje ?? err.error?.message ?? err.message ?? 'Credenciales inválidas o cuenta no activa.');
    } finally {
      this.loading.set(false);
    }
  }

  async onRegister(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.success.set(null);
    try {
      const res = await this.api.register({
        username: this.regUsername,
        email: this.regEmail,
        password: this.regPassword,
        rol: this.regRole
      });
      this.success.set(res?.message ?? 'Registro procesado correctamente.');
      if (this.regRole === 'CLIENTE') {
        setTimeout(() => {
          this.username = this.regUsername;
          this.switchTab('login');
        }, 1400);
      }
    } catch (err: any) {
      this.error.set(err.error?.mensaje ?? err.error?.message ?? err.message ?? 'No se pudo completar el registro.');
    } finally {
      this.loading.set(false);
    }
  }
}
