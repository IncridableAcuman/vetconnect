package com.vetconnect.livestock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import net.coobird.thumbnailator.Thumbnails;
import org.junit.jupiter.api.Test;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;

class LivestockPhotoContentValidatorTest {

    private static byte[] createValidJpeg() throws Exception {
        BufferedImage img = new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    private static byte[] createValidPng() throws Exception {
        BufferedImage img = new BufferedImage(10, 10, BufferedImage.TYPE_INT_ARGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    // Minimal structurally consistent WebP (VP8 keyframe, 1x4): RIFF size 32,
    // VP8 chunk payload 20 bytes.
    private static final byte[] VALID_WEBP = new byte[] {
        'R', 'I', 'F', 'F', 0x20, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P',
        'V', 'P', '8', ' ', 0x14, 0x00, 0x00, 0x00, 0x30, 0x01, 0x00,
        (byte) 0x9d, 0x01, 0x2a, 0x01, 0x00, 0x04, 0x00, 0x00, 0x2e, 0x2c,
        0x02, 0x3c, (byte) 0x82, 0x03, (byte) 0xc4, (byte) 0x82, 0x0e
    };

    @Test
    void detectsRealTypeFromSignatureNotClientMime() throws Exception {
        assertThat(LivestockPhotoContentValidator.validateAndSanitize("image/png", createValidPng()).contentType()).isEqualTo("image/png");
        assertThat(LivestockPhotoContentValidator.validateAndSanitize(null, createValidJpeg()).contentType()).isEqualTo("image/jpeg");
        // WebP: validated but not re-encoded (no WebP writer in test env)
        assertThat(LivestockPhotoContentValidator.validateAndSanitize("image/webp", VALID_WEBP).contentType()).isEqualTo("image/webp");
    }

    @Test
    void rejectsSpoofedMimeAndUnsupportedContent() throws Exception {
        byte[] validJpeg = createValidJpeg();
        byte[] validPng = createValidPng();

        // client claims png but bytes are jpeg
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/png", validJpeg))
                .isInstanceOf(BusinessException.class);
        // not an image at all
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/png", new byte[] {1, 2, 3, 4}))
                .isInstanceOf(BusinessException.class);
        // svg rejected
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/svg+xml",
                "<svg></svg>".getBytes())).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsOversizedAndEmpty() throws Exception {
        byte[] huge = new byte[(int) (5L * 1024 * 1024 + 1)];
        // Make it look like a JPEG signature
        huge[0] = (byte) 0xFF; huge[1] = (byte) 0xD8; huge[2] = (byte) 0xFF;
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/jpeg", huge))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/png", new byte[0]))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void sanitizedPhotoIsReEncodedAndValid() throws Exception {
        byte[] validJpeg = createValidJpeg();
        LivestockPhotoContentValidator.ValidatedPhoto validated = LivestockPhotoContentValidator.validateAndSanitize("image/jpeg", validJpeg);
        assertThat(validated.content()).isNotNull();
        assertThat(validated.content().length).isGreaterThan(0);
        assertThat(validated.contentType()).isEqualTo("image/jpeg");
        // Verify the sanitized content is still a valid JPEG
        assertThat(LivestockPhotoContentValidator.detectType(validated.content())).isEqualTo("image/jpeg");
    }

    @Test
    void sanitizedPhotoPreservesValidType() throws Exception {
        byte[] validPng = createValidPng();
        LivestockPhotoContentValidator.ValidatedPhoto validated = LivestockPhotoContentValidator.validateAndSanitize("image/png", validPng);
        assertThat(validated.contentType()).isEqualTo("image/png");
        assertThat(validated.content().length).isGreaterThan(0);
        assertThat(LivestockPhotoContentValidator.detectType(validated.content())).isEqualTo("image/png");
    }

    @Test
    void sanitizedWebpWithoutMetadataIsUnchanged() {
        LivestockPhotoContentValidator.ValidatedPhoto validated = LivestockPhotoContentValidator.validateAndSanitize("image/webp", VALID_WEBP);
        assertThat(validated.contentType()).isEqualTo("image/webp");
        assertThat(validated.content()).isEqualTo(VALID_WEBP);
        assertThat(LivestockPhotoContentValidator.detectType(validated.content())).isEqualTo("image/webp");
    }

    @Test
    void webpExifAndXmpChunksAreStripped() {
        byte[] withMetadata = webpWithExifAndXmp();
        assertThat(new String(withMetadata, StandardCharsets.ISO_8859_1)).contains("EXIF").contains("XMP ");

        LivestockPhotoContentValidator.ValidatedPhoto validated =
                LivestockPhotoContentValidator.validateAndSanitize("image/webp", withMetadata);

        String sanitized = new String(validated.content(), StandardCharsets.ISO_8859_1);
        assertThat(sanitized).doesNotContain("EXIF").doesNotContain("XMP ");
        // VP8X flags byte (first payload byte) must no longer advertise EXIF/XMP.
        assertThat(validated.content()[20] & 0x0C).isZero();
        // RIFF size must describe the rebuilt container exactly.
        assertThat(validated.content().length).isEqualTo(8 + le32(validated.content(), 4));
        assertThat(LivestockPhotoContentValidator.detectType(validated.content())).isEqualTo("image/webp");
    }

    @Test
    void rejectsPngThatExceedsThePixelLimit() {
        byte[] bomb = pngHeader(6000, 6000);
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/png", bomb))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("dimensions");
    }

    @Test
    void rejectsPngThatExceedsTheSideLimit() {
        byte[] wide = pngHeader(9000, 10);
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/png", wide))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("dimensions");
    }

    @Test
    void rejectsJpegThatExceedsTheSideLimit() throws Exception {
        BufferedImage img = new BufferedImage(8200, 10, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndSanitize("image/jpeg", out.toByteArray()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("dimensions");
    }

    /** Minimal PNG signature + IHDR (no image data): dimensions are read before decoding. */
    private static byte[] pngHeader(int width, int height) {
        byte[] png = new byte[33];
        byte[] signature = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A };
        System.arraycopy(signature, 0, png, 0, signature.length);
        png[11] = 13; // IHDR length
        png[12] = 'I'; png[13] = 'H'; png[14] = 'D'; png[15] = 'R';
        png[16] = (byte) (width >>> 24); png[17] = (byte) (width >>> 16);
        png[18] = (byte) (width >>> 8); png[19] = (byte) width;
        png[20] = (byte) (height >>> 24); png[21] = (byte) (height >>> 16);
        png[22] = (byte) (height >>> 8); png[23] = (byte) height;
        png[24] = 8; // bit depth
        png[25] = 6; // RGBA
        return png;
    }

    /** RIFF/WebP with a VP8X chunk advertising EXIF+XMP, both metadata chunks, and the VP8 payload. */
    private static byte[] webpWithExifAndXmp() {
        ByteArrayOutputStream chunks = new ByteArrayOutputStream();
        byte[] vp8x = { 'V', 'P', '8', 'X', 10, 0, 0, 0, 0x0C, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
        chunks.writeBytes(vp8x);
        byte[] exifPayload = "Exif\0\0GPS".getBytes(StandardCharsets.ISO_8859_1);
        writeChunk(chunks, "EXIF", exifPayload);
        byte[] xmpPayload = "<x:xmpmeta/>".getBytes(StandardCharsets.ISO_8859_1);
        writeChunk(chunks, "XMP ", xmpPayload);
        // Reuse the valid VP8 chunk (including its 8-byte chunk header) from VALID_WEBP.
        chunks.write(VALID_WEBP, 12, VALID_WEBP.length - 12);

        byte[] chunkBytes = chunks.toByteArray();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes("RIFF".getBytes(StandardCharsets.US_ASCII));
        int riffSize = 4 + chunkBytes.length;
        out.writeBytes(new byte[] {
                (byte) riffSize, (byte) (riffSize >>> 8), (byte) (riffSize >>> 16), (byte) (riffSize >>> 24)
        });
        out.writeBytes("WEBP".getBytes(StandardCharsets.US_ASCII));
        out.writeBytes(chunkBytes);
        return out.toByteArray();
    }

    private static void writeChunk(ByteArrayOutputStream out, String fourCc, byte[] payload) {
        out.writeBytes(fourCc.getBytes(StandardCharsets.US_ASCII));
        int size = payload.length;
        out.writeBytes(new byte[] { (byte) size, (byte) (size >>> 8), (byte) (size >>> 16), (byte) (size >>> 24) });
        out.writeBytes(payload);
        if ((size & 1) == 1) {
            out.write(0);
        }
    }

    private static int le32(byte[] b, int offset) {
        return (b[offset] & 0xFF) | ((b[offset + 1] & 0xFF) << 8)
                | ((b[offset + 2] & 0xFF) << 16) | ((b[offset + 3] & 0xFF) << 24);
    }
}