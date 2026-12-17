package com.vetconnect.livestock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import net.coobird.thumbnailator.Thumbnails;
import org.junit.jupiter.api.Test;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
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

    // Minimal valid WebP bytes (1x1 transparent pixel)
    private static final byte[] VALID_WEBP = new byte[] {
        'R', 'I', 'F', 'F', 0x26, 0x00, 0x00, 0x00, 'W', 'E', 'B', 'P',
        'V', 'P', '8', ' ', 0x1a, 0x00, 0x00, 0x00, 0x30, 0x01, 0x00,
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
    void sanitizedWebpPassesThroughWithoutReEncode() {
        LivestockPhotoContentValidator.ValidatedPhoto validated = LivestockPhotoContentValidator.validateAndSanitize("image/webp", VALID_WEBP);
        assertThat(validated.contentType()).isEqualTo("image/webp");
        assertThat(validated.content().length).isGreaterThan(0);
        // WebP content should be unchanged (passed through)
        assertThat(validated.content()).isEqualTo(VALID_WEBP);
        assertThat(LivestockPhotoContentValidator.detectType(validated.content())).isEqualTo("image/webp");
    }
}