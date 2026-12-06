package com.vetconnect.livestock.infrastructure.storage;

import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Reconciles the photo storage directory against {@code livestock_listing_photos}.
 *
 * <p>Safety rules: only files inside the configured root are considered; files
 * referenced by a valid photo row are never deleted; files younger than the
 * configurable grace period are skipped so an in-flight upload cannot be swept;
 * symlinks are not followed by {@link Files#walk} and only regular files are
 * removed. Failures are logged and never propagate to application startup.</p>
 */
@Component
@ConditionalOnProperty(prefix = "livestock.cleanup", name = "enabled", havingValue = "true", matchIfMissing = false)
public class LivestockPhotoOrphanCleanup {

    private static final Logger log = LoggerFactory.getLogger(LivestockPhotoOrphanCleanup.class);

    private final Path root;
    private final LivestockPhotoRepository photoRepository;
    private final Duration minAge;

    public LivestockPhotoOrphanCleanup(
            @Value("${livestock.storage-root:${java.io.tmpdir}/vetconnect-livestock-photos}") String root,
            LivestockPhotoRepository photoRepository,
            @Value("${livestock.cleanup.min-age:PT1H}") Duration minAge
    ) {
        this.root = Paths.get(root).toAbsolutePath().normalize();
        this.photoRepository = photoRepository;
        this.minAge = minAge;
    }

    @Scheduled(fixedDelayString = "${livestock.cleanup.interval:PT6H}", initialDelayString = "${livestock.cleanup.initial-delay:PT10M}")
    public void cleanup() {
        if (!Files.isDirectory(root)) {
            log.info("orphan cleanup skipped: storage root does not exist");
            return;
        }
        Instant cutoff = Instant.now().minus(minAge);
        Set<String> referenced = new HashSet<>(photoRepository.findAllStorageKeys());
        AtomicInteger deleted = new AtomicInteger();
        AtomicInteger retained = new AtomicInteger();
        AtomicInteger failed = new AtomicInteger();
        try (Stream<Path> walk = Files.walk(root)) {
            walk.filter(Files::isRegularFile).forEach(path -> {
                Path normalized = path.toAbsolutePath().normalize();
                if (!normalized.startsWith(root) || normalized.equals(root)) {
                    return;
                }
                try {
                    if (Files.getLastModifiedTime(normalized).toInstant().isAfter(cutoff)) {
                        retained.incrementAndGet();
                        return;
                    }
                    String key = root.relativize(normalized).toString().replace('\\', '/');
                    if (referenced.contains(key)) {
                        retained.incrementAndGet();
                        return;
                    }
                    if (Files.deleteIfExists(normalized)) {
                        deleted.incrementAndGet();
                        log.debug("orphan cleanup: removed {}", key);
                    }
                } catch (IOException ex) {
                    failed.incrementAndGet();
                    log.warn("orphan cleanup: failed to process {}: {}",
                            normalized.getFileName(), ex.getMessage());
                }
            });
        } catch (IOException | java.io.UncheckedIOException ex) {
            log.warn("orphan cleanup: storage walk failed: {}", ex.getMessage());
        }
        log.info("orphan cleanup completed: deleted={}, retained={}, failed={}",
                deleted.get(), retained.get(), failed.get());
    }
}
