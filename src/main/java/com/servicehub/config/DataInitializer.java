package com.servicehub.config;

import com.servicehub.model.Especialidad;
import com.servicehub.model.Rol;
import com.servicehub.model.Usuario;
import com.servicehub.repository.EspecialidadRepository;
import com.servicehub.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Inicializador de datos de demostración para especialidades y usuarios base.
 */
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

        private final EspecialidadRepository especialidadRepository;
        private final UsuarioRepository usuarioRepository;
        private final PasswordEncoder passwordEncoder;

        @Override
        public void run(String... args) {
                // Carga inicial de especialidades
                if (especialidadRepository.count() == 0) {
                        especialidadRepository.save(Especialidad.builder().nombre("INFORMATICA")
                                        .descripcion("Soporte, reparación de PCs, laptops, redes informáticas")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("REDES")
                                        .descripcion("Instalación y mantenimiento de redes, cableado, wifi").build());
                        especialidadRepository.save(Especialidad.builder().nombre("SOPORTE_SOFTWARE")
                                        .descripcion("Instalación de software, sistemas operativos, antivirus")
                                        .build());
                        especialidadRepository.save(Especialidad.builder().nombre("HARDWARE")
                                        .descripcion("Reparación de hardware, cambio de piezas, diagnósticos").build());
                        System.out.println(">> Especialidades iniciales cargadas (INFORMATICA, etc.)");
                }

                // Carga inicial idempotente de usuario administrador
                if (!usuarioRepository.existsByUsername("admin")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("admin")
                                        .password(passwordEncoder.encode("admin123"))
                                        .rol(Rol.ADMIN)
                                        .activo(true)
                                        .build());
                        System.out.println(">> Usuario ADMIN precargado (admin / admin123)");
                }

                // Carga inicial idempotente de usuario técnico para pruebas de rol TECNICO
                if (!usuarioRepository.existsByUsername("tecnico")) {
                        usuarioRepository.save(Usuario.builder()
                                        .username("tecnico")
                                        .password(passwordEncoder.encode("tecnico123"))
                                        .rol(Rol.TECNICO)
                                        .activo(true)
                                        .build());
                        System.out.println(">> Usuario TECNICO precargado (tecnico / tecnico123)");
                }
        }
}
