package com.vetconnect.devseed;

import java.awt.Color;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Random;
import javax.imageio.ImageIO;

/**
 * Deterministic PNG fixture generator for development livestock photos.
 *
 * <p>Produces real, decodable images so the existing MIME-signature validation,
 * 5 MB size limit and storage adapter all behave exactly as they do for a user
 * upload. No text or third-party assets are used (headless-safe).</p>
 */
final class DevSeedImages {

    private static final int WIDTH = 960;
    private static final int HEIGHT = 640;

    private DevSeedImages() {
    }

    static byte[] png(int seed) {
        BufferedImage image = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

            // Sky: warm late-afternoon gradient, varied per listing.
            Color skyTop = new Color(120 + seed % 40, 170 + seed % 30, 215);
            Color skyBottom = new Color(236, 226, 190);
            g.setPaint(new GradientPaint(0, 0, skyTop, 0, HEIGHT * 0.62f, skyBottom));
            g.fillRect(0, 0, WIDTH, HEIGHT);

            // Sun / haze.
            g.setColor(new Color(255, 238, 190, 170));
            g.fillOval(WIDTH - 260 - (seed % 60), 70, 130, 130);

            // Distant hills.
            g.setColor(new Color(150, 176, 132));
            g.fillOval(-160, HEIGHT / 2 - 40, 620, 260);
            g.setColor(new Color(132, 162, 118));
            g.fillOval(WIDTH / 2 - 120, HEIGHT / 2 - 70, 760, 300);

            // Ground.
            Color grassNear = new Color(92, 128, 74);
            Color grassFar = new Color(128, 158, 96);
            g.setPaint(new GradientPaint(0, HEIGHT * 0.55f, grassFar, 0, HEIGHT, grassNear));
            g.fillRect(0, (int) (HEIGHT * 0.55), WIDTH, HEIGHT);

            // Fence posts for a farm feel.
            g.setColor(new Color(112, 84, 60));
            for (int x = 40; x < WIDTH; x += 120) {
                g.fillRect(x, HEIGHT - 150, 12, 110);
            }
            g.fillRect(0, HEIGHT - 130, WIDTH, 8);
            g.fillRect(0, HEIGHT - 95, WIDTH, 8);

            // A simple animal silhouette-ish shape, shifted per seed.
            Random random = new Random(seed);
            int baseX = 120 + random.nextInt(Math.max(1, WIDTH - 420));
            int baseY = HEIGHT - 250;
            Color coat = new Color(70 + random.nextInt(60), 52 + random.nextInt(40), 36 + random.nextInt(30));
            g.setColor(coat);
            g.fillRoundRect(baseX, baseY, 260, 110, 40, 40);
            g.fillRoundRect(baseX + 200, baseY - 45, 90, 78, 30, 30);
            g.fillRect(baseX + 30, baseY + 95, 22, 95);
            g.fillRect(baseX + 90, baseY + 95, 22, 95);
            g.fillRect(baseX + 170, baseY + 95, 22, 95);
            g.fillRect(baseX + 215, baseY + 95, 22, 95);
            g.setColor(new Color(38, 28, 20));
            g.fillRect(baseX + 232, baseY - 58, 14, 10);
            g.fillRect(baseX + 274, baseY - 58, 14, 10);

            // Soft vignette.
            g.setColor(new Color(0, 0, 0, 26));
            g.fillRect(0, 0, WIDTH, 30);
            g.fillRect(0, HEIGHT - 30, WIDTH, 30);
        } finally {
            g.dispose();
        }

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(image, "png", out)) {
                throw new IllegalStateException("PNG writer is unavailable in this JVM");
            }
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to generate development photo fixture", ex);
        }
    }
}
