package com.servicehub.config;

import com.servicehub.model.Cliente;
import com.servicehub.model.Especialidad;
import com.servicehub.model.EstadoTecnico;
import com.servicehub.model.Rol;
import com.servicehub.model.Tecnico;
import com.servicehub.model.Usuario;
import com.servicehub.repository.ClienteRepository;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.TecnicoRepository;
import com.servicehub.repository.UsuarioRepository;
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
                        System.out.println(">> Especialidades cargadas con éxito en el catálogo");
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

                if (!usuarioRepository.existsByUsername("carlos.soto")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("carlos.soto")
                                        .password(passwordEncoder.encode("tecnico123"))
                                        .rol(Rol.TECNICO)
                                        .tecnico(tecnicoSemilla)
                                        .activo(true)
                                        .build());
                        System.out.println(
                                        ">> Usuario TECNICO precargado (carlos.soto / tecnico123) - Carlos Soto (DNI: 10203040)");
                }
                // Alias 'tecnico' para compatibilidad con suites de pruebas existentes
                if (!usuarioRepository.existsByUsername("tecnico")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("tecnico")
                                        .password(passwordEncoder.encode("tecnico123"))
                                        .rol(Rol.TECNICO)
                                        .tecnico(tecnicoSemilla)
                                        .activo(true)
                                        .build());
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

                if (!usuarioRepository.existsByUsername("roberto.gomez")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("roberto.gomez")
                                        .password(passwordEncoder.encode("cliente123"))
                                        .rol(Rol.CLIENTE)
                                        .cliente(clienteSemilla)
                                        .activo(true)
                                        .build());
                        System.out.println(
                                        ">> Usuario CLIENTE precargado (roberto.gomez / cliente123) - Roberto Gómez (DNI: 88776655)");
                }
                // Alias 'cliente' para pruebas directas
                if (!usuarioRepository.existsByUsername("cliente")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("cliente")
                                        .password(passwordEncoder.encode("cliente123"))
                                        .rol(Rol.CLIENTE)
                                        .cliente(clienteSemilla)
                                        .activo(true)
                                        .build());
                }
        }
}
