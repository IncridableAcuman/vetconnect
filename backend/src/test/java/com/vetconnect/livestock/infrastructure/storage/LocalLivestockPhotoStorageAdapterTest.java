package com.vetconnect.livestock.infrastructure.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort.StoredPhoto;
import com.vetconnect.shared.exception.BusinessException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalLivestockPhotoStorageAdapterTest {

    private static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00 };
    private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0 };
    private static final byte[] WEBP = { 'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P' };

    @TempDir
    Path root;

    @Test
    void storesAndLoadsJpegPngWebpWithGeneratedKeys() {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());
        UUID listing = UUID.randomUUID();

        String jpeg = adapter.store(listing, "image/jpeg", JPEG);
        String png = adapter.store(listing, "image/png", PNG);
        String webp = adapter.store(listing, "image/webp", WEBP);

        assertThat(Set.of(jpeg, png, webp)).hasSize(3);
        assertThat(jpeg).matches("livestock/" + listing + "/[0-9a-f-]{36}\\.jpg");
        assertThat(png).matches("livestock/" + listing + "/[0-9a-f-]{36}\\.png");
        assertThat(webp).matches("livestock/" + listing + "/[0-9a-f-]{36}\\.webp");

        assertThat(adapter.load(jpeg).orElseThrow())
                .satisfies(photo -> {
                    assertThat(photo.contentType()).isEqualTo("image/jpeg");
                    assertThat(photo.content()).isEqualTo(JPEG);
                });
        assertThat(adapter.load(png).orElseThrow().contentType()).isEqualTo("image/png");
        assertThat(adapter.load(webp).orElseThrow().contentType()).isEqualTo("image/webp");
    }

    @Test
    void contentTypesAreNormalizedIncludingParametersAndCase() {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());

        String key = adapter.store(UUID.randomUUID(), "IMAGE/PNG; charset=binary", PNG);

        assertThat(key).endsWith(".png");
        assertThat(adapter.load(key).orElseThrow().contentType()).isEqualTo("image/png");
    }

    @Test
    void rejectsUnsupportedTypeEmptyAndOversizedContent() {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());
        UUID listing = UUID.randomUUID();

        assertThatThrownBy(() -> adapter.store(listing, "image/gif", JPEG))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(listing, null, JPEG))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(listing, "image/png", new byte[0]))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(listing, "image/png", null))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(listing, "image/png", new byte[(int) (5L * 1024 * 1024 + 1)]))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(null, "image/png", PNG))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void preventsPathTraversalAndArbitraryFileAccess() {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());

        assertThatThrownBy(() -> adapter.load("../../etc/passwd"))
                .isInstanceOf(SecurityException.class);
        assertThatThrownBy(() -> adapter.load("/etc/passwd"))
                .isInstanceOf(SecurityException.class);
        assertThatThrownBy(() -> adapter.load("livestock/../../../etc/passwd"))
                .isInstanceOf(SecurityException.class);
        assertThatThrownBy(() -> adapter.delete("../outside"))
                .isInstanceOf(SecurityException.class);
        // The root directory itself is never a valid key.
        assertThatThrownBy(() -> adapter.load("."))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void missingFileReturnsEmptyAndDeleteIsNoOp() {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());

        assertThat(adapter.load("livestock/" + UUID.randomUUID() + "/missing.png")).isEmpty();
        assertThat(adapter.load(null)).isEmpty();
        assertThat(adapter.load(" ")).isEmpty();
        adapter.delete("livestock/" + UUID.randomUUID() + "/missing.png");
        adapter.delete(null);
    }

    @Test
    void deletesStoredFileButNotDirectories() throws Exception {
        LocalLivestockPhotoStorageAdapter adapter = new LocalLivestockPhotoStorageAdapter(root.toString());
        String key = adapter.store(UUID.randomUUID(), "image/png", PNG);
        Path directoryKey = root.resolve("livestock");

        adapter.delete(key);
        assertThat(adapter.load(key)).isEmpty();

        adapter.delete("livestock");
        assertThat(directoryKey).isDirectory();
    }

    @Test
    void surfacesFilesystemWriteFailures() throws Exception {
        Path notADirectory = root.resolve("file");
        Files.write(notADirectory, new byte[] { 1 });
        LocalLivestockPhotoStorageAdapter adapter =
                new LocalLivestockPhotoStorageAdapter(notADirectory.toString());

        assertThatThrownBy(() -> adapter.store(UUID.randomUUID(), "image/png", PNG))
                .isInstanceOf(UncheckedIOException.class);
    }
}
