package com.servicehub.repository;

import com.servicehub.model.Cliente;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

/** Repositorio JPA para la entidad Cliente. */
public interface ClienteRepository extends JpaRepository<Cliente, Long> {
    Optional<Cliente> findByDni(String dni);

    boolean existsByDni(String dni);

    boolean existsByEmail(String email);
}
