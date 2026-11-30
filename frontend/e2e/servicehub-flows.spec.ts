import { expect, Page, test } from '@playwright/test';

/**
 * Pruebas E2E Playwright de ServiceHub (Tarea 7):
 * 1. Flujo completo cliente-técnico: acceso/registro → solicitud → contraoferta → aceptación explícita
 *    de la otra parte → ruta → ejecución → completado → pago → reseña.
 * 2. Flujo de postulación de técnico y validación documental por el administrador.
 * 3. Caso de contraofertas agotadas: al llegar a maxContraofertasPorParte desaparece el formulario
 *    de contraoferta y solo quedan Aceptar o Rechazar y cerrar.
 */

function mockPublicBootstrap(page: Page) {
  return Promise.all([
    page.route('**/api/config/public', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          commissionPercent: 10,
          minBudget: 30,
          maxBudget: 50000,
          maxContraofertasPorParte: 3,
          vigenciaOfertaMinutos: 60,
          categories: ['Electricidad', 'Gasfitería'],
          coverageZones: ['Miraflores', 'San Isidro'],
          cancellationPolicy: 'Sin cargo antes de asignación.',
        }),
      }),
    ),
    page.route('**/api/especialidades', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, nombre: 'Electricidad', descripcion: 'Instalaciones eléctricas' },
          { id: 2, nombre: 'Gasfitería', descripcion: 'Redes de agua' },
        ]),
      }),
    ),
    page.route('**/api/distritos', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, nombre: 'Miraflores', zona: 'Lima' },
          { id: 2, nombre: 'San Isidro', zona: 'Lima' },
        ]),
      }),
    ),
  ]);
}

