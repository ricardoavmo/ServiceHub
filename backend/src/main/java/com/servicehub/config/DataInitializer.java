package com.servicehub.config;

import com.servicehub.model.*;
import com.servicehub.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Inicializador de datos normalizados (3FN): Distritos, Especialidades,
 * Usuarios, Técnicos, Clientes y Solicitud ejemplo.
 * Solo se ejecuta fuera de producción (dev, h2, test).
 */
@Component
@Profile("!prod")
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

        private final DistritoRepository distritoRepository;
        private final EspecialidadRepository especialidadRepository;
        private final UsuarioRepository usuarioRepository;
        private final ClienteRepository clienteRepository;
        private final TecnicoRepository tecnicoRepository;
        private final SolicitudRepository solicitudRepository;
        private final ResenaRepository resenaRepository;
        private final PortfolioWorkRepository portfolioWorkRepository;
        private final ConfiguracionPlataformaRepository configuracionRepository;
        private final OfertaNegociacionRepository ofertaNegociacionRepository;
        private final PasswordEncoder passwordEncoder;

        @Override
        @Transactional
        public void run(String... args) {
                Map<String, List<String>> ciudadesDistritos = new LinkedHashMap<>();
                ciudadesDistritos.put("Lima", List.of("Lima", "Miraflores", "San Isidro", "Santiago de Surco",
                                "Barranco", "San Borja", "Lince", "Magdalena", "Jesús María"));
                ciudadesDistritos.put("Piura", List.of("Piura", "Castilla", "Veintiséis de Octubre",
                                "Catacaos", "Sullana", "Talara", "Paita"));
                ciudadesDistritos.put("Arequipa", List.of("Arequipa", "Yanahuara", "Cayma",
                                "Cerro Colorado", "José Luis Bustamante y Rivero"));
                ciudadesDistritos.put("Trujillo", List.of("Trujillo", "Víctor Larco Herrera",
                                "La Esperanza", "El Porvenir", "Huanchaco"));
                ciudadesDistritos.put("Cusco", List.of("Cusco", "Wanchaq", "San Sebastián",
                                "Santiago", "San Jerónimo"));
                ciudadesDistritos.put("Chiclayo", List.of("Chiclayo", "José Leonardo Ortiz",
                                "La Victoria", "Pimentel"));

                ciudadesDistritos.forEach((ciudad, distritos) -> {
                        for (String nombre : distritos) {
                                distritoRepository.findByNombreIgnoreCase(nombre).ifPresentOrElse(existing -> {
                                        if (!ciudad.equalsIgnoreCase(existing.getZona())) {
                                                existing.setZona(ciudad);
                                                distritoRepository.save(existing);
                                        }
                                }, () -> distritoRepository.save(Distrito.builder()
                                                .nombre(nombre)
                                                .zona(ciudad)
                                                .activo(true)
                                                .build()));
                        }
                });

                if (especialidadRepository.count() == 0) {
                        especialidadRepository.save(Especialidad.builder().nombre("INFORMATICA")
                                        .descripcion("Diagnóstico integral, mantenimiento preventivo/correctivo de computadoras y servidores")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("REDES")
                                        .descripcion("Cableado estructurado, configuración de switches, routers y enlaces de fibra óptica")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("SOPORTE SOTWARE")
                                        .descripcion("Instalación de licencias, migración de bases de datos y soporte a sistemas operativos")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("HARDWARE")
                                        .descripcion("Reparación a nivel de componentes electrónicos, fuentes de poder y tarjetas de video")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("GASFITERIA")
                                        .descripcion("Detección de fugas, grifería, tuberías y mantenimiento de termas")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("ELECTRICIDAD")
                                        .descripcion("Tableros eléctricos, pozo a tierra, luminarias e instalaciones residenciales")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("SOLDADURA")
                                        .descripcion("Estructuras metálicas, rejas, portones y soldadura TIG/MIG")
                                        .build());
                        System.out.println(">> Especialidades cargadas con éxito en el catálogo");
                }

                if (configuracionRepository.count() == 0) {
                        configuracionRepository.save(ConfiguracionPlataforma.builder()
                                        .id(1L)
                                        .commissionPercent(12.0)
                                        .privacyPolicyVersion(com.servicehub.service.PrivacyComplianceService.DEFAULT_POLICY_VERSION)
                                        .cancellationPolicy(
                                                        "Cancelación gratuita hasta 2 horas antes de la cita programada.")
                                        .dataProtectionText(
                                                        com.servicehub.service.PrivacyComplianceService.DEFAULT_DATA_PROTECTION_TEXT)
                                        .build());
                }

                Distrito distLima = distritoRepository.findByNombreIgnoreCase("Lima").orElse(null);
                Distrito distMiraflores = distritoRepository.findByNombreIgnoreCase("Miraflores").orElse(distLima);
                Distrito distSanIsidro = distritoRepository.findByNombreIgnoreCase("San Isidro").orElse(distLima);
                Distrito distSurco = distritoRepository.findByNombreIgnoreCase("Santiago de Surco").orElse(distLima);
                Distrito distBarranco = distritoRepository.findByNombreIgnoreCase("Barranco").orElse(distLima);

                Especialidad espInformatica = especialidadRepository.findByNombre("INFORMATICA").orElse(null);

                if (!usuarioRepository.existsByUsername("admin")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("admin")
                                        .password(passwordEncoder.encode("admin123"))
                                        .rol(Rol.ADMIN)
                                        .activo(true)
                                        .build());
                        System.out.println(">> Usuario ADMIN precargado (admin / admin123) - Gestión General");
                }

                Tecnico tecnicoSemilla = tecnicoRepository.findByDni("10203040").orElseGet(() -> {
                        if (espInformatica == null)
                                return null;
                        Tecnico t = Tecnico.builder()
                                        .nombre("Carlos").apellido("Soto").dni("10203040")
                                        .email("carlos.soto@servicehub.com").telefono("987111222")
                                        .especialidad(espInformatica).distrito(distLima)
                                        .calificacion(4.9).serviciosCompletados(18)
                                        .verificadoPorHub(true).availableNow(true)
                                        .emailVerified(true).phoneVerified(true)
                                        .estado(EstadoTecnico.DISPONIBLE)
                                        .distritosCobertura(distLima != null ? Set.of(distLima) : Set.of())
                                        .build();
                        t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                                        .dniVerified(true).build());
                        return tecnicoRepository.save(t);
                });

                if (!usuarioRepository.existsByUsername("tecnico")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("tecnico")
                                        .password(passwordEncoder.encode("tecnico123"))
                                        .rol(Rol.TECNICO)
                                        .tecnico(tecnicoSemilla)
                                        .activo(true)
                                        .build());
                        System.out.println(
                                        ">> Usuario TECNICO precargado (tecnico / tecnico123) - Carlos Soto (DNI: 10203040)");
                }

                Cliente clienteSemilla = clienteRepository.findByDni("88776655")
                                .orElseGet(() -> clienteRepository.save(Cliente.builder()
                                                .nombre("Roberto").apellido("Gómez").dni("88776655")
                                                .email("roberto.gomez@gmail.com").telefono("987654321")
                                                .direccion("Av. Las Camelias 450, Urb. Jardines")
                                                .emailVerified(true).phoneVerified(true)
                                                .distrito(distLima).activo(true).build()));

                if (!usuarioRepository.existsByUsername("cliente")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("cliente")
                                        .password(passwordEncoder.encode("cliente123"))
                                        .rol(Rol.CLIENTE)
                                        .cliente(clienteSemilla)
                                        .activo(true)
                                        .build());
                        System.out.println(
                                        ">> Usuario CLIENTE precargado (cliente / cliente123) - Roberto Gómez (DNI: 88776655)");
                }

                Especialidad espGasfiteria = especialidadRepository.findByNombre("Gasfitería").orElse(espInformatica);
                Especialidad espElectricidad = especialidadRepository.findByNombre("Electricidad")
                                .orElse(espInformatica);
                Especialidad espSoldadura = especialidadRepository.findByNombre("Soldadura").orElse(espInformatica);

                if (tecnicoRepository.findByDni("44821903").isEmpty() && espGasfiteria != null
                                && distMiraflores != null) {
                        Tecnico t = Tecnico.builder()
                                        .nombre("Carlos").apellido("Quispe Huamán").dni("44821903")
                                        .email("carlos.quispe@servicehub.pe").telefono("+51 987 451 220")
                                        .especialidad(espGasfiteria).distrito(distMiraflores)
                                        .distritosCobertura(
                                                        Set.of(distMiraflores, distSanIsidro, distBarranco, distSurco))
                                        .tarifaBase(85.0).aniosExperiencia(11).calificacion(4.9)
                                        .serviciosCompletados(142)
                                        .verificadoPorHub(true).availableNow(true)
                                        .emailVerified(true).phoneVerified(true)
                                        .avatarUrl("/assets/images/pro_gasfitero_1794952087926.jpg")
                                        .bio("Maestro gasfitero certificado por SENCICO. Detección electrónica de fugas y mantenimiento de termas.")
                                        .latitud(-12.1181).longitud(-77.0334).estado(EstadoTecnico.DISPONIBLE)
                                        .build();
                        t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                                        .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true)
                                        .build());
                        tecnicoRepository.save(t);
                }

                if (tecnicoRepository.findByDni("45112233").isEmpty() && espElectricidad != null
                                && distSanIsidro != null) {
                        Tecnico t = Tecnico.builder()
                                        .nombre("Lucía").apellido("Vargas Paredes").dni("45112233")
                                        .email("lucia.vargas@servicehub.pe").telefono("+51 986 221 104")
                                        .especialidad(espElectricidad).distrito(distSanIsidro)
                                        .distritosCobertura(Set.of(distSanIsidro, distMiraflores))
                                        .tarifaBase(95.0).aniosExperiencia(8).calificacion(4.8).serviciosCompletados(96)
                                        .verificadoPorHub(true).availableNow(true)
                                        .emailVerified(true).phoneVerified(true)
                                        .avatarUrl("/assets/images/pro_electricista_1794952088277.jpg")
                                        .bio("Especialista en tableros eléctricos, llaves diferenciales, pozo a tierra y luminarias LED.")
                                        .latitud(-12.1067).longitud(-77.0256).estado(EstadoTecnico.DISPONIBLE)
                                        .build();
                        t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                                        .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true)
                                        .build());
                        tecnicoRepository.save(t);
                }

                if (tecnicoRepository.findByDni("46998877").isEmpty() && espSoldadura != null && distSurco != null) {
                        Tecnico t = Tecnico.builder()
                                        .nombre("Miguel").apellido("Rojas Castillo").dni("46998877")
                                        .email("miguel.rojas@servicehub.pe").telefono("+51 984 330 891")
                                        .especialidad(espSoldadura).distrito(distSurco)
                                        .distritosCobertura(Set.of(distSurco, distBarranco))
                                        .tarifaBase(110.0).aniosExperiencia(9).calificacion(4.7)
                                        .serviciosCompletados(74)
                                        .verificadoPorHub(true).availableNow(true)
                                        .emailVerified(true).phoneVerified(true)
                                        .avatarUrl("/assets/images/pro_soldador_1794952089058.jpg")
                                        .bio("Soldadura estructural MIG/TIG, reparación de portones metálicos y barandas de acero.")
                                        .latitud(-12.1307).longitud(-77.0152).estado(EstadoTecnico.DISPONIBLE)
                                        .build();
                        t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                                        .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true)
                                        .build());
                        tecnicoRepository.save(t);
                }

                if (solicitudRepository.count() == 0 && clienteSemilla != null && tecnicoSemilla != null
                                && espInformatica != null) {
                        SolicitudServicio sol = SolicitudServicio.builder()
                                        .codigo("SH-2026-001")
                                        .titulo("Mantenimiento preventivo de estación de trabajo")
                                        .descripcion("Limpieza interna, cambio de pasta térmica y diagnóstico de fuente de poder.")
                                        .direccionServicio("Av. Las Camelias 450, Urb. Jardines")
                                        .latitudServicio(-12.1181)
                                        .longitudServicio(-77.0282)
                                        .distrito(distLima)
                                        .prioridad(Prioridad.MEDIA)
                                        .estado(EstadoSolicitud.SOLICITADA)
                                        .cliente(clienteSemilla)
                                        .especialidadRequerida(espInformatica)
                                        .tecnicoAsignado(tecnicoSemilla)
                                        .presupuestoPropuesto(85.0)
                                        .montoAcordado(85.0)
                                        .fechaProgramada("2026-11-18")
                                        .horaProgramada("10:00")
                                        .build();
                        sol.setTracking(TrackingServicio.builder().solicitud(sol).build());
                        sol.setPago(PagoServicio.builder().solicitud(sol).build());
                        sol = solicitudRepository.save(sol);
                        ofertaNegociacionRepository.save(OfertaNegociacion.builder()
                                        .solicitud(sol)
                                        .byRole("cliente")
                                        .byName((clienteSemilla.getNombre() + " " + clienteSemilla.getApellido()).trim())
                                        .amount(85.0)
                                        .comment("Propuesta inicial de presupuesto del cliente")
                                        .estado(EstadoOferta.PENDIENTE)
                                        .ronda(0)
                                        .expiresAt(java.time.LocalDateTime.now().plusMinutes(60))
                                        .build());
                }

                if (resenaRepository.count() == 0 && clienteSemilla != null) {
                        Tecnico carlosQuispe = tecnicoRepository.findByDni("44223311").orElse(null);
                        if (carlosQuispe != null && espGasfiteria != null) {
                                SolicitudServicio solCompletada = SolicitudServicio.builder()
                                                .codigo("SH-2026-002")
                                                .titulo("Reparación de fuga y mantenimiento de terma")
                                                .descripcion("Cambio de válvula de seguridad y sellado de tubería en baño principal.")
                                                .direccionServicio("Calle Schell 345, Miraflores")
                                                .latitudServicio(-12.1244)
                                                .longitudServicio(-77.0295)
                                                .distrito(distMiraflores)
                                                .prioridad(Prioridad.ALTA)
                                                .estado(EstadoSolicitud.CALIFICADA)
                                                .cliente(clienteSemilla)
                                                .especialidadRequerida(espGasfiteria)
                                                .tecnicoAsignado(carlosQuispe)
                                                .presupuestoPropuesto(110.0)
                                                .montoAcordado(110.0)
                                                .fechaProgramada("2026-11-15")
                                                .horaProgramada("11:00")
                                                .build();
                                solCompletada.setTracking(TrackingServicio.builder().solicitud(solCompletada).progresoRuta(100).etaMinutos(0).build());
                                solCompletada.setPago(PagoServicio.builder().solicitud(solCompletada).metodoPago("Yape / Plin").numeroRecibo("REC-202601").build());
                                solCompletada = solicitudRepository.save(solCompletada);

                                resenaRepository.save(Resena.builder()
                                                .solicitud(solCompletada)
                                                .tecnico(carlosQuispe)
                                                .cliente(clienteSemilla)
                                                .authorName(clienteSemilla.getNombre() + " " + clienteSemilla.getApellido())
                                                .authorRole("cliente")
                                                .rating(5)
                                                .comment("Excelente servicio, llegó puntual con el código de verificación, detectó la fuga rápido y dejó todo limpio.")
                                                .tags("Puntual,Limpio,Transparente")
                                                .recommended(true)
                                                .build());
                        }
                }

                if (portfolioWorkRepository.count() == 0) {
                        if (tecnicoSemilla != null) {
                                portfolioWorkRepository.save(PortfolioWork.builder()
                                                .tecnico(tecnicoSemilla)
                                                .title("Mantenimiento completo y cambio de pasta térmica")
                                                .description("Limpieza profunda de estación de trabajo, optimización de flujo de aire y actualización de SSD NVMe.")
                                                .imageUrl("/assets/images/hero_home_service_1794952087666.jpg")
                                                .completedDate("2026-11-12")
                                                .distrito(distLima)
                                                .build());
                                portfolioWorkRepository.save(PortfolioWork.builder()
                                                .tecnico(tecnicoSemilla)
                                                .title("Configuración de red doméstica Wi-Fi Mesh")
                                                .description("Instalación de nodos de alta velocidad, cableado estructurado Cat6 y pruebas de cobertura en 2 pisos.")
                                                .imageUrl("/assets/images/work_plumbing_repair_1794952089375.jpg")
                                                .completedDate("2026-11-05")
                                                .distrito(distMiraflores)
                                                .build());
                        }
                        tecnicoRepository.findByDni("44223311").ifPresent(t -> {
                                portfolioWorkRepository.save(PortfolioWork.builder()
                                                .tecnico(t)
                                                .title("Detección y sellado de fuga en cocina")
                                                .description("Reemplazo de válvula de paso, sifón cromado y prueba hidrostática sin rotura de mayólica.")
                                                .imageUrl("/assets/images/work_plumbing_repair_1794952089375.jpg")
                                                .completedDate("2026-11-14")
                                                .distrito(distMiraflores)
                                                .build());
                                portfolioWorkRepository.save(PortfolioWork.builder()
                                                .tecnico(t)
                                                .title("Mantenimiento integral de terma a gas")
                                                .description("Desincrustación de serpentín, calibración de presión y cambio de mangueras trenzadas.")
                                                .imageUrl("/assets/images/hero_home_service_1794952087666.jpg")
                                                .completedDate("2026-11-02")
                                                .distrito(distSanIsidro)
                                                .build());
                        });
                        tecnicoRepository.findByDni("45112233").ifPresent(t -> portfolioWorkRepository.save(PortfolioWork.builder()
                                        .tecnico(t)
                                        .title("Renovación de tablero eléctrico y llaves diferenciales")
                                        .description("Balanceo de cargas, instalación de llaves termomagnéticas y certificación de pozo a tierra.")
                                        .imageUrl("/assets/images/hero_home_service_1794952087666.jpg")
                                        .completedDate("2026-11-10")
                                        .distrito(distSanIsidro)
                                        .build()));
                        tecnicoRepository.findByDni("46998877").ifPresent(t -> portfolioWorkRepository.save(PortfolioWork.builder()
                                        .tecnico(t)
                                        .title("Fabricación y soldadura MIG de portón metálico")
                                        .description("Refuerzo estructural, bisagras de alto tránsito y acabado anticorrosivo en esmalte negro mate.")
                                        .imageUrl("/assets/images/work_plumbing_repair_1794952089375.jpg")
                                        .completedDate("2026-11-08")
                                        .distrito(distSurco)
                                        .build()));
                }
        }
}
