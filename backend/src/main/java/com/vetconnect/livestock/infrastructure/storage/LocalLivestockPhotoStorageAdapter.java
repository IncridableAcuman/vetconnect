package com.vetconnect.livestock.infrastructure.storage;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Local-filesystem {@link LivestockPhotoStoragePort}. Server-generated UUID
 * storage keys; no client filenames; resolved paths are constrained inside the
 * configured root (path-traversal safe); no cloud/CDN. Stored bytes are served
 * only via authorized application endpoints, never exposed raw.
 */
@Component
public class LocalLivestockPhotoStorageAdapter implements LivestockPhotoStoragePort {

    private final Path root;

    public LocalLivestockPhotoStorageAdapter(
            @Value("${livestock.storage-root:${java.io.tmpdir}/vetconnect-livestock-photos}") String root
    ) {
        this.root = Paths.get(root).toAbsolutePath().normalize();
    }

    @Override
    public String store(UUID listingId, String contentType, byte[] content) {
        String extension = extensionFor(contentType);
        String key = "livestock/" + listingId + "/" + UUID.randomUUID() + extension;
        Path target = resolveInsideRoot(key);
        try {
            Files.createDirectories(target.getParent());
            Path tmp = Files.createTempFile(target.getParent(), "upload-", ".tmp");
            Files.write(tmp, content);
            Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            return key;
        } catch (IOException ex) {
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
            return Optional.empty();
        }
    }

    @Override
    public void delete(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        try {
            Files.deleteIfExists(resolveInsideRoot(storageKey));
        } catch (IOException ignored) {
            // best-effort; orphan sweeper reconciles (documented)
        }
    }

    /** Resolve key inside root; reject traversal. */
    private Path resolveInsideRoot(String key) {
        String normalizedKey = key.replace('\\', '/');
        Path resolved = root.resolve(normalizedKey).normalize();
        if (!resolved.startsWith(root)) {
            throw new SecurityException("Path traversal detected");
        }
        return resolved;
    }

    private static String extensionFor(String contentType) {
        return switch (contentType.toLowerCase(Locale.ROOT)) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> ".jpg";
        };
    }

    private static String contentTypeFor(Path path) {
        String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".webp")) return "image/webp";
        return "image/jpeg";
    }
}
