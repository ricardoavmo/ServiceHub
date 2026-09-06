package com.servicehub.config;

import com.servicehub.model.Especialidad;
import com.servicehub.repository.EspecialidadRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

//Inicializador de datos de demostración carga especialidades base si la tabla está vacía al arrancar la aplicación.
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final EspecialidadRepository especialidadRepository;

    @Override
    public void run(String... args) {
        if (especialidadRepository.count() == 0) {
            especialidadRepository.save(Especialidad.builder().nombre("INFORMATICA")
                    .descripcion("Soporte, reparación de PCs, laptops, redes informáticas").build());
            especialidadRepository.save(Especialidad.builder().nombre("REDES")
                    .descripcion("Instalación y mantenimiento de redes, cableado, wifi").build());
            especialidadRepository.save(Especialidad.builder().nombre("SOPORTE_SOFTWARE")
                    .descripcion("Instalación de software, sistemas operativos, antivirus").build());
            especialidadRepository.save(Especialidad.builder().nombre("HARDWARE")
                    .descripcion("Reparación de hardware, cambio de piezas, diagnósticos").build());
            System.out.println(">> Especialidades iniciales cargadas (INFORMATICA, etc.)");
        }
    }
}
