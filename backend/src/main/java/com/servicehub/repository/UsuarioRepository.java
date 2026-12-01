package com.servicehub.repository;

import com.servicehub.model.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

/* Repositorio JPA para la entidad Usuario.*/
public interface UsuarioRepository extends JpaRepository<Usuario, Long> {
    Optional<Usuario> findByUsername(String username);
    boolean existsByUsername(String username);
    boolean existsByRol(com.servicehub.model.Rol rol);
    Optional<Usuario> findByClienteId(Long clienteId);
    Optional<Usuario> findByTecnicoId(Long tecnicoId);
}
