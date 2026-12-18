package com.vetconnect.livestock.application;

import com.vetconnect.livestock.domain.LivestockErrors;
import com.vetconnect.livestock.domain.LivestockPhoto;
import net.coobird.thumbnailator.Thumbnails;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;

/**
 * Validates photo size, content type, real format and dimensions, then strips
 * EXIF/metadata before the bytes can be stored. Never trusts client-supplied
 * filename or MIME type: the real type is detected from file signatures.
 *
 * <p>JPEG/PNG are re-encoded through Thumbnailator, which drops metadata chunks.
 * WebP has no writer in this environment, so its RIFF container is filtered
 * directly (EXIF/XMP chunks removed, VP8X feature flags cleared). Dimensions are
 * checked before any full decode to bound memory use (decompression bombs).</p>
 */
public final class LivestockPhotoContentValidator {

    public static final String JPEG = "image/jpeg";
    public static final String PNG = "image/png";
    public static final String WEBP = "image/webp";

    /** Maximum width or height accepted, in pixels. */
    public static final int MAX_DIMENSION = 8192;
    /** Maximum total pixels accepted (25 megapixels). */
    public static final long MAX_PIXELS = 25_000_000L;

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
        // Bound the decoded size before any full decode (decompression bomb).
        assertDimensionsWithinLimits(content, detected);
        // Strip EXIF/metadata by re-encoding (JPEG/PNG) or filtering (WebP).
        byte[] sanitized = stripMetadata(content, detected);
        // Re-validate size after re-encoding (may grow slightly for PNG).
        if (sanitized.length > LivestockPhoto.MAX_PHOTO_BYTES) {
            throw LivestockErrors.photoTooLarge(LivestockPhoto.MAX_PHOTO_BYTES);
        }
        return new ValidatedPhoto(sanitized, detected);
    }

    /** Strips EXIF/metadata by re-encoding the image using Thumbnailator. */
    private static byte[] stripMetadata(byte[] content, String contentType) {
        // WebP has no ImageIO writer here, so filter its RIFF container directly.
        if (WEBP.equals(contentType)) {
            return stripWebpMetadata(content);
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

    /**
     * Removes EXIF/XMP chunks from a WebP RIFF container and clears the matching
     * VP8X feature flags. Returns the input unchanged when there is nothing to
     * strip, and fails on a structurally invalid container.
     */
    private static byte[] stripWebpMetadata(byte[] content) {
        if (content.length < 12) {
            throw LivestockErrors.invalidPhoto("Malformed WebP header");
        }
        long riffSize = unsignedLe32(content, 4);
        long declaredEnd = 8 + riffSize;
        int end = (int) Math.min(content.length, declaredEnd);
        ByteArrayOutputStream out = new ByteArrayOutputStream(content.length);
        out.write(content, 0, 12);
        int offset = 12;
        boolean removed = false;
        while (offset + 8 <= end) {
            String fourCc = new String(content, offset, 4, StandardCharsets.US_ASCII);
            long chunkSize = unsignedLe32(content, offset + 4);
            long padded = chunkSize + (chunkSize & 1L);
            long chunkEnd = offset + 8L + padded;
            if (chunkEnd > content.length) {
                throw LivestockErrors.invalidPhoto("Malformed WebP chunk");
            }
            byte[] chunk = Arrays.copyOfRange(content, offset, (int) chunkEnd);
            if ("EXIF".equals(fourCc) || "XMP ".equals(fourCc)) {
                removed = true;
            } else {
                if ("VP8X".equals(fourCc) && chunkSize >= 1) {
                    // Bit 3 (0x08) = EXIF, bit 2 (0x04) = XMP.
                    chunk[8] = (byte) (chunk[8] & ~0x0C);
                }
                out.write(chunk, 0, chunk.length);
            }
            offset = (int) chunkEnd;
        }
        if (!removed) {
            return content;
        }
        byte[] result = out.toByteArray();
        writeLe32(result, 4, result.length - 8);
        return result;
    }

    /** Rejects images whose declared dimensions could exhaust memory on decode. */
    private static void assertDimensionsWithinLimits(byte[] content, String contentType) {
        int[] dimensions = switch (contentType) {
            case JPEG -> jpegDimensions(content);
            case PNG -> pngDimensions(content);
            case WEBP -> webpDimensions(content);
            default -> null;
        };
        if (dimensions == null) {
            // Unknown dimensions are left to the decoder; it still fails closed.
            return;
        }
        int width = dimensions[0];
        int height = dimensions[1];
        if (width <= 0 || height <= 0) {
            throw LivestockErrors.invalidPhoto("Photo has invalid dimensions");
        }
        if (width > MAX_DIMENSION || height > MAX_DIMENSION
                || (long) width * height > MAX_PIXELS) {
            throw LivestockErrors.invalidPhoto(
                    "Photo dimensions exceed the maximum of " + MAX_DIMENSION
                            + "px per side and " + MAX_PIXELS + " pixels");
        }
    }

    private static int[] jpegDimensions(byte[] b) {
        int offset = 2; // skip SOI
        while (offset + 8 < b.length) {
            if ((b[offset] & 0xFF) != 0xFF) {
                offset++;
                continue;
            }
            int marker = b[offset + 1] & 0xFF;
            if (marker == 0xD8 || marker == 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
                offset += 2;
                continue;
            }
            if (marker == 0xD9 || marker == 0xDA) {
                return null; // end of header / start of scan without a SOF
            }
            int segmentLength = ((b[offset + 2] & 0xFF) << 8) | (b[offset + 3] & 0xFF);
            if (segmentLength < 2) {
                return null;
            }
            boolean sof = marker >= 0xC0 && marker <= 0xCF
                    && marker != 0xC4 && marker != 0xC8 && marker != 0xCC;
            if (sof && offset + 8 < b.length) {
                int height = ((b[offset + 5] & 0xFF) << 8) | (b[offset + 6] & 0xFF);
                int width = ((b[offset + 7] & 0xFF) << 8) | (b[offset + 8] & 0xFF);
                return new int[] { width, height };
            }
            offset += 2 + segmentLength;
        }
        return null;
    }

    private static int[] pngDimensions(byte[] b) {
        if (b.length < 24
                || b[12] != 'I' || b[13] != 'H' || b[14] != 'D' || b[15] != 'R') {
            return null;
        }
        int width = ((b[16] & 0xFF) << 24) | ((b[17] & 0xFF) << 16)
                | ((b[18] & 0xFF) << 8) | (b[19] & 0xFF);
        int height = ((b[20] & 0xFF) << 24) | ((b[21] & 0xFF) << 16)
                | ((b[22] & 0xFF) << 8) | (b[23] & 0xFF);
        return new int[] { width, height };
    }

    private static int[] webpDimensions(byte[] b) {
        int offset = 12;
        while (offset + 8 <= b.length) {
            String fourCc = new String(b, offset, 4, StandardCharsets.US_ASCII);
            long chunkSize = unsignedLe32(b, offset + 4);
            int data = offset + 8;
            if (data + chunkSize > b.length) {
                return null;
            }
            switch (fourCc) {
                case "VP8X" -> {
                    if (chunkSize < 10) {
                        return null;
                    }
                    int width = 1 + le24(b, data + 4);
                    int height = 1 + le24(b, data + 7);
                    return new int[] { width, height };
                }
                case "VP8 " -> {
                    if (chunkSize < 10) {
                        return null;
                    }
                    int width = (((b[data + 6] & 0xFF) | ((b[data + 7] & 0xFF) << 8)) & 0x3FFF);
                    int height = (((b[data + 8] & 0xFF) | ((b[data + 9] & 0xFF) << 8)) & 0x3FFF);
                    return new int[] { width, height };
                }
                case "VP8L" -> {
                    if (chunkSize < 5) {
                        return null;
                    }
                    int b1 = b[data + 1] & 0xFF;
                    int b2 = b[data + 2] & 0xFF;
                    int b3 = b[data + 3] & 0xFF;
                    int b4 = b[data + 4] & 0xFF;
                    int width = 1 + ((b1 | (b2 << 8)) & 0x3FFF);
                    int height = 1 + (((b2 >> 6) | (b3 << 2) | (b4 << 10)) & 0x3FFF);
                    return new int[] { width, height };
                }
                default -> offset = (int) (data + chunkSize + (chunkSize & 1L));
            }
        }
        return null;
    }

    private static long unsignedLe32(byte[] b, int offset) {
        return (b[offset] & 0xFFL)
                | ((b[offset + 1] & 0xFFL) << 8)
                | ((b[offset + 2] & 0xFFL) << 16)
                | ((b[offset + 3] & 0xFFL) << 24);
    }

    private static int le24(byte[] b, int offset) {
        return (b[offset] & 0xFF) | ((b[offset + 1] & 0xFF) << 8) | ((b[offset + 2] & 0xFF) << 16);
    }

    private static void writeLe32(byte[] b, int offset, int value) {
        b[offset] = (byte) value;
        b[offset + 1] = (byte) (value >>> 8);
        b[offset + 2] = (byte) (value >>> 16);
        b[offset + 3] = (byte) (value >>> 24);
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
