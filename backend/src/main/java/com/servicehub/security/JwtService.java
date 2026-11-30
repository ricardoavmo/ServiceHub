package com.servicehub.security;

import com.servicehub.config.EnvironmentSecurityValidator;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;

/** Servicio para gestión, firma, emisión y validación de tokens JWT. */
@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long jwtExpiration;

    public JwtService(
            @Value("${jwt.secret}") String secretKey,
            @Value("${jwt.expiration:86400000}") long jwtExpiration) {
        byte[] keyBytes = EnvironmentSecurityValidator.decodeAndValidateJwtSecret(secretKey);
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.jwtExpiration = jwtExpiration;
    }

    /** Extrae el nombre de usuario (subject) del token. */
    public String extractUsername(String token) {
        return extractClaim(token, claims -> claims.getSubject());
    }

    /** Extrae un claim genérico del token usando una función resolutora. */
    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    /** Genera un token JWT simple con los datos básicos del usuario y sus roles. */
    public String generateToken(UserDetails userDetails) {
        Map<String, Object> extraClaims = new HashMap<>();
        extraClaims.put("roles", userDetails.getAuthorities().stream()
                .map(auth -> auth.getAuthority())
                .toList());
        return generateToken(extraClaims, userDetails);
    }

    /** Genera un token JWT incluyendo claims adicionales y tiempo de expiración. */
    public String generateToken(Map<String, Object> extraClaims, UserDetails userDetails) {
        return buildToken(extraClaims, userDetails, jwtExpiration);
    }

    /** Construye y firma el token con HMAC-SHA256. */
    public String buildToken(Map<String, Object> extraClaims, UserDetails userDetails, long expiration) {
        return Jwts.builder()
                .claims(extraClaims)
                .subject(userDetails.getUsername())
                .issuedAt(new Date(System.currentTimeMillis()))
                .expiration(new Date(System.currentTimeMillis() + expiration))
                .signWith(getSignInKey())
                .compact();
    }

    /** Valida si el token pertenece al usuario y no ha expirado. */
    public boolean isTokenValid(String token, UserDetails userDetails) {
        final String username = extractUsername(token);
        return (username.equals(userDetails.getUsername())) && !isTokenExpired(token);
    }

    /** Verifica si el token ya superó su fecha de expiración. */
    public boolean isTokenExpired(String token) {
        return extractExpiration(token).before(new Date());
    }

    /** Extrae la fecha de emisión (iat) del token. */
    public Date extractIssuedAt(String token) {
        return extractClaim(token, Claims::getIssuedAt);
    }

    /** Extrae la fecha de expiración del token. */
    public Date extractExpiration(String token) {
        return extractClaim(token, claims -> claims.getExpiration());
    }

    /** Parsea y extrae todos los claims validando la firma criptográfica. */
    public Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSignInKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /** Devuelve la clave secreta validada (>= 256 bits) para HMAC-SHA256. */
    private SecretKey getSignInKey() {
        return signingKey;
    }
}
