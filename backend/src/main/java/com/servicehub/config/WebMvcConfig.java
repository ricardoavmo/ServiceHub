package com.servicehub.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Expone únicamente el prefijo público ({@code uploads/public/}) en entornos no productivos.
 * En el perfil {@code prod} el acceso estático a {@code /uploads/**} queda totalmente deshabilitado
 * porque los archivos se sirven desde S3/R2 (públicos por CDN y privados por URL prefirmada).
 */
@Configuration
@Profile("!prod")
public class WebMvcConfig implements WebMvcConfigurer {

    @Value("${app.storage.local-dir:uploads}")
    private String localDir;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path publicDir = Paths.get(localDir, "public").toAbsolutePath().normalize();
        registry.addResourceHandler("/uploads/public/**")
                .addResourceLocations("file:" + publicDir + "/");
    }
}
