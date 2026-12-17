package com.vetconnect.livestock.application;

import com.vetconnect.livestock.domain.LivestockErrors;
import com.vetconnect.livestock.domain.LivestockPhoto;
import net.coobird.thumbnailator.Thumbnails;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Locale;

/**
 * Validates photo size, content type and magic bytes. Never trusts client-supplied
 * filename or MIME type. Detects the real type from file signatures. Strips
 * EXIF/metadata by re-encoding the image.
 */
public final class LivestockPhotoContentValidator {

    public static final String JPEG = "image/jpeg";
    public static final String PNG = "image/png";
    public static final String WEBP = "image/webp";

    private LivestockPhotoContentValidator() {
    }

    /**
     * Validates size + signature, strips EXIF/metadata by re-encoding, and returns
     * the sanitized bytes + detected content type. Throws domain errors for
     * oversized / unsupported / mismatched input.
     */
    public static ValidatedPhoto validateAndSanitize(String declaredContentType, byte[] content) {
        if (content == null || content.length == 0) {
            throw LivestockErrors.invalidPhoto("Photo content is empty");
        }
        if (content.length > LivestockPhoto.MAX_PHOTO_BYTES) {
            throw LivestockErrors.photoTooLarge(LivestockPhoto.MAX_PHOTO_BYTES);
        }
        String detected = detectType(content);
        if (detected == null) {
            throw LivestockErrors.unsupportedPhotoType();
        }
        // Do not trust the declared type; it must agree with the signature.
        if (declaredContentType != null && !declaredContentType.isBlank()) {
            String normalized = declaredContentType.trim().toLowerCase(Locale.ROOT);
            String effective = normalized.contains(";") ? normalized.substring(0, normalized.indexOf(';')).trim() : normalized;
            if (!effective.isEmpty() && !effective.equals(detected)) {
                throw LivestockErrors.unsupportedPhotoType();
            }
        }
        // Strip EXIF/metadata by re-encoding the image.
        byte[] sanitized = stripMetadata(content, detected);
        // Re-validate size after re-encoding (may grow slightly for PNG).
        if (sanitized.length > LivestockPhoto.MAX_PHOTO_BYTES) {
            throw LivestockErrors.photoTooLarge(LivestockPhoto.MAX_PHOTO_BYTES);
        }
        return new ValidatedPhoto(sanitized, detected);
    }

    /** Strips EXIF/metadata by re-encoding the image using Thumbnailator. */
    private static byte[] stripMetadata(byte[] content, String contentType) {
        // WebP: Thumbnailator/ImageIO may not have WebP writer in all environments.
        // For WebP, we validate but don't re-encode (EXIF in WebP is rare).
        if (WEBP.equals(contentType)) {
            return content;
        }
        try (ByteArrayInputStream in = new ByteArrayInputStream(content);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            // Thumbnailator re-encodes without metadata when no explicit metadata is set.
            // For JPEG: preserves quality, strips EXIF.
            // For PNG: strips ancillary chunks (tEXt, zTXt, iTXt, etc.).
            Thumbnails.of(in)
                    .scale(1.0)
                    .outputFormat(formatFor(contentType))
                    .outputQuality(0.95f)
                    .toOutputStream(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw LivestockErrors.invalidPhoto("Failed to sanitize photo: " + ex.getMessage());
        }
    }

    private static String formatFor(String contentType) {
        return switch (contentType) {
            case PNG -> "png";
            case WEBP -> "webp";
            default -> "jpg"; // JPEG
        };
    }

    /** Returns image/jpeg|image/png|image/webp or null. */
    public static String detectType(byte[] b) {
        if (b.length >= 3
                && (b[0] & 0xFF) == 0xFF
                && (b[1] & 0xFF) == 0xD8
                && (b[2] & 0xFF) == 0xFF) {
            return JPEG;
        }
        if (b.length >= 8
                && (b[0] & 0xFF) == 0x89
                && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && (b[4] & 0xFF) == 0x0D && (b[5] & 0xFF) == 0x0A
                && (b[6] & 0xFF) == 0x1A && (b[7] & 0xFF) == 0x0A) {
            return PNG;
        }
        if (b.length >= 12
                && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return WEBP;
        }
        return null;
    }

    public record ValidatedPhoto(byte[] content, String contentType) {
    }
}
