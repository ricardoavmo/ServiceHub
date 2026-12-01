package com.servicehub.service.storage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class FileStorageIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private FileStorageService fileStorageService;
    @Autowired private ImageSanitizerAndValidator sanitizer;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String login(String user, String pass) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", user, "password", pass))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    /** Crea un JPEG real de WxH e inyecta un segmento APP1 (Exif + GPS simulado) tras SOI (FF D8). */
    private byte[] createJpegWithExifGps(int width, int height) throws Exception {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(234, 88, 12));
        g.fillRect(0, 0, width, height);
        g.dispose();

        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", raw);
        byte[] jpeg = raw.toByteArray();

        byte[] exifPayload = "Exif\0\0GPS_SECRET_COORDS_-12.1244,-77.0295".getBytes(StandardCharsets.US_ASCII);
        int segmentLen = exifPayload.length + 2;

        ByteArrayOutputStream withExif = new ByteArrayOutputStream();
        withExif.write(jpeg, 0, 2); // FF D8 (SOI)
        withExif.write(0xFF);
        withExif.write(0xE1); // APP1 EXIF marker
        withExif.write((segmentLen >> 8) & 0xFF);
        withExif.write(segmentLen & 0xFF);
        withExif.write(exifPayload);
        withExif.write(jpeg, 2, jpeg.length - 2);
        return withExif.toByteArray();
    }

    @Test
    @DisplayName("Almacenamiento: rechaza magic bytes falsos, elimina EXIF/GPS, redimensiona y protege privados con firma temporal")
    void testMagicBytesExifStripResizeAndPresignedUrls() throws Exception {
        String token = login("cliente", "cliente123");

        // 1. Archivo falsificado (.jpg con texto HTML) -> 400 Bad Request
        MockMultipartFile spoofed = new MockMultipartFile(
                "archivo", "hack.jpg", "image/jpeg", "<html>not an image</html>".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/archivos/publicos")
                        .file(spoofed)
                        .param("categoria", "avatares")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        // 2. Imagen real grande (2000x1000) con EXIF/GPS inyectado -> sube a public/, elimina EXIF y redimensiona <= 1600
        byte[] jpegWithExif = createJpegWithExifGps(2000, 1000);
        assertTrue(new String(jpegWithExif, StandardCharsets.ISO_8859_1).contains("GPS_SECRET_COORDS"));

        MockMultipartFile realImg = new MockMultipartFile("archivo", "foto_casa.jpg", "image/jpeg", jpegWithExif);
        MvcResult pubRes = mockMvc.perform(multipart("/api/archivos/publicos")
                        .file(realImg)
                        .param("categoria", "portafolio")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode pubJson = objectMapper.readTree(pubRes.getResponse().getContentAsString());
        String pubKey = pubJson.get("objectKey").asText();
        String thumbKey = pubJson.get("thumbnailKey").asText();
        assertTrue(pubKey.startsWith("public/portafolio/"));
        assertFalse(pubKey.contains("foto_casa"), "El nombre debe ser aleatorio (UUID), no el nombre original");
        assertNotNull(thumbKey);

        byte[] storedMain = fileStorageService.load(pubKey);
        assertFalse(new String(storedMain, StandardCharsets.ISO_8859_1).contains("GPS_SECRET_COORDS"),
                "Todos los metadatos EXIF/GPS deben haber sido eliminados");
        BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(storedMain));
        assertNotNull(decoded);
        assertTrue(decoded.getWidth() <= 1600 && decoded.getHeight() <= 1600, "La imagen debe haberse redimensionado");

        // Endpoint proxy público sirve public/ sin autenticación y bloquea private/ con 403
        mockMvc.perform(get("/api/archivos/publicos/ver").param("key", pubKey))
                .andExpect(status().isOk());

        // 3. Archivo privado (evidencia de disputa) -> prefijo private/, URL prefirmada válida funciona, alterada o vencida -> 403
        MockMultipartFile privImg = new MockMultipartFile("archivo", "evidencia.jpg", "image/jpeg", jpegWithExif);
        MvcResult privRes = mockMvc.perform(multipart("/api/archivos/privados")
                        .file(privImg)
                        .param("categoria", "disputas")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode privJson = objectMapper.readTree(privRes.getResponse().getContentAsString());
        String privKey = privJson.get("objectKey").asText();
        String presignedUrl = privJson.get("url").asText();
        assertTrue(privKey.startsWith("private/disputas/"));
        assertTrue(presignedUrl.startsWith("/api/archivos/privados?"));

        // URL prefirmada válida -> 200 OK
        mockMvc.perform(get(java.net.URI.create(presignedUrl)))
                .andExpect(status().isOk());

        // Firma alterada -> 403 Forbidden
        mockMvc.perform(get(java.net.URI.create(presignedUrl + "tampered")))
                .andExpect(status().isForbidden());

        // Expirada -> 403 Forbidden
        mockMvc.perform(get("/api/archivos/privados")
                        .param("key", privKey)
                        .param("expires", "1000000")
                        .param("sig", "deadbeef"))
                .andExpect(status().isForbidden());

        // Intento de leer archivo privado vía endpoint público -> 403 Forbidden
        mockMvc.perform(get("/api/archivos/publicos/ver").param("key", privKey))
                .andExpect(status().isForbidden());

        // Limpieza
        fileStorageService.delete(pubKey);
        fileStorageService.delete(thumbKey);
        fileStorageService.delete(privKey);
        fileStorageService.delete(privJson.get("thumbnailKey").asText());
    }

    @Test
    @DisplayName("Anti-IDOR: GET /api/archivos/presign permite al propietario y ADMIN, y rechaza con 403 a terceros")
    void testPresignBlocksUnauthorizedUsers() throws Exception {
        String clienteToken = login("cliente", "cliente123");
        String tecnicoToken = login("tecnico", "tecnico123");
        String adminToken = login("admin", "admin123");

        byte[] jpeg = createJpegWithExifGps(200, 200);
        MockMultipartFile privImg = new MockMultipartFile("archivo", "evidencia-privada.jpg", "image/jpeg", jpeg);
        MvcResult privRes = mockMvc.perform(multipart("/api/archivos/privados")
                        .file(privImg)
                        .param("categoria", "disputas")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode privJson = objectMapper.readTree(privRes.getResponse().getContentAsString());
        String privKey = privJson.get("objectKey").asText();
        String thumbKey = privJson.get("thumbnailKey").asText();

        // Propietario -> 200 OK
        mockMvc.perform(get("/api/archivos/presign")
                        .param("key", privKey)
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk());

        // ADMIN -> 200 OK
        mockMvc.perform(get("/api/archivos/presign")
                        .param("key", privKey)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Tercero sin relación con el archivo -> 403 Forbidden
        mockMvc.perform(get("/api/archivos/presign")
                        .param("key", privKey)
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isForbidden());

        fileStorageService.delete(privKey);
        fileStorageService.delete(thumbKey);
    }

    @Test
    @DisplayName("S3FileStorageService genera URL prefirmada SigV4 válida con TTL restringido entre 5 y 15 minutos")
    void testS3PresignedUrlGenerationAndTtlClamping() {
        S3FileStorageService s3 = new S3FileStorageService(
                "https://account123.r2.cloudflarestorage.com",
                "servicehub-prod",
                "auto",
                "AKIA_TEST_KEY",
                "SECRET_TEST_KEY_FOR_UNIT_TEST",
                "https://cdn.servicehub.pe",
                sanitizer);

        // Solicitar 1 minuto -> debe acotarse al mínimo de 5 minutos (300 s)
        String minUrl = s3.generatePresignedUrl("private/disputas/sample.jpg", Duration.ofMinutes(1));
        assertTrue(minUrl.contains("X-Amz-Algorithm=AWS4-HMAC-SHA256"));
        assertTrue(minUrl.contains("X-Amz-Expires=300"));
        assertTrue(minUrl.contains("X-Amz-Signature="));

        // Solicitar 60 minutos -> debe acotarse al máximo de 15 minutos (900 s)
        String maxUrl = s3.generatePresignedUrl("private/disputas/sample.jpg", Duration.ofMinutes(60));
        assertTrue(maxUrl.contains("X-Amz-Expires=900"));

        // URL pública usa CDN configurado
        assertEquals("https://cdn.servicehub.pe/public/avatares/u1.jpg", s3.getPublicUrl("public/avatares/u1.jpg"));

        // Sin S3_PUBLIC_BASE_URL (bucket privado): usa proxy firmado del backend
        S3FileStorageService s3PrivateBucket = new S3FileStorageService(
                "https://s3.us-east-005.backblazeb2.com",
                "servicehub-prod",
                "us-east-005",
                "AKIA_TEST_KEY",
                "SECRET_TEST_KEY_FOR_UNIT_TEST",
                "",
                sanitizer);
        assertEquals(
                "/api/archivos/publicos/ver?key=public%2Favatares%2Fu1.jpg",
                s3PrivateBucket.getPublicUrl("public/avatares/u1.jpg"));
    }
}
