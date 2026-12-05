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
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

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
        Instant cutoff = Instant.now().minus(minAge);
        Set<String> referenced = new HashSet<>(photoRepository.findAllStorageKeys());
        int deleted = 0;
        int skipped = 0;
        try (Stream<Path> walk = Files.walk(root)) {
            walk.filter(Files::isRegularFile).forEach(path -> {
                Path normalized = path.toAbsolutePath().normalize();
                if (!normalized.startsWith(root)) {
                    return;
                }
                try {
                    if (Files.getLastModifiedTime(normalized).toInstant().isAfter(cutoff)) {
                        return;
                    }
                    String key = root.relativize(normalized).toString().replace('\\', '/');
                    if (referenced.contains(key)) {
                        return;
                    }
                    Files.deleteIfExists(normalized);
                } catch (IOException ex) {
                    log.warn("orphan cleanup: failed to process {}", normalized.getFileName());
                }
            });
        } catch (IOException ex) {
            log.warn("orphan cleanup: walk failed");
        }
        log.info("orphan cleanup completed: deleted={}, skipped-referenced={}", deleted, skipped);
    }
}
