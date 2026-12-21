package com.vetconnect.livestock.infrastructure.storage;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import com.vetconnect.livestock.domain.LivestockErrors;
import com.vetconnect.livestock.domain.LivestockPhoto;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Local-filesystem {@link LivestockPhotoStoragePort}. Server-generated UUID
 * storage keys; no client filenames; resolved paths are constrained inside the
 * configured root (path-traversal safe); no cloud/CDN. Stored bytes are served
 * only via authorized application endpoints, never exposed raw.
 *
 * <p>Defensive validation is repeated here (content type whitelist, non-empty
 * content, 5 MB limit) so the adapter can never persist unsupported or oversized
 * bytes even if called outside the photo service. The canonical user-facing
 * validation remains {@code LivestockPhotoContentValidator} (magic bytes).</p>
 *
 * <p>Filesystem failures on write are surfaced as {@link UncheckedIOException};
 * best-effort deletion failures are logged and left to the orphan sweeper, so a
 * stale binary is never silently forgotten.</p>
 */
@Component
@ConditionalOnProperty(prefix = "livestock.storage", name = "type", havingValue = "local", matchIfMissing = true)
public class LocalLivestockPhotoStorageAdapter implements LivestockPhotoStoragePort {

    private static final Logger log = LoggerFactory.getLogger(LocalLivestockPhotoStorageAdapter.class);
    private static final String KEY_PREFIX = "livestock/";

    private final Path root;

    public LocalLivestockPhotoStorageAdapter(
            @Value("${livestock.storage-root:${java.io.tmpdir}/vetconnect-livestock-photos}") String root
    ) {
        this.root = Paths.get(root).toAbsolutePath().normalize();
    }

    @Override
    public String store(UUID listingId, String contentType, byte[] content) {
        Objects.requireNonNull(listingId, "listingId");
        String normalizedType = normalizeContentType(contentType);
        if (content == null || content.length == 0) {
            throw LivestockErrors.invalidPhoto("Photo content is empty");
        }
        if (content.length > LivestockPhoto.MAX_PHOTO_BYTES) {
            throw LivestockErrors.photoTooLarge(LivestockPhoto.MAX_PHOTO_BYTES);
        }
        String extension = extensionFor(normalizedType);
        String key = KEY_PREFIX + listingId + "/" + UUID.randomUUID() + extension;
        Path target = resolveInsideRoot(key);
        Path tmp = null;
        try {
            Files.createDirectories(target.getParent());
            tmp = Files.createTempFile(target.getParent(), "upload-", ".tmp");
            Files.write(tmp, content);
            Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            return key;
        } catch (IOException ex) {
            deleteQuietly(tmp);
            throw new UncheckedIOException("Failed to store livestock photo", ex);
        }
    }

    @Override
    public Optional<StoredPhoto> load(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return Optional.empty();
        }
        Path path = resolveInsideRoot(storageKey);
        if (!Files.isRegularFile(path)) {
            return Optional.empty();
        }
        try {
            byte[] content = Files.readAllBytes(path);
            return Optional.of(new StoredPhoto(contentTypeFor(path), content));
        } catch (IOException ex) {
            log.warn("Failed to read stored livestock photo: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void delete(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        try {
            Path path = resolveInsideRoot(storageKey);
            if (Files.isRegularFile(path)) {
                Files.deleteIfExists(path);
            }
        } catch (IOException ex) {
            // Best-effort: the database row is already gone, so the orphan
            // sweeper reconciles the leftover binary. Never fail the request.
            log.warn("Failed to delete stored livestock photo; orphan cleanup will retry: {}",
                    ex.getMessage());
        }
    }

    /** Resolve key inside root; reject traversal and absolute escapes. */
    private Path resolveInsideRoot(String key) {
        String normalizedKey = key.replace('\\', '/');
        Path resolved = root.resolve(normalizedKey).normalize();
        if (!resolved.startsWith(root) || resolved.equals(root)) {
            throw new SecurityException("Path traversal detected");
        }
        return resolved;
    }

    private static String normalizeContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            throw LivestockErrors.unsupportedPhotoType();
        }
        String normalized = contentType.trim().toLowerCase(Locale.ROOT);
        int separator = normalized.indexOf(';');
        if (separator >= 0) {
            normalized = normalized.substring(0, separator).trim();
        }
        if (!LivestockPhoto.ALLOWED_CONTENT_TYPES.contains(normalized)) {
            throw LivestockErrors.unsupportedPhotoType();
        }
        return normalized;
    }

    private static String extensionFor(String contentType) {
        return switch (contentType) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            case "image/jpeg" -> ".jpg";
            default -> throw LivestockErrors.unsupportedPhotoType();
        };
    }

    private static String contentTypeFor(Path path) {
        String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".webp")) return "image/webp";
        return "image/jpeg";
    }

    private static void deleteQuietly(Path path) {
        if (path == null) {
            return;
        }
        try {
            Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // Temporary file cleanup is best-effort.
        }
    }
}
