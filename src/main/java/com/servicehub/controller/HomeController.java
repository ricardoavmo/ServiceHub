package com.servicehub.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Controlador raíz: información general de la API y enlaces útiles. */
@RestController
public class HomeController {

    /** GET / → resumen de la aplicación con enlaces a los recursos principales. */
    @GetMapping("/")
    public Map<String, Object> home() {
        return Map.of(
                "app", "ServiceHub - Plataforma Web para Gestión de Servicios Técnicos a Domicilio",
                "status", "UP",
                "api", Map.of(
                        "especialidades", "/api/especialidades",
                        "clientes", "/api/clientes",
                        "tecnicos", "/api/tecnicos",
                        "solicitudes", "/api/solicitudes"),
                "h2", "/h2-console (jdbc:h2:mem:servicehub_db, user sa)",
                "docs", "/ENDPOINTS.md");
    }
}
