package com.servicehub.service;

import com.servicehub.model.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.WeekFields;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Consultas JPQL/SQL optimizadas de agregación (sin hidratar entidades completas para sumar o contar)
 * y consultas paginadas con filtros para el panel de administración (Tarea 4).
 */
@Service
@RequiredArgsConstructor
public class AdminAnalyticsService {

    @PersistenceContext
    private EntityManager em;

    @Transactional(readOnly = true)
    public Map<String, Object> obtenerMetricasDashboard(LocalDate desde, LocalDate hasta, String agrupacion) {
        LocalDate effHasta = hasta != null ? hasta : LocalDate.now();
        LocalDate effDesde = desde != null ? desde : effHasta.minusDays(90);
        if (effDesde.isAfter(effHasta)) {
            LocalDate tmp = effDesde;
            effDesde = effHasta;
            effHasta = tmp;
        }
        LocalDateTime start = effDesde.atStartOfDay();
        LocalDateTime endExclusive = effHasta.plusDays(1).atStartOfDay();
        String cleanAgrupacion = agrupacion != null ? agrupacion.trim().toUpperCase(Locale.ROOT) : "MES";

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("desde", effDesde.toString());
        res.put("hasta", effHasta.toString());
        res.put("agrupacion", cleanAgrupacion);

        // 1. Ingresos y comisiones por periodo (proyección escalar sobre pagos confirmados)
        List<Map<String, Object>> serieIngresos = consultarIngresosPorPeriodo(start, endExclusive, cleanAgrupacion);
        double totalIngresosBrutos = round2(serieIngresos.stream()
                .mapToDouble(m -> ((Number) m.get("ingresosBrutos")).doubleValue()).sum());
        double totalComisiones = round2(serieIngresos.stream()
                .mapToDouble(m -> ((Number) m.get("comisiones")).doubleValue()).sum());
        res.put("ingresosPorPeriodo", serieIngresos);
        res.put("totalIngresosBrutos", totalIngresosBrutos);
        res.put("totalComisiones", totalComisiones);

        // 2. Contratos por estado (GROUP BY en BD)
        List<Object[]> estadosRows = em.createQuery(
                        "SELECT s.estado, COUNT(s.id) FROM SolicitudServicio s " +
                                "WHERE s.fechaSolicitud >= :start AND s.fechaSolicitud < :end " +
                                "GROUP BY s.estado ORDER BY COUNT(s.id) DESC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList();
        long totalContratos = 0L;
        long totalCancelados = 0L;
        List<Map<String, Object>> contratosPorEstado = new ArrayList<>();
        for (Object[] row : estadosRows) {
            EstadoSolicitud est = (EstadoSolicitud) row[0];
            long cnt = ((Number) row[1]).longValue();
            totalContratos += cnt;
            if (est == EstadoSolicitud.CANCELADA) {
                totalCancelados += cnt;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("estado", est.name());
            item.put("cantidad", cnt);
            contratosPorEstado.add(item);
        }
        res.put("contratosPorEstado", contratosPorEstado);
        res.put("totalContratosPeriodo", totalContratos);

        // 3. Demanda por distrito y por especialidad (GROUP BY en BD)
        List<Map<String, Object>> demandaPorDistrito = em.createQuery(
                        "SELECT COALESCE(d.nombre, 'Sin distrito'), COUNT(s.id) " +
                                "FROM SolicitudServicio s LEFT JOIN s.distrito d " +
                                "WHERE s.fechaSolicitud >= :start AND s.fechaSolicitud < :end " +
                                "GROUP BY d.nombre ORDER BY COUNT(s.id) DESC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList()
                .stream()
                .map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("distrito", String.valueOf(r[0]));
                    m.put("cantidad", ((Number) r[1]).longValue());
                    return m;
                })
                .toList();
        res.put("demandaPorDistrito", demandaPorDistrito);

        List<Map<String, Object>> demandaPorEspecialidad = em.createQuery(
                        "SELECT e.nombre, COUNT(s.id) " +
                                "FROM SolicitudServicio s JOIN s.especialidadRequerida e " +
                                "WHERE s.fechaSolicitud >= :start AND s.fechaSolicitud < :end " +
                                "GROUP BY e.nombre ORDER BY COUNT(s.id) DESC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList()
                .stream()
                .map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("especialidad", String.valueOf(r[0]));
                    m.put("cantidad", ((Number) r[1]).longValue());
                    return m;
                })
                .toList();
        res.put("demandaPorEspecialidad", demandaPorEspecialidad);

        // 4. Tiempo medio de aceptación y tiempo medio de llegada (proyección de pares LocalDateTime, sin entidades)
        double tiempoMedioAceptacionMin = calcularTiempoMedioAceptacionMin(start, endExclusive);
        double tiempoMedioLlegadaMin = calcularTiempoMedioLlegadaMin(start, endExclusive);
        res.put("tiempoMedioAceptacionMinutos", tiempoMedioAceptacionMin);
        res.put("tiempoMedioLlegadaMinutos", tiempoMedioLlegadaMin);

        // 5. Tasa de cancelación y tasa de disputa
        long totalDisputas = em.createQuery(
                        "SELECT COUNT(d.id) FROM Disputa d WHERE d.createdAt >= :start AND d.createdAt < :end",
                        Long.class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getSingleResult();
        double tasaCancelacionPct = totalContratos > 0 ? round2((totalCancelados * 100.0) / totalContratos) : 0.0;
        double tasaDisputaPct = totalContratos > 0 ? round2((totalDisputas * 100.0) / totalContratos) : 0.0;
        res.put("tasaCancelacionPct", tasaCancelacionPct);
        res.put("tasaDisputaPct", tasaDisputaPct);
        res.put("totalCancelados", totalCancelados);
        res.put("totalDisputas", totalDisputas);

        // 6. Ranking de técnicos (GROUP BY en BD)
        List<Map<String, Object>> rankingTecnicos = consultarRankingTecnicos(start, endExclusive);
        res.put("rankingTecnicos", rankingTecnicos);

        // 7. Métricas de negociación: promedio de rondas hasta cerrar precio y tasa de negociaciones rechazadas o vencidas
        res.put("negociacion", consultarMetricasNegociacion(start, endExclusive));

        // 8. Puntos agregados para mapa de calor Leaflet
        res.put("heatmapZonas", consultarHeatmapDemanda(start, endExclusive));

        return res;
    }

    private List<Map<String, Object>> consultarIngresosPorPeriodo(
            LocalDateTime start,
            LocalDateTime endExclusive,
            String agrupacion) {
        List<Object[]> rows = em.createQuery(
                        "SELECT p.fechaPago, COALESCE(s.montoAcordado, 0.0), " +
                                "COALESCE(p.ajusteExtraMonto, 0.0), p.ajusteExtraAprobado, " +
                                "COALESCE(p.montoReembolsado, 0.0), COALESCE(p.tasaComision, 12.0) " +
                                "FROM PagoServicio p JOIN p.solicitud s " +
                                "WHERE p.fechaPago IS NOT NULL " +
                                "AND p.fechaPago >= :start AND p.fechaPago < :end " +
                                "AND p.estadoPago IN (" +
                                "com.servicehub.model.EstadoPago.AUTORIZADO, " +
                                "com.servicehub.model.EstadoPago.LIBERADO, " +
                                "com.servicehub.model.EstadoPago.REEMBOLSO_PARCIAL) " +
                                "ORDER BY p.fechaPago ASC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList();

        Map<String, double[]> buckets = new LinkedHashMap<>();
        WeekFields wf = WeekFields.ISO;

        for (Object[] r : rows) {
            LocalDateTime fechaPago = (LocalDateTime) r[0];
            double montoAcordado = ((Number) r[1]).doubleValue();
            double ajusteExtra = ((Number) r[2]).doubleValue();
            boolean extraAprobado = Boolean.TRUE.equals(r[3]);
            double reembolsado = ((Number) r[4]).doubleValue();
            double tasaRaw = ((Number) r[5]).doubleValue();

            double brutoEfectivo = Math.max(0.0, montoAcordado + (extraAprobado ? ajusteExtra : 0.0) - reembolsado);
            double factorComision = tasaRaw > 1.0 ? (tasaRaw / 100.0) : tasaRaw;
            double comision = brutoEfectivo * factorComision;

            LocalDate date = fechaPago.toLocalDate();
            String key = switch (agrupacion) {
                case "DIA" -> date.toString();
                case "SEMANA" -> String.format(Locale.ROOT, "%d-S%02d",
                        date.get(wf.weekBasedYear()), date.get(wf.weekOfWeekBasedYear()));
                default -> YearMonth.from(date).toString();
            };

            double[] acc = buckets.computeIfAbsent(key, k -> new double[]{0.0, 0.0, 0.0});
            acc[0] += brutoEfectivo;
            acc[1] += comision;
            acc[2] += 1.0;
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, double[]> entry : buckets.entrySet()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("periodo", entry.getKey());
            m.put("ingresosBrutos", round2(entry.getValue()[0]));
            m.put("comisiones", round2(entry.getValue()[1]));
            m.put("pagosConfirmados", (long) entry.getValue()[2]);
            result.add(m);
        }
        return result;
    }

    private double calcularTiempoMedioAceptacionMin(LocalDateTime start, LocalDateTime endExclusive) {
        List<Object[]> pares = em.createQuery(
                        "SELECT s.fechaSolicitud, s.fechaAsignacion FROM SolicitudServicio s " +
                                "WHERE s.fechaAsignacion IS NOT NULL " +
                                "AND s.fechaSolicitud >= :start AND s.fechaSolicitud < :end",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList();
        if (pares.isEmpty()) {
            return 0.0;
        }
        double avg = pares.stream()
                .mapToDouble(p -> Math.max(0.0, Duration.between((LocalDateTime) p[0], (LocalDateTime) p[1]).toSeconds() / 60.0))
                .average()
                .orElse(0.0);
        return round2(avg);
    }

    private double calcularTiempoMedioLlegadaMin(LocalDateTime start, LocalDateTime endExclusive) {
        List<Object[]> pares = em.createQuery(
                        "SELECT e1.solicitud.id, MIN(e1.timestamp), MIN(e2.timestamp) " +
                                "FROM EventoTimeline e1, EventoTimeline e2 " +
                                "WHERE e1.solicitud.id = e2.solicitud.id " +
                                "AND e1.status = 'EN_CAMINO' AND e2.status = 'EN_PROCESO' " +
                                "AND e1.solicitud.fechaSolicitud >= :start AND e1.solicitud.fechaSolicitud < :end " +
                                "GROUP BY e1.solicitud.id",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList();
        if (pares.isEmpty()) {
            return 0.0;
        }
        double avg = pares.stream()
                .mapToDouble(p -> Math.max(0.0, Duration.between((LocalDateTime) p[1], (LocalDateTime) p[2]).toSeconds() / 60.0))
                .average()
                .orElse(0.0);
        return round2(avg);
    }

    private List<Map<String, Object>> consultarRankingTecnicos(LocalDateTime start, LocalDateTime endExclusive) {
        List<Object[]> rows = em.createQuery(
                        "SELECT t.id, t.nombre, t.apellido, e.nombre, COALESCE(d.nombre, 'Lima'), " +
                                "COALESCE(t.calificacion, 5.0), COUNT(s.id), " +
                                "COALESCE(SUM(CASE WHEN s.estado = com.servicehub.model.EstadoSolicitud.COMPLETADA " +
                                "THEN COALESCE(s.montoAcordado, 0.0) ELSE 0.0 END), 0.0) " +
                                "FROM Tecnico t " +
                                "JOIN t.especialidad e " +
                                "LEFT JOIN t.distrito d " +
                                "LEFT JOIN SolicitudServicio s ON s.tecnicoAsignado.id = t.id " +
                                "AND s.fechaSolicitud >= :start AND s.fechaSolicitud < :end " +
                                "GROUP BY t.id, t.nombre, t.apellido, e.nombre, d.nombre, t.calificacion " +
                                "ORDER BY COUNT(s.id) DESC, t.calificacion DESC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .setMaxResults(15)
                .getResultList();

        List<Map<String, Object>> ranking = new ArrayList<>();
        int pos = 1;
        for (Object[] r : rows) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("posicion", pos++);
            m.put("tecnicoId", ((Number) r[0]).longValue());
            m.put("nombre", (r[1] + " " + r[2]).trim());
            m.put("especialidad", String.valueOf(r[3]));
            m.put("distrito", String.valueOf(r[4]));
            m.put("calificacion", round2(((Number) r[5]).doubleValue()));
            m.put("serviciosPeriodo", ((Number) r[6]).longValue());
            m.put("facturacionCompletada", round2(((Number) r[7]).doubleValue()));
            ranking.add(m);
        }
        return ranking;
    }

    private Map<String, Object> consultarMetricasNegociacion(LocalDateTime start, LocalDateTime endExclusive) {
        // Promedio de rondas de contraoferta hasta cerrar el precio en contratos aceptados en el rango
        List<Object[]> cerradasRows = em.createQuery(
                        "SELECT o.solicitud.id, COALESCE(MAX(allO.ronda), 0) " +
                                "FROM OfertaNegociacion o " +
                                "JOIN OfertaNegociacion allO ON allO.solicitud.id = o.solicitud.id " +
                                "WHERE o.estado = com.servicehub.model.EstadoOferta.ACEPTADA " +
                                "AND o.createdAt >= :start AND o.createdAt < :end " +
                                "GROUP BY o.solicitud.id",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getResultList();

        double promedioRondas = cerradasRows.isEmpty()
                ? 0.0
                : round2(cerradasRows.stream().mapToInt(r -> ((Number) r[1]).intValue()).average().orElse(0.0));

        long totalConNegociacion = em.createQuery(
                        "SELECT COUNT(DISTINCT o.solicitud.id) FROM OfertaNegociacion o " +
                                "WHERE o.createdAt >= :start AND o.createdAt < :end",
                        Long.class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getSingleResult();

        long rechazadas = em.createQuery(
                        "SELECT COUNT(DISTINCT o.solicitud.id) FROM OfertaNegociacion o " +
                                "WHERE o.estado = com.servicehub.model.EstadoOferta.RECHAZADA " +
                                "AND o.createdAt >= :start AND o.createdAt < :end",
                        Long.class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getSingleResult();

        long vencidasSinCierre = em.createQuery(
                        "SELECT COUNT(DISTINCT o.solicitud.id) FROM OfertaNegociacion o " +
                                "WHERE o.estado = com.servicehub.model.EstadoOferta.EXPIRADA " +
                                "AND o.createdAt >= :start AND o.createdAt < :end " +
                                "AND NOT EXISTS (SELECT 1 FROM OfertaNegociacion a " +
                                "WHERE a.solicitud.id = o.solicitud.id AND a.estado = com.servicehub.model.EstadoOferta.ACEPTADA)",
                        Long.class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .getSingleResult();

        long fallidas = rechazadas + vencidasSinCierre;
        double tasaFallidasPct = totalConNegociacion > 0
                ? round2(Math.min(100.0, (fallidas * 100.0) / totalConNegociacion))
                : 0.0;

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("promedioRondasHastaCerrar", promedioRondas);
        m.put("totalNegociacionesIniciadas", totalConNegociacion);
        m.put("negociacionesCerradasExito", (long) cerradasRows.size());
        m.put("negociacionesRechazadas", rechazadas);
        m.put("negociacionesVencidas", vencidasSinCierre);
        m.put("tasaRechazadasOVencidasPct", tasaFallidasPct);
        return m;
    }

    private List<Map<String, Object>> consultarHeatmapDemanda(LocalDateTime start, LocalDateTime endExclusive) {
        List<Object[]> coords = em.createQuery(
                        "SELECT ROUND(s.latitudServicio, 3), ROUND(s.longitudServicio, 3), " +
                                "COALESCE(d.nombre, 'Lima'), COUNT(s.id) " +
                                "FROM SolicitudServicio s LEFT JOIN s.distrito d " +
                                "WHERE s.latitudServicio IS NOT NULL AND s.longitudServicio IS NOT NULL " +
                                "AND s.fechaSolicitud >= :start AND s.fechaSolicitud < :end " +
                                "GROUP BY ROUND(s.latitudServicio, 3), ROUND(s.longitudServicio, 3), d.nombre " +
                                "ORDER BY COUNT(s.id) DESC",
                        Object[].class)
                .setParameter("start", start)
                .setParameter("end", endExclusive)
                .setMaxResults(150)
                .getResultList();

        long maxCount = coords.stream().mapToLong(r -> ((Number) r[3]).longValue()).max().orElse(1L);
        List<Map<String, Object>> points = new ArrayList<>();
        for (Object[] r : coords) {
            long cnt = ((Number) r[3]).longValue();
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("lat", ((Number) r[0]).doubleValue());
            p.put("lng", ((Number) r[1]).doubleValue());
            p.put("distrito", String.valueOf(r[2]));
            p.put("solicitudes", cnt);
            p.put("intensidad", round2(Math.max(0.2, (double) cnt / maxCount)));
            points.add(p);
        }
        return points;
    }

    // ── Listados administrativos paginados y filtrados en BD ──────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> listarUsuariosPaginados(
            int page,
            int size,
            String rolFiltro,
            String estadoFiltro,
            String q) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        String search = q != null ? q.trim().toLowerCase(Locale.ROOT) : "";
        String rolClean = rolFiltro != null ? rolFiltro.trim().toUpperCase(Locale.ROOT) : "TODOS";
        String estClean = estadoFiltro != null ? estadoFiltro.trim().toUpperCase(Locale.ROOT) : "TODOS";

        List<Map<String, Object>> unificados = new ArrayList<>();

        if ("TODOS".equals(rolClean) || "CLIENTE".equals(rolClean) || "CLIENTES".equals(rolClean)) {
            List<Object[]> cliRows = em.createQuery(
                            "SELECT c.id, c.nombre, c.apellido, c.dni, c.email, c.telefono, " +
                                    "COALESCE(d.nombre, 'Lima'), c.activo, COALESCE(c.accountStatus, 'activo') " +
                                    "FROM Cliente c LEFT JOIN c.distrito d " +
                                    "WHERE (:q = '' OR LOWER(c.nombre) LIKE :qLike OR LOWER(c.apellido) LIKE :qLike " +
                                    "OR LOWER(c.dni) LIKE :qLike OR LOWER(COALESCE(c.email, '')) LIKE :qLike " +
                                    "OR LOWER(COALESCE(d.nombre, '')) LIKE :qLike) " +
                                    "ORDER BY c.id DESC",
                            Object[].class)
                    .setParameter("q", search)
                    .setParameter("qLike", "%" + search + "%")
                    .getResultList();
            for (Object[] r : cliRows) {
                boolean active = Boolean.TRUE.equals(r[7]);
                if ("ACTIVO".equals(estClean) && !active) continue;
                if ("INACTIVO".equals(estClean) && active) continue;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", r[0]);
                m.put("role", "cliente");
                m.put("nombre", r[1]);
                m.put("apellido", r[2]);
                m.put("name", (r[1] + " " + r[2]).trim());
                m.put("dni", r[3]);
                m.put("email", r[4]);
                m.put("phone", r[5]);
                m.put("district", r[6]);
                m.put("rating", 5.0);
                m.put("active", active);
                m.put("status", active ? "activo" : "inactivo");
                m.put("extra", "Cliente registrado");
                unificados.add(m);
            }
        }

        if ("TODOS".equals(rolClean) || "TECNICO".equals(rolClean) || "PROFESIONAL".equals(rolClean)) {
            List<Object[]> tecRows = em.createQuery(
                            "SELECT t.id, t.nombre, t.apellido, t.dni, t.email, t.telefono, " +
                                    "COALESCE(d.nombre, 'Lima'), e.nombre, COALESCE(t.calificacion, 5.0), " +
                                    "t.estado, COALESCE(t.accountStatus, 'activo'), t.especialidad.id " +
                                    "FROM Tecnico t JOIN t.especialidad e LEFT JOIN t.distrito d " +
                                    "WHERE (:q = '' OR LOWER(t.nombre) LIKE :qLike OR LOWER(t.apellido) LIKE :qLike " +
                                    "OR LOWER(t.dni) LIKE :qLike OR LOWER(COALESCE(t.email, '')) LIKE :qLike " +
                                    "OR LOWER(COALESCE(d.nombre, '')) LIKE :qLike OR LOWER(e.nombre) LIKE :qLike) " +
                                    "ORDER BY t.id DESC",
                            Object[].class)
                    .setParameter("q", search)
                    .setParameter("qLike", "%" + search + "%")
                    .getResultList();
            for (Object[] r : tecRows) {
                EstadoTecnico est = (EstadoTecnico) r[9];
                String accStatus = String.valueOf(r[10]);
                boolean active = est != EstadoTecnico.INACTIVO && !"bloqueado".equalsIgnoreCase(accStatus);
                if ("ACTIVO".equals(estClean) && !active) continue;
                if ("INACTIVO".equals(estClean) && active) continue;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", r[0]);
                m.put("role", "profesional");
                m.put("nombre", r[1]);
                m.put("apellido", r[2]);
                m.put("name", (r[1] + " " + r[2]).trim());
                m.put("dni", r[3]);
                m.put("email", r[4]);
                m.put("phone", r[5]);
                m.put("district", r[6]);
                m.put("extra", r[7]);
                m.put("rating", ((Number) r[8]).doubleValue());
                m.put("active", active);
                m.put("status", active ? "activo" : "inactivo");
                m.put("especialidadId", r[11]);
                unificados.add(m);
            }
        }

        unificados.sort(Comparator.comparing((Map<String, Object> m) -> String.valueOf(m.get("name")), String.CASE_INSENSITIVE_ORDER));
        long total = unificados.size();
        int fromIdx = Math.min(unificados.size(), safePage * safeSize);
        int toIdx = Math.min(unificados.size(), fromIdx + safeSize);
        return buildPageResponse(unificados.subList(fromIdx, toIdx), safePage, safeSize, total);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listarContratosPaginados(
            int page,
            int size,
            String estadoFiltro,
            String distritoFiltro,
            Long especialidadId,
            LocalDate desde,
            LocalDate hasta,
            String q) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new LinkedHashMap<>();

        if (estadoFiltro != null && !estadoFiltro.isBlank() && !"TODOS".equalsIgnoreCase(estadoFiltro)) {
            try {
                params.put("estado", EstadoSolicitud.valueOf(estadoFiltro.trim().toUpperCase(Locale.ROOT)));
                where.append(" AND s.estado = :estado ");
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (distritoFiltro != null && !distritoFiltro.isBlank() && !"TODOS".equalsIgnoreCase(distritoFiltro)) {
            params.put("distrito", distritoFiltro.trim().toLowerCase(Locale.ROOT));
            where.append(" AND LOWER(COALESCE(d.nombre, '')) = :distrito ");
        }
        if (especialidadId != null && especialidadId > 0) {
            params.put("espId", especialidadId);
            where.append(" AND e.id = :espId ");
        }
        if (desde != null) {
            params.put("desde", desde.atStartOfDay());
            where.append(" AND s.fechaSolicitud >= :desde ");
        }
        if (hasta != null) {
            params.put("hasta", hasta.plusDays(1).atStartOfDay());
            where.append(" AND s.fechaSolicitud < :hasta ");
        }
        if (q != null && !q.isBlank()) {
            params.put("qLike", "%" + q.trim().toLowerCase(Locale.ROOT) + "%");
            where.append(" AND (LOWER(COALESCE(s.codigo, '')) LIKE :qLike OR LOWER(s.titulo) LIKE :qLike " +
                    "OR LOWER(c.nombre) LIKE :qLike OR LOWER(c.apellido) LIKE :qLike " +
                    "OR LOWER(COALESCE(t.nombre, '')) LIKE :qLike) ");
        }

        String fromClause = " FROM SolicitudServicio s " +
                "JOIN s.cliente c " +
                "JOIN s.especialidadRequerida e " +
                "LEFT JOIN s.distrito d " +
                "LEFT JOIN s.tecnicoAsignado t ";

        TypedQuery<Long> countQ = em.createQuery("SELECT COUNT(s.id)" + fromClause + where, Long.class);
        params.forEach(countQ::setParameter);
        long total = countQ.getSingleResult();

        TypedQuery<Object[]> dataQ = em.createQuery(
                "SELECT s.id, COALESCE(s.codigo, ''), s.titulo, s.estado, s.fechaSolicitud, " +
                        "COALESCE(s.fechaProgramada, ''), COALESCE(s.horaProgramada, ''), " +
                        "COALESCE(s.montoAcordado, COALESCE(s.presupuestoPropuesto, 0.0)), " +
                        "c.nombre, c.apellido, COALESCE(t.nombre, 'Sin asignar'), COALESCE(t.apellido, ''), " +
                        "e.nombre, COALESCE(d.nombre, 'Lima'), s.direccionServicio" +
                        fromClause + where + " ORDER BY s.fechaSolicitud DESC",
                Object[].class);
        params.forEach(dataQ::setParameter);
        dataQ.setFirstResult(safePage * safeSize);
        dataQ.setMaxResults(safeSize);

        List<Map<String, Object>> content = dataQ.getResultList().stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r[0]);
            m.put("codigo", r[1] != null && !String.valueOf(r[1]).isBlank() ? r[1] : "#" + r[0]);
            m.put("titulo", r[2]);
            m.put("estado", ((EstadoSolicitud) r[3]).name());
            m.put("fechaSolicitud", String.valueOf(r[4]));
            m.put("fechaProgramada", r[5]);
            m.put("horaProgramada", r[6]);
            m.put("monto", round2(((Number) r[7]).doubleValue()));
            m.put("clienteNombre", (r[8] + " " + r[9]).trim());
            m.put("tecnicoNombre", (r[10] + " " + r[11]).trim());
            m.put("especialidad", r[12]);
            m.put("distrito", r[13]);
            m.put("direccion", r[14]);
            return m;
        }).toList();

        return buildPageResponse(content, safePage, safeSize, total);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listarRetirosPaginados(
            int page,
            int size,
            String estadoFiltro,
            LocalDate desde,
            LocalDate hasta,
            String q) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new LinkedHashMap<>();

        if (estadoFiltro != null && !estadoFiltro.isBlank() && !"TODOS".equalsIgnoreCase(estadoFiltro)) {
            try {
                params.put("estado", EstadoRetiro.valueOf(estadoFiltro.trim().toUpperCase(Locale.ROOT)));
                where.append(" AND r.estado = :estado ");
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (desde != null) {
            params.put("desde", desde.atStartOfDay());
            where.append(" AND r.fechaSolicitud >= :desde ");
        }
        if (hasta != null) {
            params.put("hasta", hasta.plusDays(1).atStartOfDay());
            where.append(" AND r.fechaSolicitud < :hasta ");
        }
        if (q != null && !q.isBlank()) {
            params.put("qLike", "%" + q.trim().toLowerCase(Locale.ROOT) + "%");
            where.append(" AND (LOWER(t.nombre) LIKE :qLike OR LOWER(t.apellido) LIKE :qLike OR LOWER(t.dni) LIKE :qLike) ");
        }

        String fromClause = " FROM SolicitudRetiro r JOIN r.tecnico t LEFT JOIN r.cuentaBancaria cb ";

        TypedQuery<Long> countQ = em.createQuery("SELECT COUNT(r.id)" + fromClause + where, Long.class);
        params.forEach(countQ::setParameter);
        long total = countQ.getSingleResult();

        TypedQuery<Object[]> dataQ = em.createQuery(
                "SELECT r.id, t.id, t.nombre, t.apellido, t.dni, r.monto, r.estado, r.fechaSolicitud, " +
                        "r.fechaResolucion, r.numeroOperacion, r.notaAdmin, " +
                        "cb.banco, cb.tipoCuenta, cb.ultimosCuatro, cb.titular" +
                        fromClause + where + " ORDER BY r.fechaSolicitud DESC",
                Object[].class);
        params.forEach(dataQ::setParameter);
        dataQ.setFirstResult(safePage * safeSize);
        dataQ.setMaxResults(safeSize);

        List<Map<String, Object>> content = dataQ.getResultList().stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r[0]);
            m.put("tecnicoId", r[1]);
            m.put("tecnicoNombre", (r[2] + " " + r[3]).trim());
            m.put("tecnicoDni", r[4]);
            m.put("monto", round2(((Number) r[5]).doubleValue()));
            m.put("estado", ((EstadoRetiro) r[6]).name());
            m.put("fechaSolicitud", String.valueOf(r[7]));
            m.put("fechaResolucion", r[8] != null ? String.valueOf(r[8]) : null);
            m.put("numeroOperacion", r[9]);
            m.put("notaAdmin", r[10]);
            m.put("banco", r[11]);
            m.put("tipoCuenta", r[12]);
            m.put("cuentaEnmascarada", r[13] != null ? "****" + r[13] : "");
            m.put("titular", r[14]);
            return m;
        }).toList();

        return buildPageResponse(content, safePage, safeSize, total);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listarAuditoriaPaginada(
            int page,
            int size,
            String actor,
            String accion,
            LocalDate desde,
            LocalDate hasta) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        Map<String, Object> params = new LinkedHashMap<>();

        if (actor != null && !actor.isBlank()) {
            params.put("actorLike", "%" + actor.trim().toLowerCase(Locale.ROOT) + "%");
            where.append(" AND LOWER(a.actor) LIKE :actorLike ");
        }
        if (accion != null && !accion.isBlank()) {
            params.put("accLike", "%" + accion.trim().toLowerCase(Locale.ROOT) + "%");
            where.append(" AND (LOWER(a.action) LIKE :accLike OR LOWER(COALESCE(a.target, '')) LIKE :accLike) ");
        }
        if (desde != null) {
            params.put("desde", desde.atStartOfDay());
            where.append(" AND a.timestamp >= :desde ");
        }
        if (hasta != null) {
            params.put("hasta", hasta.plusDays(1).atStartOfDay());
            where.append(" AND a.timestamp < :hasta ");
        }

        TypedQuery<Long> countQ = em.createQuery("SELECT COUNT(a.id) FROM AuditLog a" + where, Long.class);
        params.forEach(countQ::setParameter);
        long total = countQ.getSingleResult();

        TypedQuery<AuditLog> dataQ = em.createQuery("SELECT a FROM AuditLog a" + where + " ORDER BY a.timestamp DESC", AuditLog.class);
        params.forEach(dataQ::setParameter);
        dataQ.setFirstResult(safePage * safeSize);
        dataQ.setMaxResults(safeSize);

        return buildPageResponse(dataQ.getResultList(), safePage, safeSize, total);
    }

    private Map<String, Object> buildPageResponse(List<?> content, int page, int size, long totalElements) {
        int totalPages = (int) Math.ceil((double) totalElements / Math.max(1, size));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("content", content);
        res.put("page", page);
        res.put("size", size);
        res.put("totalElements", totalElements);
        res.put("totalPages", Math.max(1, totalPages));
        return res;
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
