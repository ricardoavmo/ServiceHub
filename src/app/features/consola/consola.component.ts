import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';
import { IconComponent } from '../../shared/icon.component';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

interface Endpoint {
  method: Method;
  path: string;
  desc: string;
  body?: string;
}

interface Group {
  name: string;
  items: Endpoint[];
}

const CATALOG: Group[] = [
  {
    name: 'Autenticación',
    items: [
      { method: 'POST', path: '/auth/login', desc: 'Inicia sesión y devuelve el JWT', body: '{\n  "username": "admin",\n  "password": "admin123"\n}' },
      { method: 'GET', path: '/auth/me', desc: 'Datos del usuario en sesión' }
    ]
  },
  {
    name: 'Solicitudes',
    items: [
      { method: 'GET', path: '/solicitudes', desc: 'Lista todas las solicitudes' },
      { method: 'GET', path: '/solicitudes/mis-solicitudes', desc: 'Solicitudes del usuario autenticado' },
      { method: 'POST', path: '/solicitudes', desc: 'Crea una solicitud en estado SOLICITADA', body: '{\n  "descripcion": "Fuga de agua en lavamanos",\n  "direccion": "Av. Larco 100",\n  "distrito": "Miraflores",\n  "prioridad": "ALTA",\n  "especialidadId": 2\n}' },
      { method: 'POST', path: '/solicitudes/103/asignar-auto', desc: 'Asignación automática por distrito y calificación', body: '{}' },
      { method: 'POST', path: '/solicitudes/103/asignar', desc: 'Asignación manual de técnico', body: '{\n  "tecnicoId": 1\n}' },
      { method: 'PUT', path: '/solicitudes/101/diagnostico', desc: 'Registra el diagnóstico (pasa a EN_PROCESO)', body: '{\n  "diagnostico": "Cambio de empaquetadura completado."\n}' },
      { method: 'PUT', path: '/solicitudes/101/completar', desc: 'Finaliza el trabajo y libera al técnico', body: '{}' },
      { method: 'GET', path: '/solicitudes/filtro/estado-distrito?estado=SOLICITADA&distrito=San Isidro', desc: 'Filtro JPQL por estado y distrito' },
      { method: 'DELETE', path: '/solicitudes/104', desc: 'Cancelación lógica de la solicitud' }
    ]
  },
  {
    name: 'Técnicos',
    items: [
      { method: 'GET', path: '/tecnicos', desc: 'Lista técnicos activos' },
      { method: 'GET', path: '/tecnicos/pendientes', desc: 'Técnicos pendientes de aprobación' },
      { method: 'GET', path: '/tecnicos/disponibles', desc: 'Técnicos en estado DISPONIBLE' },
      { method: 'GET', path: '/tecnicos/calificacion-minima?min=4.5', desc: 'Filtro JPQL por nota mínima' },
      { method: 'PATCH', path: '/tecnicos/4/aprobar', desc: 'Aprueba un técnico pendiente', body: '{}' },
      { method: 'PATCH', path: '/tecnicos/5/rechazar', desc: 'Rechaza un técnico pendiente', body: '{}' }
    ]
  },
  {
    name: 'Clientes',
    items: [
      { method: 'GET', path: '/clientes', desc: 'Lista clientes activos' },
      { method: 'PATCH', path: '/clientes/4/reactivar', desc: 'Reactiva un cliente y su usuario', body: '{}' }
    ]
  },
  {
    name: 'Especialidades',
    items: [
      { method: 'GET', path: '/especialidades', desc: 'Lista especialidades' },
      { method: 'POST', path: '/especialidades', desc: 'Crea una especialidad', body: '{\n  "nombre": "Cerrajería industrial",\n  "descripcion": "Apertura y blindaje corporativo",\n  "tarifaBase": 90\n}' }
    ]
  }
];

