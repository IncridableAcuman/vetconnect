package com.vetconnect.livestock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import org.junit.jupiter.api.Test;

class LivestockPhotoContentValidatorTest {

    private static final byte[] PNG = new byte[] {
        (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0
    };
    private static final byte[] JPEG = new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00 };
    private static final byte[] WEBP = new byte[] { 'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P' };

    @Test
    void detectsRealTypeFromSignatureNotClientMime() {
        assertThat(LivestockPhotoContentValidator.validateAndDetectType("image/png", PNG)).isEqualTo("image/png");
        assertThat(LivestockPhotoContentValidator.validateAndDetectType(null, JPEG)).isEqualTo("image/jpeg");
        assertThat(LivestockPhotoContentValidator.validateAndDetectType("image/webp", WEBP)).isEqualTo("image/webp");
    }

    @Test
    void rejectsSpoofedMimeAndUnsupportedContent() {
        // client claims png but bytes are jpeg
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndDetectType("image/png", JPEG))
                .isInstanceOf(BusinessException.class);
        // not an image at all
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndDetectType("image/png", new byte[] {1, 2, 3, 4}))
                .isInstanceOf(BusinessException.class);
        // svg rejected
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndDetectType("image/svg+xml",
                "<svg></svg>".getBytes())).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsOversizedAndEmpty() {
        byte[] huge = new byte[(int) (5L * 1024 * 1024 + 1)];
        huge[0] = (byte) 0xFF; huge[1] = (byte) 0xD8; huge[2] = (byte) 0xFF;
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndDetectType("image/jpeg", huge))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> LivestockPhotoContentValidator.validateAndDetectType("image/png", new byte[0]))
                .isInstanceOf(BusinessException.class);
    }
}
