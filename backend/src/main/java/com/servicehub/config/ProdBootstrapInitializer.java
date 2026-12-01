package com.servicehub.config;

import com.servicehub.model.ConfiguracionPlataforma;
import com.servicehub.model.Distrito;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.PortfolioWork;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.TecnicoVerificacion;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ConfiguracionPlataformaRepository;
import com.servicehub.repository.DistritoRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.PortfolioWorkRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
import com.servicehub.service.PrivacyComplianceService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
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
 * Bootstrap idempotente para producción:
 * - Garantiza catálogos base (distritos, especialidades y configuración de plataforma).
 * - Crea la cuenta ADMIN inicial si se configuran ADMIN_BOOTSTRAP_USERNAME y ADMIN_BOOTSTRAP_PASSWORD.
 * - Opcionalmente precarga técnicos de escaparate (sin credenciales hardcodeadas) cuando APP_SEED_DEMO_CATALOG=true.
 */
@Slf4j
@Component
@Profile("prod")
@RequiredArgsConstructor
public class ProdBootstrapInitializer implements CommandLineRunner {

    private final DistritoRepository distritoRepository;
    private final EspecialidadRepository especialidadRepository;
    private final ConfiguracionPlataformaRepository configuracionRepository;
    private final UsuarioRepository usuarioRepository;
    private final TecnicoRepository tecnicoRepository;
    private final PortfolioWorkRepository portfolioWorkRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap.admin.username:}")
    private String adminUsername;

    @Value("${app.bootstrap.admin.password:}")
    private String adminPassword;

    @Value("${app.bootstrap.seed-demo-catalog:false}")
    private boolean seedDemoCatalog;

    @Override
    @Transactional
    public void run(String... args) {
        seedDistritos();
        seedEspecialidades();
        seedConfiguracion();
        bootstrapAdminUser();
        if (seedDemoCatalog) {
            seedShowcaseCatalog();
        }
    }

    private void seedDistritos() {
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
    }

    private void seedEspecialidades() {
        if (especialidadRepository.count() > 0) {
            return;
        }
        especialidadRepository.save(Especialidad.builder().nombre("INFORMATICA")
                .descripcion("Diagnóstico integral, mantenimiento preventivo/correctivo de computadoras y servidores")
                .build());
        especialidadRepository.save(Especialidad.builder().nombre("REDES")
                .descripcion("Cableado estructurado, configuración de switches, routers y enlaces de fibra óptica")
                .build());
        especialidadRepository.save(Especialidad.builder().nombre("SOPORTE DE SOFTWARE")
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
        log.info("[BOOTSTRAP] Catálogo base de especialidades inicializado.");
    }

    private void seedConfiguracion() {
        if (configuracionRepository.count() > 0) {
            return;
        }
        configuracionRepository.save(ConfiguracionPlataforma.builder()
                .id(1L)
                .commissionPercent(12.0)
                .privacyPolicyVersion(PrivacyComplianceService.DEFAULT_POLICY_VERSION)
                .cancellationPolicy("Cancelación gratuita hasta 2 horas antes de la cita programada.")
                .dataProtectionText(PrivacyComplianceService.DEFAULT_DATA_PROTECTION_TEXT)
                .build());
        log.info("[BOOTSTRAP] Configuración inicial de plataforma creada.");
    }

    private void bootstrapAdminUser() {
        boolean hasCreds = adminUsername != null && !adminUsername.isBlank()
                && adminPassword != null && !adminPassword.isBlank();
        if (hasCreds) {
            String username = adminUsername.trim();
            String pwd = adminPassword.trim();
            if (pwd.length() < 8) {
                throw new IllegalStateException("ADMIN_BOOTSTRAP_PASSWORD debe tener al menos 8 caracteres en producción.");
            }
            if (!usuarioRepository.existsByUsername(username)) {
                usuarioRepository.save(Usuario.builder()
                        .username(username)
                        .password(passwordEncoder.encode(pwd))
                        .rol(Rol.ADMIN)
                        .activo(true)
                        .build());
                log.info("[BOOTSTRAP] Usuario ADMIN inicial '{}' creado exitosamente.", username);
            }
        } else if (!usuarioRepository.existsByRol(Rol.ADMIN)) {
            log.warn("[BOOTSTRAP] No existe ningún usuario ADMIN en la base de datos. Configura ADMIN_BOOTSTRAP_USERNAME y ADMIN_BOOTSTRAP_PASSWORD para crear la cuenta inicial.");
        }
    }

    private void seedShowcaseCatalog() {
        Distrito distLima = distritoRepository.findByNombreIgnoreCase("Lima").orElse(null);
        Distrito distMiraflores = distritoRepository.findByNombreIgnoreCase("Miraflores").orElse(distLima);
        Distrito distSanIsidro = distritoRepository.findByNombreIgnoreCase("San Isidro").orElse(distLima);
        Distrito distSurco = distritoRepository.findByNombreIgnoreCase("Santiago de Surco").orElse(distLima);
        Distrito distBarranco = distritoRepository.findByNombreIgnoreCase("Barranco").orElse(distLima);

        Especialidad espFallback = especialidadRepository.findAll().stream().findFirst().orElse(null);
        Especialidad espGasfiteria = especialidadRepository.findByNombre("GASFITERIA").orElse(espFallback);
        Especialidad espElectricidad = especialidadRepository.findByNombre("ELECTRICIDAD").orElse(espFallback);
        Especialidad espSoldadura = especialidadRepository.findByNombre("SOLDADURA").orElse(espFallback);

        if (tecnicoRepository.findByDni("44821903").isEmpty() && espGasfiteria != null && distMiraflores != null) {
            Tecnico t = Tecnico.builder()
                    .nombre("Carlos").apellido("Quispe Huamán").dni("44821903")
                    .email("carlos.quispe@servicehub.pe").telefono("+51 987 451 220")
                    .especialidad(espGasfiteria).distrito(distMiraflores)
                    .distritosCobertura(Set.of(distMiraflores, distSanIsidro, distBarranco, distSurco))
                    .tarifaBase(85.0).aniosExperiencia(11).calificacion(4.9)
                    .serviciosCompletados(142)
                    .verificadoPorHub(true).availableNow(true)
                    .emailVerified(true).phoneVerified(true)
                    .avatarUrl("/assets/images/pro_gasfitero_1794952087926.jpg")
                    .bio("Maestro gasfitero certificado por SENCICO. Detección electrónica de fugas y mantenimiento de termas.")
                    .latitud(-12.1181).longitud(-77.0334).estado(EstadoTecnico.DISPONIBLE)
                    .build();
            t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                    .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true).build());
            Tecnico saved = tecnicoRepository.save(t);
            portfolioWorkRepository.save(PortfolioWork.builder()
                    .tecnico(saved)
                    .title("Detección y sellado de fuga en cocina")
                    .description("Reemplazo de válvula de paso, sifón cromado y prueba hidrostática sin rotura de mayólica.")
                    .imageUrl("/assets/images/work_plumbing_repair_1794952089375.jpg")
                    .completedDate("2026-11-14")
                    .distrito(distMiraflores)
                    .build());
        }

        if (tecnicoRepository.findByDni("45112233").isEmpty() && espElectricidad != null && distSanIsidro != null) {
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
                    .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true).build());
            Tecnico saved = tecnicoRepository.save(t);
            portfolioWorkRepository.save(PortfolioWork.builder()
                    .tecnico(saved)
                    .title("Renovación de tablero eléctrico y llaves diferenciales")
                    .description("Balanceo de cargas, instalación de llaves termomagnéticas y certificación de pozo a tierra.")
                    .imageUrl("/assets/images/hero_home_service_1794952087666.jpg")
                    .completedDate("2026-11-10")
                    .distrito(distSanIsidro)
                    .build());
        }

        if (tecnicoRepository.findByDni("46998877").isEmpty() && espSoldadura != null && distSurco != null) {
            Tecnico t = Tecnico.builder()
                    .nombre("Miguel").apellido("Rojas Castillo").dni("46998877")
                    .email("miguel.rojas@servicehub.pe").telefono("+51 984 330 891")
                    .especialidad(espSoldadura).distrito(distSurco)
                    .distritosCobertura(Set.of(distSurco, distBarranco))
                    .tarifaBase(110.0).aniosExperiencia(9).calificacion(4.7).serviciosCompletados(74)
                    .verificadoPorHub(true).availableNow(true)
                    .emailVerified(true).phoneVerified(true)
                    .avatarUrl("/assets/images/pro_soldador_1794952089058.jpg")
                    .bio("Soldadura estructural MIG/TIG, reparación de portones metálicos y barandas de acero.")
                    .latitud(-12.1307).longitud(-77.0152).estado(EstadoTecnico.DISPONIBLE)
                    .build();
            t.setVerificacion(TecnicoVerificacion.builder().tecnico(t).approvalStatus("aprobado")
                    .dniVerified(true).policeRecordVerified(true).specialtyCertVerified(true).build());
            Tecnico saved = tecnicoRepository.save(t);
            portfolioWorkRepository.save(PortfolioWork.builder()
                    .tecnico(saved)
                    .title("Fabricación y soldadura MIG de portón metálico")
                    .description("Refuerzo estructural, bisagras de alto tránsito y acabado anticorrosivo en esmalte negro mate.")
                    .imageUrl("/assets/images/work_plumbing_repair_1794952089375.jpg")
                    .completedDate("2026-11-08")
                    .distrito(distSurco)
                    .build());
        }

        log.info("[BOOTSTRAP] Catálogo demostrativo precargado (APP_SEED_DEMO_CATALOG=true).");
    }
}
