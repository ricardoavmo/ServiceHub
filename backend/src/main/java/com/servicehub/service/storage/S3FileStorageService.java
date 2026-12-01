package com.servicehub.service.storage;

import com.servicehub.exception.ResourceNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.stream.Collectors;

/**
 * Implementación S3-compatible (AWS S3 o Cloudflare R2) de {@link FileStorageService} para producción.
 * Utiliza firma AWS Signature Version 4 (AWS4-HMAC-SHA256) sobre Java 21 {@link HttpClient}
 * y genera URLs prefirmadas de lectura de 5 a 15 minutos sin exponer claves ni archivos privados.
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "s3")
public class S3FileStorageService implements FileStorageService {

    private static final DateTimeFormatter AMZ_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT = DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);

    private final String endpoint;
    private final String bucket;
    private final String region;
    private final String accessKey;
    private final String secretKey;
    private final String publicBaseUrl;
    private final ImageSanitizerAndValidator validator;
    private volatile HttpClient httpClient;

    private HttpClient httpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            synchronized (this) {
                client = this.httpClient;
                if (client == null) {
                    client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
                    this.httpClient = client;
                }
            }
        }
        return client;
    }

    public S3FileStorageService(
            @Value("${app.storage.s3.endpoint:}") String endpoint,
            @Value("${app.storage.s3.bucket:servicehub-files}") String bucket,
            @Value("${app.storage.s3.region:auto}") String region,
            @Value("${app.storage.s3.access-key:}") String accessKey,
            @Value("${app.storage.s3.secret-key:}") String secretKey,
            @Value("${app.storage.s3.public-base-url:}") String publicBaseUrl,
            ImageSanitizerAndValidator validator) {
        this.endpoint = endpoint != null ? endpoint.trim().replaceAll("/+$", "") : "";
        this.bucket = bucket != null ? bucket.trim() : "servicehub-files";
        this.region = region != null && !region.isBlank() ? region.trim() : "us-east-1";
        this.accessKey = accessKey != null ? accessKey.trim() : "";
        this.secretKey = secretKey != null ? secretKey.trim() : "";
        this.publicBaseUrl = publicBaseUrl != null ? publicBaseUrl.trim().replaceAll("/+$", "") : "";
        this.validator = validator;
    }

    @Override
    public String getProviderName() {
        return "s3";
    }

    @Override
    public StoredFileResult store(
            byte[] content,
            String originalFilename,
            StorageScope scope,
            String category,
            boolean allowPdf) {
        ImageSanitizerAndValidator.ProcessedFile processed = validator.validateAndProcess(content, allowPdf);
        String safeCategory = sanitizeCategory(category);
        String objectKey = scope.getPrefix() + "/" + safeCategory + "/" + processed.randomFilename();
        putObject(objectKey, processed.bytes(), processed.contentType());

        String thumbKey = null;
        String thumbUrl = null;
        if (processed.thumbnailBytes() != null && processed.thumbnailFilename() != null) {
            thumbKey = scope.getPrefix() + "/" + safeCategory + "/thumbs/" + processed.thumbnailFilename();
            putObject(thumbKey, processed.thumbnailBytes(), processed.contentType());
            thumbUrl = scope == StorageScope.PUBLIC
                    ? getPublicUrl(thumbKey)
                    : generatePresignedUrl(thumbKey, DEFAULT_PRESIGN_TTL);
        }

        String url = scope == StorageScope.PUBLIC
                ? getPublicUrl(objectKey)
                : generatePresignedUrl(objectKey, DEFAULT_PRESIGN_TTL);

        return new StoredFileResult(
                objectKey,
                thumbKey,
                url,
                thumbUrl,
                processed.contentType(),
                processed.bytes().length,
                scope,
                getProviderName());
    }

    @Override
    public byte[] load(String objectKey) {
        validateKey(objectKey);
        String url = generatePresignedUrl(objectKey, MIN_PRESIGN_TTL);
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url)).GET().build();
            HttpResponse<byte[]> resp = httpClient().send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (resp.statusCode() == 404) {
                throw new ResourceNotFoundException("Objeto no encontrado en S3/R2: " + objectKey);
            }
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Error leyendo objeto S3/R2 (HTTP " + resp.statusCode() + ")");
            }
            return resp.body();
        } catch (ResourceNotFoundException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("No se pudo descargar objeto desde S3/R2: " + ex.getMessage(), ex);
        }
    }

    @Override
    public void delete(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) return;
        try {
            sendSignedRequest("DELETE", objectKey, new byte[0], "application/octet-stream");
        } catch (Exception ex) {
            log.warn("[S3] Error eliminando objeto {}: {}", objectKey, ex.getMessage());
        }
    }

    /**
     * Genera una URL prefirmada AWS Signature Version 4 (compatible con AWS S3 y Cloudflare R2)
     * con vigencia estrictamente entre 5 y 15 minutos.
     */
    @Override
    public String generatePresignedUrl(String objectKey, Duration ttl) {
        validateKey(objectKey);
        if (accessKey.isBlank() || secretKey.isBlank()) {
            throw new IllegalStateException("Faltan credenciales S3_ACCESS_KEY / S3_SECRET_KEY para generar URL prefirmada.");
        }
        Duration effectiveTtl = clampPresignTtl(ttl);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);

        URI baseUri = resolveBaseUri();
        String host = baseUri.getHost() + (baseUri.getPort() > 0 ? ":" + baseUri.getPort() : "");
        String canonicalUri = buildCanonicalUri(objectKey);
        String credentialScope = dateStamp + "/" + region + "/s3/aws4_request";
        String credential = urlEncode(accessKey + "/" + credentialScope);

        String canonicalQuery = "X-Amz-Algorithm=AWS4-HMAC-SHA256"
                + "&X-Amz-Credential=" + credential
                + "&X-Amz-Date=" + amzDate
                + "&X-Amz-Expires=" + effectiveTtl.getSeconds()
                + "&X-Amz-SignedHeaders=host";

        String canonicalRequest = "GET\n"
                + canonicalUri + "\n"
                + canonicalQuery + "\n"
                + "host:" + host + "\n\n"
                + "host\n"
                + "UNSIGNED-PAYLOAD";

        String stringToSign = "AWS4-HMAC-SHA256\n"
                + amzDate + "\n"
                + credentialScope + "\n"
                + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] signingKey = getSignatureKey(secretKey, dateStamp, region, "s3");
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));

        return baseUri.getScheme() + "://" + host + canonicalUri + "?" + canonicalQuery + "&X-Amz-Signature=" + signature;
    }

    @Override
    public String getPublicUrl(String objectKey) {
        validateKey(objectKey);
        if (!objectKey.startsWith(StorageScope.PUBLIC.getPrefix() + "/")) {
            throw new IllegalArgumentException("Solo objetos bajo prefijo public/ tienen URL pública.");
        }
        if (!publicBaseUrl.isBlank()) {
            return publicBaseUrl + "/" + objectKey;
        }
        // Bucket privado: servir archivos public/ vía proxy firmado del backend sin exponer el bucket
        return "/api/archivos/publicos/ver?key=" + URLEncoder.encode(objectKey, StandardCharsets.UTF_8);
    }

    private void putObject(String objectKey, byte[] body, String contentType) {
        HttpResponse<byte[]> resp = sendSignedRequest("PUT", objectKey, body, contentType);
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("Error subiendo archivo a S3/R2 (HTTP " + resp.statusCode() + ")");
        }
    }

    private HttpResponse<byte[]> sendSignedRequest(String method, String objectKey, byte[] body, String contentType) {
        if (accessKey.isBlank() || secretKey.isBlank()) {
            throw new IllegalStateException("Faltan credenciales S3_ACCESS_KEY / S3_SECRET_KEY.");
        }
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);
        URI baseUri = resolveBaseUri();
        String host = baseUri.getHost() + (baseUri.getPort() > 0 ? ":" + baseUri.getPort() : "");
        String canonicalUri = buildCanonicalUri(objectKey);
        String payloadHash = sha256Hex(body);
        String credentialScope = dateStamp + "/" + region + "/s3/aws4_request";

        String canonicalHeaders = "content-type:" + contentType + "\n"
                + "host:" + host + "\n"
                + "x-amz-content-sha256:" + payloadHash + "\n"
                + "x-amz-date:" + amzDate + "\n";
        String signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

        String canonicalRequest = method + "\n"
                + canonicalUri + "\n\n"
                + canonicalHeaders + "\n"
                + signedHeaders + "\n"
                + payloadHash;

        String stringToSign = "AWS4-HMAC-SHA256\n"
                + amzDate + "\n"
                + credentialScope + "\n"
                + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] signingKey = getSignatureKey(secretKey, dateStamp, region, "s3");
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + accessKey + "/" + credentialScope
                + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

        URI fullUri = URI.create(baseUri.getScheme() + "://" + host + canonicalUri);
        HttpRequest.Builder reqBuilder = HttpRequest.newBuilder(fullUri)
                .header("Content-Type", contentType)
                .header("x-amz-content-sha256", payloadHash)
                .header("x-amz-date", amzDate)
                .header("Authorization", authorization);

        if ("PUT".equals(method)) {
            reqBuilder.PUT(HttpRequest.BodyPublishers.ofByteArray(body));
        } else if ("DELETE".equals(method)) {
            reqBuilder.DELETE();
        } else {
            reqBuilder.GET();
        }

        try {
            return httpClient().send(reqBuilder.build(), HttpResponse.BodyHandlers.ofByteArray());
        } catch (Exception ex) {
            throw new IllegalStateException("Fallo comunicándose con almacenamiento S3/R2: " + ex.getMessage(), ex);
        }
    }

    private URI resolveBaseUri() {
        if (!endpoint.isBlank()) {
            return URI.create(endpoint);
        }
        return URI.create("https://s3." + region + ".amazonaws.com");
    }

    private String buildCanonicalUri(String objectKey) {
        String encodedPath = Arrays.stream(objectKey.split("/"))
                .map(S3FileStorageService::urlEncode)
                .collect(Collectors.joining("/"));
        return "/" + urlEncode(bucket) + "/" + encodedPath;
    }

    private void validateKey(String key) {
        if (key == null || key.isBlank() || key.contains("..") || key.startsWith("/") || key.contains("\\")) {
            throw new IllegalArgumentException("Clave de objeto inválida.");
        }
    }

    private String sanitizeCategory(String category) {
        if (category == null || category.isBlank()) return "general";
        String clean = category.toLowerCase().replaceAll("[^a-z0-9_-]", "");
        return clean.isBlank() ? "general" : clean;
    }

    private static byte[] getSignatureKey(String key, String dateStamp, String regionName, String serviceName) {
        byte[] kSecret = ("AWS4" + key).getBytes(StandardCharsets.UTF_8);
        byte[] kDate = hmacSha256(kSecret, dateStamp);
        byte[] kRegion = hmacSha256(kDate, regionName);
        byte[] kService = hmacSha256(kRegion, serviceName);
        return hmacSha256(kService, "aws4_request");
    }

    private static byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("Error HMAC-SHA256", e);
        }
    }

    private static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("Error SHA-256", e);
        }
    }

    private static String urlEncode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20").replace("%7E", "~");
    }
}
