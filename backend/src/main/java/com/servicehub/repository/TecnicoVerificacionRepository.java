package com.servicehub.repository;

import com.servicehub.model.TecnicoVerificacion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/** Repositorio JPA para consultar documentos privados de verificación de técnicos. */
public interface TecnicoVerificacionRepository extends JpaRepository<TecnicoVerificacion, Long> {

    @Query("""
            SELECT tv FROM TecnicoVerificacion tv
            WHERE tv.dniUrl = :key
               OR tv.dniBackUrl = :key
               OR tv.policeRecordUrl = :key
               OR tv.specialtyCertUrl = :key
               OR tv.selfieUrl = :key
            """)
    List<TecnicoVerificacion> findByAnyDocumentKey(@Param("key") String key);
}
