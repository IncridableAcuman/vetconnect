package com.vetconnect.identity.infrastructure.delivery;

import com.vetconnect.identity.application.PasswordResetDelivery;
import com.vetconnect.identity.domain.User;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Development/test delivery: writes the reset link to a owner-only file in a
 * local outbox. Never enabled in production and never writes the token to the
 * application log - only the resulting file path is logged.
 */
public class FilePasswordResetDelivery implements PasswordResetDelivery {

    private static final Logger log = LoggerFactory.getLogger(FilePasswordResetDelivery.class);

    private final Path outboxDirectory;
    private final String frontendBaseUrl;

    public FilePasswordResetDelivery(Path outboxDirectory, String frontendBaseUrl) {
        this.outboxDirectory = outboxDirectory;
        this.frontendBaseUrl = trimTrailingSlash(frontendBaseUrl);
    }

    @Override
    public void deliver(User user, String rawToken) {
        Path file = outboxDirectory.resolve(
                "password-reset-" + user.getId() + "-" + Instant.now().toEpochMilli() + ".txt");
        String content = """
                email: %s
                reset-url: %s/reset-password?token=%s
                """.formatted(user.getEmail(), frontendBaseUrl, rawToken);
        try {
            Files.createDirectories(outboxDirectory);
            Files.createFile(
                    file,
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            Files.writeString(
                    file,
                    content,
                    StandardCharsets.UTF_8,
                    StandardOpenOption.TRUNCATE_EXISTING,
                    StandardOpenOption.WRITE);
            log.info("Password reset link written to development outbox file {}", file);
        } catch (IOException | UnsupportedOperationException ex) {
            // The token is intentionally absent from the log message.
            log.error("Could not write the password reset link to the development outbox", ex);
        }
    }

    private static String trimTrailingSlash(String value) {
        String trimmed = value == null ? "" : value.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }
}
