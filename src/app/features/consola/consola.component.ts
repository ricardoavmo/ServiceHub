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
          <div class="kicker-pill">
            <span class="pulse-dot"></span>
            <span>DIAGNÓSTICO Y CONECTIVIDAD REST</span>
          </div>
          <h1 class="page-title">Consola de endpoints</h1>
          <p class="page-desc">
            Prueba directa contra <strong>{{ auth.apiMode() === 'live' ? 'el backend en ' + api.baseUrl : 'el motor simulado reactivo' }}</strong>.
            Puedes alternar entre datos en memoria y Spring Boot desde la barra superior.
          </p>
        </div>
      </div>

      <div class="grid-12">
        <!-- Catálogo de Rutas -->
        <section class="card-tactile span-4 catalog-panel">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">CATÁLOGO DE CONTRATO</span>
              <h2 class="panel-title">Endpoints</h2>
              <p class="panel-sub">Selecciona una ruta para precargarla</p>
            </div>
          </div>
          <div class="catalog-list">
            @for (g of filteredCatalog(); track g.name) {
              <div class="cat-group">
                <span class="cat-heading">{{ g.name }}</span>
                @for (ep of g.items; track ep.path + ep.method) {
                  <button type="button" class="cat-item" [class.active]="isActive(ep)" (click)="select(ep)">
                    <span class="verb" [class]="'verb v-' + ep.method.toLowerCase()">{{ ep.method }}</span>
                    <div class="cat-text">
                      <code class="cat-path">{{ ep.path }}</code>
                      <span class="cat-desc">{{ ep.desc }}</span>
                    </div>
                  </button>
                }
              </div>
            } @empty {
              <div class="empty-state">
                <div class="empty-title">Sin resultados</div>
                <div class="empty-sub">Ningún endpoint coincide con tu búsqueda.</div>
              </div>
            }
          </div>
        </section>

        <!-- Petición y Respuesta -->
        <div class="span-8 right-stack">
          <!-- Petición -->
          <section class="card-tactile req-panel">
            <div class="panel-head flex-between">
              <div>
                <span class="panel-kicker">CONSTRUCTOR HTTP</span>
                <h2 class="panel-title">Petición</h2>
              </div>
              <span class="mode-capsule" [class.mode-live]="auth.apiMode() === 'live'" [class.mode-mock]="auth.apiMode() !== 'live'">
                <span class="mode-dot"></span>
                <span>{{ auth.apiMode() === 'live' ? 'Spring Boot 8080' : 'Modo Simulado' }}</span>
              </span>
            </div>

            <div class="form-stack">
              <div class="request-bar">
                <div class="method-capsule">
                  <select class="method-select" [ngModel]="method()" (ngModelChange)="method.set($event)" aria-label="Método HTTP">
                    <option>GET</option>
                    <option>POST</option>
                    <option>PUT</option>
                    <option>PATCH</option>
                    <option>DELETE</option>
                  </select>
                </div>
                <div class="url-capsule">
                  <span class="url-base">{{ api.baseUrl }}</span>
                  <input class="url-input" [ngModel]="endpoint()" (ngModelChange)="endpoint.set($event)" placeholder="/solicitudes" aria-label="Ruta" />
                </div>
                <button type="button" class="btn btn-primary btn-tactile-coral" [disabled]="loading()" (click)="run()">
                  <app-icon name="play" [size]="14" />
                  <span>{{ loading() ? 'Enviando...' : 'Ejecutar' }}</span>
                </button>
              </div>

              <div class="auth-bar">
                <div class="auth-pill">
                  <app-icon name="lock" [size]="13" />
                  <span class="auth-label">Authorization:</span>
                </div>
                <code class="auth-token">Bearer {{ tokenPreview() }}</code>
              </div>

              @if (hasBody()) {
                <div class="field-tactile">
                  <label class="field-label" for="c-body">Cuerpo de la petición (JSON Payload)</label>
                  <textarea
                    id="c-body"
                    class="code-textarea"
                    rows="6"
                    [ngModel]="payload()"
                    (ngModelChange)="payload.set($event)"
                    spellcheck="false"
                  ></textarea>
                </div>
              }
            </div>
          </section>

          <!-- Respuesta -->
          <section class="card-tactile res-panel">
            <div class="panel-head flex-between">
              <div>
                <span class="panel-kicker">SALIDA DEL SERVIDOR</span>
                <h2 class="panel-title">Respuesta</h2>
              </div>
              <div class="res-meta">
                @if (status() !== null) {
                  <span class="status-code-pill" [class.sc-ok]="status()! < 400" [class.sc-err]="status()! >= 400">
                    HTTP {{ status() }}
                  </span>
                  <span class="time-pill">
                    <app-icon name="clock" [size]="12" />
                    <span>{{ elapsed() }} ms</span>
                  </span>
                }
              </div>
            </div>
            <pre class="code-terminal"><code>{{ response() ?? '// Selecciona una ruta y presiona Ejecutar para ver la respuesta del servidor.' }}</code></pre>
          </section>

          <!-- Historial -->
          <section class="card-tactile history-panel">
            <div class="panel-head">
              <div>
                <span class="panel-kicker">AUDITORÍA LOCAL</span>
                <h2 class="panel-title">Historial de llamadas de la sesión</h2>
                <p class="panel-sub">Registra llamadas directas y telemetría de las vistas del sistema</p>
              </div>
            </div>
            <div class="table-wrap history-wrap">
              <table class="table-tactile">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Método</th>
                    <th>Endpoint</th>
                    <th>Código</th>
                    <th>Latencia</th>
                    <th>Origen</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of api.apiLogs(); track l.id) {
                    <tr class="tactile-row">
                      <td class="history-time">{{ l.timestamp }}</td>
                      <td><span class="verb" [class]="'verb v-' + l.method.toLowerCase()">{{ l.method }}</span></td>
                      <td><code class="history-endpoint">{{ l.endpoint }}</code></td>
                      <td>
                        <span class="status-code-pill" [class.sc-ok]="l.statusCode < 400" [class.sc-err]="l.statusCode >= 400">
                          {{ l.statusCode }}
                        </span>
                      </td>
                      <td class="history-latency">{{ l.durationMs }} ms</td>
                      <td>
                        <span class="origin-tag" [class.org-mock]="l.isMock" [class.org-live]="!l.isMock">
                          {{ l.isMock ? 'Simulado' : 'Backend' }}
                        </span>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6">
                        <div class="empty-state">
                          <div class="empty-title">Sin llamadas en el historial</div>
                          <div class="empty-sub">Las interacciones con la API aparecerán aquí en tiempo real.</div>
                        </div>
                      </td>
                    </tr>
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
    .kicker-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 9999px;
      background: rgba(121, 82, 252, 0.08);
      color: var(--brand-purple);
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      margin-bottom: 8px;
    }
    .pulse-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--brand-purple);
      animation: pulseSoft 2s infinite ease-in-out;
    }
    @keyframes pulseSoft {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.85); }
    }

    .btn-tactile-coral {
      background: var(--brand-coral) !important;
      color: #FFFFFF !important;
      border-radius: 9999px;
      padding: 10px 22px;
      font-weight: 700;
      box-shadow: 0 8px 18px -4px rgba(255, 87, 56, 0.35);
      border: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      cursor: pointer;
    }
    .btn-tactile-coral:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 12px 22px -4px rgba(255, 87, 56, 0.45);
    }
    .btn-tactile-coral:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .catalog-panel {
      padding: 20px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
      align-self: start;
      max-height: calc(100vh - 180px);
      display: flex;
      flex-direction: column;
    }
    .catalog-list {
      overflow-y: auto;
      padding: 8px 4px 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .cat-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .cat-heading {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--ink-3);
      padding: 6px 8px 2px;
    }
    .cat-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: 100%;
      padding: 9px 10px;
      border: 1px solid transparent;
      border-radius: 12px;
      background: transparent;
      text-align: left;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .cat-item:hover {
      background: #F4F5F7;
    }
    .cat-item.active {
      background: rgba(121, 82, 252, 0.08);
      border-color: rgba(121, 82, 252, 0.25);
    }
    .cat-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 2px;
    }
    .cat-path {
      font-family: var(--mono);
      font-weight: 700;
      font-size: 0.8125rem;
      color: var(--brand-charcoal);
      word-break: break-all;
    }
    .cat-desc {
      font-size: 0.75rem;
      color: var(--ink-3);
    }

    .verb {
      display: inline-flex;
      justify-content: center;
      min-width: 52px;
      padding: 2px 6px;
      border-radius: 6px;
      font-family: var(--mono);
      font-size: 0.6875rem;
      font-weight: 800;
      flex-shrink: 0;
    }
    .v-get { background: #EFF6FF; color: #2563EB; }
    .v-post { background: #ECFDF5; color: #059669; }
    .v-put { background: #FEF3C7; color: #D97706; }
    .v-patch { background: rgba(121, 82, 252, 0.12); color: var(--brand-purple); }
    .v-delete { background: #FEE2E2; color: #DC2626; }

    .right-stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .req-panel, .res-panel, .history-panel {
      padding: 22px;
      background: #FFFFFF;
      border-radius: 24px;
      box-shadow: 0 10px 24px -12px rgba(17, 17, 22, 0.06), 0 1px 2px rgba(17, 17, 22, 0.04);
      border: 1px solid rgba(17, 17, 22, 0.06);
    }

    .panel-head {
      margin-bottom: 16px;
    }
    .flex-between {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .panel-kicker {
      font-size: 0.6875rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: var(--brand-purple);
      display: block;
      margin-bottom: 4px;
    }
    .panel-title {
      font-size: 1.125rem;
      font-weight: 800;
      color: var(--brand-charcoal);
      margin: 0;
    }
    .panel-sub {
      font-size: 0.75rem;
      color: var(--ink-3);
      margin: 4px 0 0;
    }

    .mode-capsule {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 700;
    }
    .mode-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .mode-live {
      background: rgba(255, 87, 56, 0.1);
      color: var(--brand-coral);
    }
    .mode-live .mode-dot {
      background: var(--brand-coral);
    }
    .mode-mock {
      background: rgba(121, 82, 252, 0.1);
      color: var(--brand-purple);
    }
    .mode-mock .mode-dot {
      background: var(--brand-purple);
    }

    .form-stack {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .request-bar {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .method-capsule {
      background: #F4F5F7;
      border-radius: 12px;
      padding: 0 4px;
      border: 1px solid rgba(17, 17, 22, 0.08);
      display: flex;
      align-items: center;
    }
    .method-select {
      border: none;
      background: transparent;
      padding: 8px 12px;
      font-family: var(--mono);
      font-weight: 800;
      font-size: 0.8125rem;
      color: var(--brand-charcoal);
      outline: none;
      cursor: pointer;
    }
    .url-capsule {
      flex: 1;
      min-width: 240px;
      display: flex;
      align-items: center;
      height: 42px;
      padding: 0 14px;
      border: 1px solid rgba(17, 17, 22, 0.1);
      border-radius: 12px;
      background: #F8F9FA;
      transition: all 0.15s ease;
    }
    .url-capsule:focus-within {
      background: #FFFFFF;
      border-color: var(--brand-purple);
      box-shadow: 0 0 0 3px rgba(121, 82, 252, 0.15);
    }
    .url-base {
      font-family: var(--mono);
      font-size: 0.8125rem;
      color: var(--ink-3);
      white-space: nowrap;
    }
    .url-input {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      font-family: var(--mono);
      font-size: 0.8125rem;
      font-weight: 700;
      color: var(--brand-charcoal);
    }

    .auth-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      background: #F4F5F7;
      border-radius: 12px;
      border: 1px solid rgba(17, 17, 22, 0.06);
    }
    .auth-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: var(--ink-3);
    }
    .auth-label {
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .auth-token {
      font-family: var(--mono);
      font-size: 0.75rem;
      color: var(--brand-purple);
      font-weight: 700;
      word-break: break-all;
    }

    .field-tactile {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .field-label {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--ink-2);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .code-textarea {
      font-family: var(--mono);
      font-size: 0.8125rem;
      background: #111116;
      color: #9DD5FF;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 14px;
      padding: 14px;
      line-height: 1.5;
      outline: none;
    }
    .code-textarea:focus {
      border-color: var(--brand-purple);
      box-shadow: 0 0 0 3px rgba(121, 82, 252, 0.25);
    }

    .res-meta {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .status-code-pill {
      display: inline-flex;
      align-items: center;
      padding: 3px 8px;
      border-radius: 9999px;
      font-family: var(--mono);
      font-size: 0.75rem;
      font-weight: 800;
    }
    .sc-ok { background: #ECFDF5; color: #059669; }
    .sc-err { background: #FEE2E2; color: #DC2626; }
    .time-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.75rem;
      color: var(--ink-3);
      font-family: var(--mono);
    }

    .code-terminal {
      margin: 0;
      padding: 18px;
      background: #111116;
      color: #B5F0D3;
      font-family: var(--mono);
      font-size: 0.8125rem;
      line-height: 1.6;
      max-height: 340px;
      overflow: auto;
      border-radius: 16px;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .history-wrap {
      max-height: 280px;
      overflow-y: auto;
      margin-top: 10px;
    }
    .table-tactile {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0 6px;
    }
    .table-tactile th {
      padding: 8px 12px;
      font-size: 0.6875rem;
      font-weight: 800;
      color: var(--ink-3);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border: none;
      text-align: left;
    }
    .tactile-row td {
      padding: 10px 12px;
      border-top: 1px solid rgba(17, 17, 22, 0.05);
      border-bottom: 1px solid rgba(17, 17, 22, 0.05);
      vertical-align: middle;
    }
    .tactile-row td:first-child {
      border-left: 1px solid rgba(17, 17, 22, 0.05);
      border-top-left-radius: 12px;
      border-bottom-left-radius: 12px;
    }
    .tactile-row td:last-child {
      border-right: 1px solid rgba(17, 17, 22, 0.05);
      border-top-right-radius: 12px;
      border-bottom-right-radius: 12px;
    }

    .history-time {
      font-size: 0.75rem;
      color: var(--ink-3);
      font-family: var(--mono);
    }
    .history-endpoint {
      font-family: var(--mono);
      font-size: 0.75rem;
      color: var(--brand-charcoal);
      font-weight: 700;
    }
    .history-latency {
      font-family: var(--mono);
      font-size: 0.75rem;
      color: var(--ink-2);
    }
    .origin-tag {
      display: inline-flex;
      padding: 2px 8px;
      border-radius: 9999px;
      font-size: 0.6875rem;
      font-weight: 700;
    }
    .org-mock { background: rgba(121, 82, 252, 0.08); color: var(--brand-purple); }
    .org-live { background: rgba(255, 87, 56, 0.08); color: var(--brand-coral); }

    .empty-state {
      padding: 28px 16px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .empty-title {
      font-weight: 700;
      font-size: 0.875rem;
      color: var(--ink);
    }
    .empty-sub {
      font-size: 0.75rem;
      color: var(--ink-3);
    }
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
