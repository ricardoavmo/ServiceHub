package com.servicehub.config;

import com.servicehub.model.*;
import com.servicehub.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Inicializador de datos de demostración con nombres y datos humanizados y
 * realistas.
 */
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

        private final EspecialidadRepository especialidadRepository;
        private final UsuarioRepository usuarioRepository;
        private final ClienteRepository clienteRepository;
        private final TecnicoRepository tecnicoRepository;
        private final SolicitudRepository solicitudRepository;
        private final ConfiguracionPlataformaRepository configuracionRepository;
        private final PasswordEncoder passwordEncoder;

        @Override
        public void run(String... args) {
                // Carga inicial de especialidades del catálogo técnico
                if (especialidadRepository.count() == 0) {
                        especialidadRepository.save(Especialidad.builder().nombre("INFORMATICA")
                                        .descripcion("Diagnóstico integral, mantenimiento preventivo/correctivo de computadoras y servidores")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("REDES")
                                        .descripcion("Cableado estructurado, configuración de switches, routers y enlaces de fibra óptica")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("SOPORTE_SOFTWARE")
                                        .descripcion("Instalación de licencias, migración de bases de datos y soporte a sistemas operativos")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("HARDWARE")
                                        .descripcion("Reparación a nivel de componentes electrónicos, fuentes de poder y tarjetas de video")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("Gasfitería")
                                        .descripcion("Detección de fugas, grifería, tuberías y mantenimiento de termas")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("Electricidad")
                                        .descripcion("Tableros eléctricos, pozo a tierra, luminarias e instalaciones residenciales")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("Soldadura")
                                        .descripcion("Estructuras metálicas, rejas, portones y soldadura TIG/MIG")
                                        .build());
                        System.out.println(">> Especialidades cargadas con éxito en el catálogo");
                }

                if (configuracionRepository.count() == 0) {
                        configuracionRepository.save(ConfiguracionPlataforma.builder()
                                        .id(1L)
                                        .commissionPercent(12.0)
                                        .categories("Gasfitería,Electricidad,Soldadura,Redes y Wi-Fi,Carpintería,Pintura,Cerrajería,Aire Acondicionado")
                                        .coverageZones("Miraflores,San Isidro,Santiago de Surco,Barranco,San Borja,Lince,Magdalena,Jesús María")
                                        .cancellationPolicy("Cancelación gratuita hasta 2 horas antes de la cita programada.")
                                        .dataProtectionText("Conforme a la Ley N° 29733 de Protección de Datos Personales, ServiceHub resguarda los datos únicamente para validación y seguridad del servicio.")
                                        .build());
                }

                // Carga de Especialidad base para técnicos
                Especialidad espInformatica = especialidadRepository.findByNombre("INFORMATICA").orElse(null);

                // 1. Usuario y Perfil ADMIN (Administrador de Operaciones)
                if (!usuarioRepository.existsByUsername("admin")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("admin")
                                        .password(passwordEncoder.encode("admin123"))
                                        .rol(Rol.ADMIN)
                                        .activo(true)
                                        .build());
                        System.out.println(">> Usuario ADMIN precargado (admin / admin123) - Gestión General");
                }

                // 2. Perfil y Credenciales de TÉCNICO SEMILLA (Carlos Soto - Ingeniero de Soporte)
                Tecnico tecnicoSemilla = tecnicoRepository.findByDni("10203040").orElseGet(() -> {
                        if (espInformatica == null) return null;
                        return tecnicoRepository.save(Tecnico.builder()
                                        .nombre("Carlos")
                                        .apellido("Soto")
                                        .dni("10203040")
                                        .email("carlos.soto@servicehub.com")
                                        .telefono("987111222")
                                        .especialidad(espInformatica)
                                        .distrito("Lima")
                                        .calificacion(4.9)
                                        .serviciosCompletados(18)
                                        .estado(EstadoTecnico.DISPONIBLE)
                                        .build());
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

                // 3. Perfil y Credenciales de CLIENTE SEMILLA (Roberto Gómez - Cliente Residencial/Corporativo)
                Cliente clienteSemilla = clienteRepository.findByDni("88776655")
                                .orElseGet(() -> clienteRepository.save(Cliente.builder()
                                                .nombre("Roberto")
                                                .apellido("Gómez")
                                                .dni("88776655")
                                                .email("roberto.gomez@gmail.com")
                                                .telefono("987654321")
                                                .direccion("Av. Las Camelias 450, Urb. Jardines")
                                                .distrito("Lima")
                                                .activo(true)
                                                .build()));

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

                // 4. Técnicos adicionales para catálogo realista
                Especialidad espGasfiteria = especialidadRepository.findByNombre("Gasfitería").orElse(espInformatica);
                Especialidad espElectricidad = especialidadRepository.findByNombre("Electricidad").orElse(espInformatica);
                Especialidad espSoldadura = especialidadRepository.findByNombre("Soldadura").orElse(espInformatica);

                if (tecnicoRepository.findByDni("44821903").isEmpty() && espGasfiteria != null) {
                        tecnicoRepository.save(Tecnico.builder()
                                        .nombre("Carlos").apellido("Quispe Huamán").dni("44821903")
                                        .email("carlos.quispe@servicehub.pe").telefono("+51 987 451 220")
                                        .especialidad(espGasfiteria).distrito("Miraflores")
                                        .coverageDistricts("Miraflores,San Isidro,Barranco,Santiago de Surco")
                                        .tarifaBase(85.0).aniosExperiencia(11).calificacion(4.9).serviciosCompletados(142)
                                        .verificadoPorHub(true).approvalStatus("aprobado").availableNow(true)
                                        .avatarUrl("/assets/images/pro_gasfitero_1794952087926.jpg")
                                        .bio("Maestro gasfitero certificado por SENCICO. Detección electrónica de fugas y mantenimiento de termas.")
                                        .coordX(42.0).coordY(58.0).estado(EstadoTecnico.DISPONIBLE)
                                        .build());
                }

                if (tecnicoRepository.findByDni("45112233").isEmpty() && espElectricidad != null) {
                        tecnicoRepository.save(Tecnico.builder()
                                        .nombre("Lucía").apellido("Vargas Paredes").dni("45112233")
                                        .email("lucia.vargas@servicehub.pe").telefono("+51 986 221 104")
                                        .especialidad(espElectricidad).distrito("San Isidro")
                                        .coverageDistricts("San Isidro,Miraflores,San Borja,Lince")
                                        .tarifaBase(95.0).aniosExperiencia(8).calificacion(4.8).serviciosCompletados(96)
                                        .verificadoPorHub(true).approvalStatus("aprobado").availableNow(true)
                                        .avatarUrl("/assets/images/pro_electricista_1794952088277.jpg")
                                        .bio("Especialista en tableros eléctricos, llaves diferenciales, pozo a tierra y luminarias LED.")
                                        .coordX(48.0).coordY(49.0).estado(EstadoTecnico.DISPONIBLE)
                                        .build());
                }

                if (tecnicoRepository.findByDni("46998877").isEmpty() && espSoldadura != null) {
                        tecnicoRepository.save(Tecnico.builder()
                                        .nombre("Miguel").apellido("Rojas Castillo").dni("46998877")
                                        .email("miguel.rojas@servicehub.pe").telefono("+51 984 330 891")
                                        .especialidad(espSoldadura).distrito("Santiago de Surco")
                                        .coverageDistricts("Santiago de Surco,San Borja,Barranco")
                                        .tarifaBase(110.0).aniosExperiencia(9).calificacion(4.7).serviciosCompletados(74)
                                        .verificadoPorHub(true).approvalStatus("aprobado").availableNow(true)
                                        .avatarUrl("/assets/images/pro_soldador_1794952089058.jpg")
                                        .bio("Soldadura estructural MIG/TIG, reparación de portones metálicos y barandas de acero.")
                                        .coordX(56.0).coordY(68.0).estado(EstadoTecnico.DISPONIBLE)
                                        .build());
                }

                // 5. Solicitud de ejemplo si la tabla está vacía
                if (solicitudRepository.count() == 0 && clienteSemilla != null && tecnicoSemilla != null && espInformatica != null) {
                        solicitudRepository.save(SolicitudServicio.builder()
                                        .codigo("SH-2026-001")
                                        .titulo("Mantenimiento preventivo de estación de trabajo")
                                        .descripcion("Limpieza interna, cambio de pasta térmica y diagnóstico de fuente de poder.")
                                        .direccionServicio("Av. Las Camelias 450, Urb. Jardines")
                                        .distrito("Lima")
                                        .prioridad(Prioridad.MEDIA)
                                        .estado(EstadoSolicitud.SOLICITADA)
                                        .cliente(clienteSemilla)
                                        .especialidadRequerida(espInformatica)
                                        .tecnicoAsignado(tecnicoSemilla)
                                        .presupuestoPropuesto(85.0)
                                        .montoAcordado(85.0)
                                        .fechaProgramada("2026-11-18")
                                        .horaProgramada("10:00")
                                        .build());
                }
        }
}