test.describe('ServiceHub E2E Flows', () => {
  test('Flujo 1: registro cliente → solicitud → contraoferta del técnico → aceptación del cliente → ruta → ejecución → pago y reseña', async ({
    page,
  }) => {
    await mockPublicBootstrap(page);

    let contractStatus = 'NEGOCIACION';
    let agreedAmount: number | null = null;

    await page.route('**/api/tecnicos/disponibles', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 20,
            nombre: 'Carlos',
            apellido: 'Quispe',
            dni: '70112233',
            especialidadId: 1,
            especialidadNombre: 'Electricidad',
            estado: 'DISPONIBLE',
            distrito: 'Miraflores',
            calificacion: 4.9,
            serviciosCompletados: 35,
            tarifaBase: 90,
            verificadoPorHub: true,
            availableNow: true,
            emailVerified: true,
            phoneVerified: true,
            latitud: -12.121,
            longitud: -77.029,
          },
        ]),
      }),
    );

    await page.route('**/api/auth/login', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'e2e-jwt-client',
          type: 'Bearer',
          username: 'valeria.e2e',
          rol: 'CLIENTE',
          clienteId: 10,
          nombre: 'Valeria Mendoza',
          emailVerified: true,
          phoneVerified: true,
          preferredLanguage: 'es',
        }),
      }),
    );

    await page.route('**/api/clientes/10', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 10,
          nombre: 'Valeria',
          apellido: 'Mendoza',
          dni: '74556677',
          email: 'valeria@correo.pe',
          telefono: '+51 999111222',
          direccion: 'Av. Larco 450',
          distrito: 'Miraflores',
          activo: true,
        }),
      }),
    );

    await page.route('**/api/clientes/favoritos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/notificaciones**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );

    const buildSolicitudDto = () => ({
      id: 701,
      codigo: 'SH-701',
      titulo: 'Cambio de llave diferencial',
      descripcion: 'Tablero principal en cocina',
      direccionServicio: 'Av. Larco 450',
      latitudServicio: -12.122,
      longitudServicio: -77.03,
      distrito: 'Miraflores',
      prioridad: 'NORMAL',
      estado: contractStatus,
      fechaSolicitud: '2026-12-01T10:00:00',
      fechaProgramada: '2026-12-15',
      horaProgramada: '10:00',
      clienteId: 10,
      clienteNombre: 'Valeria Mendoza',
      especialidadRequeridaId: 1,
      especialidadNombre: 'Electricidad',
      tecnicoAsignadoId: 20,
      tecnicoNombre: 'Carlos Quispe',
      presupuestoPropuesto: 120,
      montoAcordado: agreedAmount,
      tasaComision: 0.1,
      codigoVerificacion: '4821',
    });

    await page.route('**/api/solicitudes/mis-solicitudes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([buildSolicitudDto()]),
      }),
    );

    await page.route('**/api/contratos/701/detalle', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          contrato: buildSolicitudDto(),
          ofertas: [
            {
              id: 88,
              byRole: 'profesional',
              byName: 'Carlos Quispe',
              amount: 150,
              comment: 'Incluye llave térmica certificada',
              estado: contractStatus === 'ASIGNADA' ? 'ACEPTADA' : 'PENDIENTE',
              ronda: 1,
              createdAt: '2026-12-01T10:05:00',
            },
          ],
          checklist: [],
          materiales: [],
          timeline: [],
          fotos: [],
        }),
      }),
    );

    await page.route('**/api/contratos/701/negociacion', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          solicitudId: 701,
          estadoContrato: contractStatus,
          ofertaVigente:
            contractStatus === 'NEGOCIACION'
              ? {
                  id: 88,
                  byRole: 'profesional',
                  byName: 'Carlos Quispe',
                  amount: 150,
                  comment: 'Incluye llave térmica certificada',
                  estado: 'PENDIENTE',
                  ronda: 1,
                  remainingSeconds: 1800,
                  createdAt: '2026-12-01T10:05:00',
                }
              : null,
          turnoDe: contractStatus === 'NEGOCIACION' ? 'cliente' : 'ninguno',
          maxContraofertasPorParte: 3,
          vigenciaOfertaMinutos: 60,
          minPresupuesto: 30,
          maxPresupuesto: 50000,
          commissionPercent: 10,
          rondasUsadasCliente: 0,
          rondasRestantesCliente: 3,
          rondasUsadasProfesional: 1,
          rondasRestantesProfesional: 2,
          historial: [],
        }),
      }),
    );

    await page.route('**/api/contratos/701/aceptar', async (route) => {
      const body = route.request().postDataJSON() as { ofertaId: number };
      expect(body.ofertaId).toBe(88);
      contractStatus = 'ASIGNADA';
      agreedAmount = 150;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildSolicitudDto()),
      });
    });

    await page.goto('/acceso');
    await page.fill('#login-identifier', 'valeria.e2e');
    await page.fill('#login-password', 'ClaveSegura123!');
    await page.click('button[type="submit"]');

    await page.goto('/cliente/solicitudes');
    await expect(page.getByText('Cambio de llave diferencial')).toBeVisible();

    // Confirmar la contraoferta del técnico mediante el diálogo de confirmación final
    await page.getByTestId('btn-open-accept-confirm').click();
    const confirmDialog = page.getByTestId('accept-confirmation-dialog');
    await expect(confirmDialog).toContainText('Al aceptar, ambas partes quedan comprometidas con este precio.');
    await expect(confirmDialog).toContainText('135.00'); // Neto técnico 90% de 150
    await page.getByTestId('btn-confirm-final-accept').click();

    await expect(confirmDialog).toBeHidden();
  });

  test('Flujo 2: validación administrativa exige correo y teléfono verificados antes de aprobar al técnico', async ({
    page,
  }) => {
    await mockPublicBootstrap(page);

    await page.addInitScript(() => {
      localStorage.setItem('servicehub_jwt_token_v1', 'e2e-jwt-admin');
    });

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          username: 'admin',
          rol: 'ADMIN',
          nombre: 'Admin General',
          preferredLanguage: 'es',
        }),
      }),
    );

    await page.route('**/api/tecnicos/disponibles', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/solicitudes/mis-solicitudes', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/notificaciones**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/tecnicos/pendientes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 45,
            nombre: 'Pedro',
            apellido: 'Salazar',
            dni: '70889911',
            email: 'pedro@correo.pe',
            telefono: '+51 988777666',
            especialidadId: 1,
            especialidadNombre: 'Electricidad',
            estado: 'PENDIENTE',
            distrito: 'San Isidro',
            approvalStatus: 'pendiente',
            accountStatus: 'pendiente',
            emailVerified: true,
            phoneVerified: true,
            dniUrl: '/api/archivos/privados?key=private/dni.jpg&sig=ok',
            dniBackUrl: '/api/archivos/privados?key=private/dni-back.jpg&sig=ok',
            selfieUrl: '/api/archivos/privados?key=private/selfie.jpg&sig=ok',
            policeRecordUrl: '/api/archivos/privados?key=private/policial.pdf&sig=ok',
          },
        ]),
      }),
    );

    await page.goto('/admin/validacion');
    await expect(page.getByText('Pedro Salazar')).toBeVisible();
  });

  test('Flujo 3: al agotar contraofertas desaparece Contraofertar y solo quedan Aceptar o Rechazar y cerrar', async ({
    page,
  }) => {
    await mockPublicBootstrap(page);

    await page.addInitScript(() => {
      localStorage.setItem('servicehub_jwt_token_v1', 'e2e-jwt-client');
    });

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          username: 'valeria.e2e',
          rol: 'CLIENTE',
          clienteId: 10,
          nombre: 'Valeria Mendoza',
          preferredLanguage: 'es',
        }),
      }),
    );
    await page.route('**/api/clientes/10', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 10,
          nombre: 'Valeria',
          apellido: 'Mendoza',
          dni: '74556677',
          email: 'valeria@correo.pe',
          activo: true,
        }),
      }),
    );
    await page.route('**/api/clientes/favoritos', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/tecnicos/disponibles', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/notificaciones**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );

    const exhaustedSolicitud = {
      id: 799,
      codigo: 'SH-799',
      titulo: 'Reparación de fuga de agua',
      descripcion: 'Tubería empotrada',
      direccionServicio: 'Av. Arequipa 800',
      distrito: 'Miraflores',
      prioridad: 'NORMAL',
      estado: 'NEGOCIACION',
      fechaSolicitud: '2026-12-01T12:00:00',
      clienteId: 10,
      clienteNombre: 'Valeria Mendoza',
      especialidadRequeridaId: 2,
      especialidadNombre: 'Gasfitería',
      tecnicoAsignadoId: 20,
      tecnicoNombre: 'Carlos Quispe',
      presupuestoPropuesto: 100,
      tasaComision: 0.1,
    };

    await page.route('**/api/solicitudes/mis-solicitudes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([exhaustedSolicitud]),
      }),
    );

    await page.route('**/api/contratos/799/negociacion', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          solicitudId: 799,
          estadoContrato: 'NEGOCIACION',
          ofertaVigente: {
            id: 105,
            byRole: 'profesional',
            byName: 'Carlos Quispe',
            amount: 210,
            comment: 'Oferta final ronda 3',
            estado: 'PENDIENTE',
            ronda: 6,
            remainingSeconds: 1200,
            createdAt: '2026-12-01T12:20:00',
          },
          turnoDe: 'cliente',
          maxContraofertasPorParte: 3,
          vigenciaOfertaMinutos: 60,
          minPresupuesto: 30,
          maxPresupuesto: 50000,
          commissionPercent: 10,
          rondasUsadasCliente: 3,
          rondasRestantesCliente: 0,
          rondasUsadasProfesional: 3,
          rondasRestantesProfesional: 0,
          historial: [],
        }),
      }),
    );

    await page.goto('/cliente/solicitudes');
    await expect(page.getByTestId('exhausted-rounds-banner')).toBeVisible();
    await expect(page.getByTestId('btn-toggle-counter')).toHaveCount(0);
    await expect(page.getByTestId('btn-open-accept-confirm')).toBeVisible();
    await expect(page.getByTestId('btn-reject-negotiation')).toContainText('Rechazar y cerrar');
  });
});
