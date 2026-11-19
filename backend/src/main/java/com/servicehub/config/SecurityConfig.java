package com.servicehub.config;

import com.servicehub.security.CustomAuthenticationEntryPoint;
import com.servicehub.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/** Configuración de la cadena de filtros de Spring Security y políticas de autorización. */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final CustomAuthenticationEntryPoint customAuthenticationEntryPoint;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                // Deshabilitar CSRF para API REST stateless
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                // Permitir frames del mismo origen para la consola web de H2
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                // Manejador personalizado para respuestas 401 Unauthorized en JSON
                .exceptionHandling(exceptions -> exceptions.authenticationEntryPoint(customAuthenticationEntryPoint))
                // Política de sesión sin estado (Stateless)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Reglas de autorización de endpoints
                .authorizeHttpRequests(auth -> auth
                        // Rutas públicas: Raíz, Autenticación, Consola H2, WebSockets, Uploads y Catálogo público
                        .requestMatchers("/", "/h2-console/**", "/api/auth/**", "/ws/**", "/uploads/**").permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/tecnicos/mi-perfil").hasRole("TECNICO")
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/tecnicos/pendientes").hasRole("ADMIN")
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/tecnicos/disponibles",
                                "/api/tecnicos/calificacion-minima",
                                "/api/tecnicos/*",
                                "/api/tecnicos/*/portafolio",
                                "/api/tecnicos/*/resenas",
                                "/api/especialidades",
                                "/api/distritos",
                                "/api/distritos/**",
                                "/api/config/public").permitAll()
                        // Cualquier otra ruta requiere autenticación mediante Token JWT válido
                        .anyRequest().authenticated()
                )
                // Registrar el filtro JWT antes del filtro de usuario y contraseña
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /** Configuración CORS para clientes web frontend locales en desarrollo. */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(
                "http://localhost:5173",
                "http://localhost:3000",
                "http://localhost:4200"
        ));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
