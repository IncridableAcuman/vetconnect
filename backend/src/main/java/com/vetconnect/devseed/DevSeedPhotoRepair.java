package com.vetconnect.devseed;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Development-only repair for seeded livestock photos.
 *
 * <p>The development storage root is usually a temporary directory. When it is
 * cleared between runs, the {@code livestock_listing_photos} rows remain in the
 * database and their public URLs start returning 404. This helper regenerates the
 * missing binaries for <em>seed listings only</em>, using the same deterministic
 * PNG fixture generator and the same path-traversal constraints as the real
 * storage adapter. Existing files are never overwritten, database rows are never
 * deleted, and photos of listings the seeder did not create are left untouched.</p>
 */
@Component
class DevSeedPhotoRepair {

    private static final Logger log = LoggerFactory.getLogger(DevSeedPhotoRepair.class);

    private final Path root;
    private final JdbcTemplate jdbcTemplate;
    private final LivestockPhotoStoragePort storage;

    DevSeedPhotoRepair(
            @Value("${livestock.storage-root:${java.io.tmpdir}/vetconnect-livestock-photos}")
            String root,
            JdbcTemplate jdbcTemplate,
            LivestockPhotoStoragePort storage
    ) {
        this.root = Paths.get(root).toAbsolutePath().normalize();
        this.jdbcTemplate = jdbcTemplate;
        this.storage = storage;
    }

    /**
     * Restores any missing file for a seeded listing's photos.
     *
     * @return number of files regenerated (0 when everything is already present)
     */
    int repair(UUID listingId, String seedKey) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "select storage_key, content_type from livestock_listing_photos "
                        + "where listing_id = ? order by display_order",
                listingId
        );
        int restored = 0;
        int index = 0;
        for (Map<String, Object> row : rows) {
            String storageKey = (String) row.get("storage_key");
            String contentType = (String) row.get("content_type");
            index++;
            if (storage.load(storageKey).isPresent()) {
                continue;
            }
            // Only PNG fixtures are generated; never mislabel bytes as another type.
            if (!"image/png".equals(contentType) || !storageKey.endsWith(".png")) {
                log.warn("Skipping photo repair for non-PNG seed fixture: {}", storageKey);
                continue;
            }
            byte[] content = DevSeedImages.png(seedKey.hashCode() * 31 + index);
            write(storageKey, content);
            jdbcTemplate.update(
                    "update livestock_listing_photos set size_bytes = ? "
                            + "where listing_id = ? and storage_key = ?",
                    content.length, listingId, storageKey
            );
            restored++;
        }
        return restored;
    }

    private void write(String storageKey, byte[] content) {
        String normalizedKey = storageKey.replace('\\', '/');
        Path target = root.resolve(normalizedKey).normalize();
        if (!target.startsWith(root) || target.equals(root)) {
            throw new SecurityException("Path traversal detected in seed photo key");
        }
        Path tmp = null;
        try {
            Files.createDirectories(target.getParent());
            tmp = Files.createTempFile(target.getParent(), "seed-photo-", ".tmp");
            Files.write(tmp, content);
            Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to restore seeded livestock photo", ex);
        }
    }
}
