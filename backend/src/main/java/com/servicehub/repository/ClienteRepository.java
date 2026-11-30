package com.servicehub.repository;

import com.servicehub.model.Cliente;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/** Repositorio JPA para la entidad Cliente. */
public interface ClienteRepository extends JpaRepository<Cliente, Long> {

    Optional<Cliente> findByDni(String dni);

    boolean existsByDni(String dni);

    boolean existsByEmail(String email);

    Optional<Cliente> findByEmailIgnoreCase(String email);

    /** Consulta filtrando solo clientes con estado activo. */
    List<Cliente> findByActivoTrue();

    /** Busca un cliente activo por su ID. */
    Optional<Cliente> findByIdAndActivoTrue(Long id);
}
