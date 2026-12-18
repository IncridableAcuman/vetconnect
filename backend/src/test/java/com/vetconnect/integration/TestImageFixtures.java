package com.vetconnect.integration;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import javax.imageio.ImageIO;

/**
 * Generates real, decodable image bytes for integration tests. Uploads are
 * re-encoded (metadata stripping) before storage, so a bare file signature is
 * no longer a valid fixture.
 */
final class TestImageFixtures {

    private TestImageFixtures() {
    }

    static byte[] png(int width, int height) {
        try {
            BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to generate test PNG", ex);
        }
    }
}