@Component({
  selector: 'app-consola',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">Consola de endpoints</h1>
          <p class="page-desc">
            Rutas de <code>ENDPOINTS.md</code> contra
            <strong>{{ auth.apiMode() === 'live' ? 'el backend real en ' + api.baseUrl : 'el modo simulado (sin red)' }}</strong>.
            Cambia el origen de datos desde la barra superior.
          </p>
        </div>
      </div>

      <div class="grid-12">
        <!-- Catálogo -->
        <section class="panel span-4 catalog">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Catálogo</h2>
              <p class="panel-sub">Selecciona una ruta para cargarla</p>
            </div>
          </div>
          <div class="catalog-list">
            @for (g of filteredCatalog(); track g.name) {
              <div class="cat-group">
                <span class="cat-heading">{{ g.name }}</span>
                @for (ep of g.items; track ep.path + ep.method) {
                  <button type="button" class="cat-item" [class.active]="isActive(ep)" (click)="select(ep)">
                    <span class="verb" [class]="'verb v-' + ep.method.toLowerCase()">{{ ep.method }}</span>
                    <span class="cat-text">
                      <code class="cat-path">{{ ep.path }}</code>
                      <span class="cat-desc">{{ ep.desc }}</span>
                    </span>
                  </button>
                }
              </div>
            } @empty {
              <div class="empty"><strong>Sin resultados</strong><span>Ninguna ruta coincide con la búsqueda.</span></div>
            }
          </div>
        </section>

        <!-- Petición / respuesta -->
        <div class="span-8 stack">
          <section class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Petición</h2>
              <span class="badge" [class]="'badge ' + (auth.apiMode() === 'live' ? 'b-accent' : 'b-info')">{{ auth.apiMode() === 'live' ? 'Backend real' : 'Simulado' }}</span>
            </div>
            <div class="panel-body form-stack">
              <div class="request-bar">
                <select class="select method-select" [ngModel]="method()" (ngModelChange)="method.set($event)" aria-label="Método HTTP">
                  <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
                </select>
                <div class="url-box">
                  <span class="url-base">{{ api.baseUrl }}</span>
                  <input class="url-input" [ngModel]="endpoint()" (ngModelChange)="endpoint.set($event)" placeholder="/solicitudes" aria-label="Ruta" />
                </div>
                <button type="button" class="btn btn-primary" [disabled]="loading()" (click)="run()">
                  <app-icon name="play" [size]="14" /> {{ loading() ? 'Enviando' : 'Enviar' }}
                </button>
              </div>

              <div class="auth-line">
                <app-icon name="lock" [size]="14" />
                <span>Authorization:</span>
                <code>Bearer {{ tokenPreview() }}</code>
              </div>

              @if (hasBody()) {
                <div class="field">
                  <label class="label" for="c-body">Cuerpo JSON</label>
                  <textarea id="c-body" class="textarea code-area" rows="6" [ngModel]="payload()" (ngModelChange)="payload.set($event)" spellcheck="false"></textarea>
                </div>
              }
            </div>
          </section>

          <section class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Respuesta</h2>
              <div class="toolbar-group">
                @if (status() !== null) {
                  <span class="badge" [class]="'badge ' + (status()! < 400 ? 'b-success' : 'b-danger')">HTTP {{ status() }}</span>
                  <span class="muted"><app-icon name="clock" [size]="13" /> {{ elapsed() }} ms</span>
                }
              </div>
            </div>
            <pre class="response"><code>{{ response() ?? '// Envía una petición para ver la respuesta del servidor.' }}</code></pre>
          </section>

          <section class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Historial de la sesión</h2>
                <p class="panel-sub">Incluye las llamadas hechas desde cualquier pantalla</p>
              </div>
            </div>
            <div class="table-wrap history">
              <table class="table">
                <thead><tr><th>Hora</th><th>Método</th><th>Ruta</th><th>Estado</th><th>Tiempo</th><th>Origen</th></tr></thead>
                <tbody>
                  @for (l of api.apiLogs(); track l.id) {
                    <tr>
                      <td class="muted">{{ l.timestamp }}</td>
                      <td><span class="verb" [class]="'verb v-' + l.method.toLowerCase()">{{ l.method }}</span></td>
                      <td><code>{{ l.endpoint }}</code></td>
                      <td><span class="badge" [class]="'badge ' + (l.statusCode < 400 ? 'b-success' : 'b-danger')">{{ l.statusCode }}</span></td>
                      <td>{{ l.durationMs }} ms</td>
                      <td class="muted">{{ l.isMock ? 'Simulado' : 'Backend' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6"><div class="empty"><strong>Aún no hay llamadas</strong><span>Las peticiones aparecerán aquí.</span></div></td></tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .stack { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    .catalog { align-self: start; max-height: calc(100vh - 190px); }
    .catalog-list { overflow-y: auto; padding: 8px 12px 16px; display: flex; flex-direction: column; gap: 14px; }
    .cat-group { display: flex; flex-direction: column; gap: 2px; }
    .cat-heading { font-size: 0.6875rem; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; color: var(--ink-3); padding: 8px 8px 4px; }
    .cat-item { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 8px; border: 1px solid transparent; border-radius: 10px; background: transparent; text-align: left; transition: all 0.15s var(--ease); }
    .cat-item:hover { background: var(--surface-2); }
    .cat-item.active { background: var(--violet-soft); border-color: #D9CCFB; }
    .cat-text { display: flex; flex-direction: column; min-width: 0; }
    .cat-path { font-weight: 700; font-size: 0.8125rem; word-break: break-all; }
    .cat-desc { font-size: 0.75rem; color: var(--ink-3); }

    .verb { display: inline-flex; justify-content: center; min-width: 54px; padding: 2px 6px; border-radius: 6px; font-family: var(--mono); font-size: 0.6875rem; font-weight: 700; flex-shrink: 0; }
    .v-get { background: var(--info-soft); color: var(--info); }
    .v-post { background: var(--success-soft); color: var(--success); }
    .v-put { background: var(--warning-soft); color: var(--warning); }
    .v-patch { background: var(--violet-soft); color: var(--violet); }
    .v-delete { background: var(--danger-soft); color: var(--danger); }

    .request-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .method-select { width: 112px; font-family: var(--mono); font-weight: 700; }
    .url-box { flex: 1; min-width: 220px; display: flex; align-items: center; height: 40px; padding: 0 12px; border: 1px solid var(--line-strong); border-radius: var(--r-md); background: var(--surface); }
    .url-box:focus-within { border-color: var(--violet); box-shadow: 0 0 0 3px rgba(109, 69, 240, 0.16); }
    .url-base { font-family: var(--mono); font-size: 0.8125rem; color: var(--ink-3); white-space: nowrap; }
    .url-input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font-family: var(--mono); font-size: 0.8125rem; font-weight: 600; }

    .auth-line { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--r-md); font-size: 0.8125rem; color: var(--ink-3); flex-wrap: wrap; }
    .auth-line code { color: var(--violet); font-weight: 600; word-break: break-all; }
    .code-area { font-family: var(--mono); font-size: 0.8125rem; background: #14141A; color: #9DD5FF; border-color: #14141A; }
    .code-area:focus { border-color: var(--violet); }

    .response { margin: 0; padding: 16px 20px; background: #14141A; color: #B5F0D3; font-family: var(--mono); font-size: 0.8125rem; line-height: 1.6; max-height: 320px; overflow: auto; border-radius: 0 0 var(--r-lg) var(--r-lg); }
    .history { max-height: 260px; overflow-y: auto; }
    .history .table th { position: sticky; top: 0; }
  `]
})
export class ConsolaComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);

  readonly method = signal<Method>('GET');
  readonly endpoint = signal<string>('/solicitudes');
  readonly payload = signal<string>('');
  readonly loading = signal(false);
  readonly status = signal<number | null>(null);
  readonly response = signal<string | null>(null);
  readonly elapsed = signal<number | null>(null);

  readonly hasBody = computed(() => this.method() !== 'GET' && this.method() !== 'DELETE');

  readonly tokenPreview = computed(() => {
    const t = this.auth.token();
    return t ? `${t.substring(0, 28)}…` : '(sin token)';
  });

  readonly filteredCatalog = computed(() => {
    const q = this.ui.search().toLowerCase().trim();
    if (!q) return CATALOG;
    return CATALOG
      .map(g => ({
        name: g.name,
        items: g.items.filter(i => i.path.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q) || i.method.toLowerCase().includes(q))
      }))
      .filter(g => g.items.length > 0);
  });

  isActive(ep: Endpoint): boolean {
    return ep.method === this.method() && ep.path === this.endpoint();
  }

  select(ep: Endpoint): void {
    this.method.set(ep.method);
    this.endpoint.set(ep.path);
    this.payload.set(ep.body ?? '');
    this.status.set(null);
    this.response.set(null);
    this.elapsed.set(null);
  }

  async run(): Promise<void> {
    let body: unknown = undefined;
    if (this.hasBody() && this.payload().trim()) {
      try {
        body = JSON.parse(this.payload());
      } catch {
        this.ui.showToast('JSON inválido', 'Corrige el cuerpo de la petición antes de enviarla.', 'error');
        return;
      }
    }

    this.loading.set(true);
    const start = performance.now();
    try {
      const res = await this.api.executeCustomRequest(this.method(), this.endpoint(), body);
      this.status.set(res.status);
      this.response.set(JSON.stringify(res.data ?? null, null, 2));
    } catch (err: any) {
      this.status.set(err.status ?? 500);
      this.response.set(JSON.stringify(err.error ?? { error: err.message }, null, 2));
    } finally {
      this.elapsed.set(Math.round(performance.now() - start));
      this.loading.set(false);
    }
  }
}
