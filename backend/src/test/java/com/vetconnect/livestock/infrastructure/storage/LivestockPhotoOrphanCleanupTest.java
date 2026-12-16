package com.vetconnect.livestock.infrastructure.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LivestockPhotoOrphanCleanupTest {

    @TempDir
    Path root;

    @TempDir
    Path outside;

    @Test
    void deletesOldOrphansRetainsReferencedAndRecentFiles() throws IOException {
        Path referenced = write("livestock/listing-a/referenced.png");
        Path oldOrphan = write("livestock/listing-a/orphan.png");
        Path recentOrphan = write("livestock/listing-b/recent.png");
        setLastModified(referenced, Instant.now().minus(Duration.ofDays(2)));
        setLastModified(oldOrphan, Instant.now().minus(Duration.ofDays(2)));

        LivestockPhotoOrphanCleanup cleanup = new LivestockPhotoOrphanCleanup(
                root.toString(),
                new FakePhotoRepository(Set.of("livestock/listing-a/referenced.png")),
                Duration.ofHours(1));

        cleanup.cleanup();

        assertThat(oldOrphan).doesNotExist();
        assertThat(referenced).exists();
        assertThat(recentOrphan).exists();
    }

    @Test
    void neverTouchesFilesOutsideConfiguredRoot() throws IOException {
        Path outsideFile = outside.resolve("keep.png");
        Files.write(outsideFile, new byte[] { 1 });
        setLastModified(outsideFile, Instant.now().minus(Duration.ofDays(30)));
        write("livestock/old-orphan.png");
        setLastModified(root.resolve("livestock/old-orphan.png"), Instant.now().minus(Duration.ofDays(30)));

        new LivestockPhotoOrphanCleanup(
                root.toString(), new FakePhotoRepository(Set.of()), Duration.ofHours(1)).cleanup();

        assertThat(outsideFile).exists();
    }

    @Test
    void missingStorageRootIsNonFatal() {
        LivestockPhotoOrphanCleanup cleanup = new LivestockPhotoOrphanCleanup(
                root.resolve("does-not-exist").toString(),
                new FakePhotoRepository(Set.of()),
                Duration.ofHours(1));

        assertThatCode(cleanup::cleanup).doesNotThrowAnyException();
    }

    private Path write(String key) throws IOException {
        Path path = root.resolve(key);
        Files.createDirectories(path.getParent());
        Files.write(path, new byte[] { 1, 2, 3 });
        return path;
    }

    private static void setLastModified(Path path, Instant instant) throws IOException {
        Files.setLastModifiedTime(path, FileTime.from(instant));
    }

    /** Minimal fake: only storage-key lookup is used by the sweeper. */
    private static final class FakePhotoRepository implements LivestockPhotoRepository {

        private final Set<String> storageKeys;

        private FakePhotoRepository(Set<String> storageKeys) {
            this.storageKeys = storageKeys;
        }

        @Override
        public Set<String> findAllStorageKeys() {
            return storageKeys;
        }

        @Override
        public LivestockPhoto save(LivestockPhoto photo) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Optional<LivestockPhoto> findById(UUID id) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<LivestockPhoto> findByListingId(UUID listingId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<LivestockPhoto> findByListingIds(java.util.Collection<UUID> listingIds) {
            throw new UnsupportedOperationException();
        }

        @Override
        public long countByListingId(UUID listingId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void delete(LivestockPhoto photo) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void deleteByListingId(UUID listingId) {
            throw new UnsupportedOperationException();
        }
    }
}
