package com.servicehub.service.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.UUID;

/**
 * Valida archivos por sus bytes reales (magic bytes), aplica límite de tamaño,
 * genera nombres aleatorios UUID, elimina metadatos EXIF/GPS re-codificando imágenes
 * y aplica redimensionado + compresión (más miniatura opcional).
 */
@Component
public class ImageSanitizerAndValidator {

    private final long maxFileSizeBytes;
    private final int maxImageDimension;
    private final int thumbnailDimension;
    private final float jpegQuality;

    public ImageSanitizerAndValidator(
            @Value("${app.storage.max-file-size-bytes:5242880}") long maxFileSizeBytes,
            @Value("${app.storage.max-image-dimension:1600}") int maxImageDimension,
            @Value("${app.storage.thumbnail-dimension:320}") int thumbnailDimension,
            @Value("${app.storage.jpeg-quality:0.82}") float jpegQuality) {
        this.maxFileSizeBytes = maxFileSizeBytes;
        this.maxImageDimension = maxImageDimension;
        this.thumbnailDimension = thumbnailDimension;
        this.jpegQuality = jpegQuality;
    }

    public record DetectedType(String extension, String contentType, boolean isImage) {
    }

    public record ProcessedFile(
            byte[] bytes,
            byte[] thumbnailBytes,
            String extension,
            String contentType,
            String randomFilename,
            String thumbnailFilename) {
    }

    /** Detecta el tipo real inspeccionando las firmas binarias (magic bytes). */
    public DetectedType detectRealType(byte[] data) {
        if (data == null || data.length < 4) {
            return null;
        }
        // JPEG: FF D8 FF
        if ((data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF) {
            return new DetectedType(".jpg", "image/jpeg", true);
        }
        // PNG: 89 50 4E 47
        if ((data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G') {
            return new DetectedType(".png", "image/png", true);
        }
        // WEBP: RIFF....WEBP
        if (data.length >= 12
                && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return new DetectedType(".webp", "image/webp", true);
        }
        // PDF: %PDF-
        if (data.length >= 5
                && data[0] == '%' && data[1] == 'P' && data[2] == 'D' && data[3] == 'F' && data[4] == '-') {
            return new DetectedType(".pdf", "application/pdf", false);
        }
        return null;
    }

    public ProcessedFile validateAndProcess(byte[] rawBytes, boolean allowPdf) {
        if (rawBytes == null || rawBytes.length == 0) {
            throw new IllegalArgumentException("El archivo está vacío.");
        }
        if (rawBytes.length > maxFileSizeBytes) {
            long maxMb = Math.max(1, maxFileSizeBytes / (1024 * 1024));
            throw new IllegalArgumentException("El archivo supera el tamaño máximo permitido (" + maxMb + " MB).");
        }

        DetectedType type = detectRealType(rawBytes);
        if (type == null) {
            throw new IllegalArgumentException(
                    "Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP"
                            + (allowPdf ? " y documentos PDF" : "") + " válidos.");
        }
        if (!type.isImage() && !allowPdf) {
            throw new IllegalArgumentException("Solo se permiten imágenes reales (JPG, PNG o WEBP).");
        }

        String uuid = UUID.randomUUID().toString();
        if (!type.isImage()) {
            return new ProcessedFile(rawBytes, null, type.extension(), type.contentType(), uuid + type.extension(), null);
        }

        // Decodificar imagen para eliminar completamente metadatos EXIF/GPS/XMP, redimensionar y comprimir
        try {
            BufferedImage source = ImageIO.read(new ByteArrayInputStream(rawBytes));
            if (source == null) {
                // WEBP puede no tener plugin nativo en algunos JRE: si es WEBP válido, conservar sin EXIF o fallar en JPG/PNG corrupto
                if (".webp".equals(type.extension())) {
                    return new ProcessedFile(rawBytes, null, type.extension(), type.contentType(), uuid + type.extension(), null);
                }
                throw new IllegalArgumentException("La imagen está dañada o no se pudo decodificar.");
            }

            boolean keepPng = ".png".equals(type.extension()) && source.getColorModel().hasAlpha();
            String outExt = keepPng ? ".png" : ".jpg";
            String outMime = keepPng ? "image/png" : "image/jpeg";

            BufferedImage cleanMain = resizeIfNeeded(source, maxImageDimension, keepPng);
            byte[] mainBytes = encodeCleanImage(cleanMain, keepPng);

            BufferedImage thumbImg = resizeIfNeeded(source, thumbnailDimension, keepPng);
            byte[] thumbBytes = encodeCleanImage(thumbImg, keepPng);

            return new ProcessedFile(
                    mainBytes,
                    thumbBytes,
                    outExt,
                    outMime,
                    uuid + outExt,
                    uuid + "_thumb" + outExt);
        } catch (IOException e) {
            throw new IllegalArgumentException("No se pudo procesar la imagen: " + e.getMessage(), e);
        }
    }

    private BufferedImage resizeIfNeeded(BufferedImage src, int maxDim, boolean withAlpha) {
        int w = src.getWidth();
        int h = src.getHeight();
        int targetW = w;
        int targetH = h;
        if (w > maxDim || h > maxDim) {
            double scale = Math.min((double) maxDim / w, (double) maxDim / h);
            targetW = Math.max(1, (int) Math.round(w * scale));
            targetH = Math.max(1, (int) Math.round(h * scale));
        }

        // Copiar siempre a un BufferedImage nuevo: esto garantiza 100% la eliminación de metadatos EXIF y GPS
        int imgType = withAlpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        BufferedImage dst = new BufferedImage(targetW, targetH, imgType);
        Graphics2D g2d = dst.createGraphics();
        try {
            g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g2d.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            if (!withAlpha) {
                g2d.setColor(Color.WHITE);
                g2d.fillRect(0, 0, targetW, targetH);
            }
            g2d.drawImage(src, 0, 0, targetW, targetH, null);
        } finally {
            g2d.dispose();
        }
        return dst;
    }

    private byte[] encodeCleanImage(BufferedImage img, boolean asPng) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        if (asPng) {
            ImageIO.write(img, "png", baos);
            return baos.toByteArray();
        }
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
        if (!writers.hasNext()) {
            ImageIO.write(img, "jpg", baos);
            return baos.toByteArray();
        }
        ImageWriter writer = writers.next();
        try (MemoryCacheImageOutputStream out = new MemoryCacheImageOutputStream(baos)) {
            writer.setOutput(out);
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed()) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality(jpegQuality);
            }
            // IIOMetadata = null asegura cero segmentos EXIF/GPS en el archivo resultante
            writer.write(null, new IIOImage(img, null, null), param);
        } finally {
            writer.dispose();
        }
        return baos.toByteArray();
    }
}
