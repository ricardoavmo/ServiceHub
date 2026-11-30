package com.servicehub.repository;

import com.servicehub.model.CanalNotificacion;
import com.servicehub.model.PreferenciaNotificacion;
import com.servicehub.model.TipoEventoNotificacion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PreferenciaNotificacionRepository extends JpaRepository<PreferenciaNotificacion, Long> {

    List<PreferenciaNotificacion> findByUsuarioId(Long usuarioId);

    Optional<PreferenciaNotificacion> findByUsuarioIdAndCanalAndTipoEvento(
            Long usuarioId, CanalNotificacion canal, TipoEventoNotificacion tipoEvento);
}
