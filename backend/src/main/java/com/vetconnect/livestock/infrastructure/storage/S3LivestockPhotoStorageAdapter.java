package com.vetconnect.livestock.infrastructure.storage;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import com.vetconnect.livestock.domain.LivestockErrors;
import com.vetconnect.livestock.domain.LivestockPhoto;
import java.io.IOException;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/**
 * S3-compatible {@link LivestockPhotoStoragePort} used for production
 * deployments (Neon Object Storage on Render). Keys stay server-generated and
 * opaque; the bucket is private and bytes are served only through authorized
 * application endpoints.
 *
 * <p>Storage failures on write surface as {@link IllegalStateException}; read
 * and delete failures are logged and degrade gracefully (missing photo /
 * best-effort delete) exactly like the local adapter.</p>
 */
@Component
@ConditionalOnProperty(prefix = "livestock.storage", name = "type", havingValue = "s3")
public class S3LivestockPhotoStorageAdapter implements LivestockPhotoStoragePort {

    private static final Logger log = LoggerFactory.getLogger(S3LivestockPhotoStorageAdapter.class);
    private static final String KEY_PREFIX = "livestock/";

    private final S3Client s3Client;
    private final String bucket;

    public S3LivestockPhotoStorageAdapter(
            S3Client s3Client,
            @Value("${livestock.storage.s3.bucket:}") String bucket
    ) {
        if (bucket == null || bucket.isBlank()) {
            throw new IllegalStateException(
                    "livestock.storage.s3.bucket (S3_BUCKET) must be set when livestock.storage.type=s3");
        }
        this.s3Client = Objects.requireNonNull(s3Client, "s3Client");
        this.bucket = bucket.trim();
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
        String key = KEY_PREFIX + listingId + "/" + UUID.randomUUID() + extensionFor(normalizedType);
        try {
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(bucket)
                            .key(key)
                            .contentType(normalizedType)
                            .build(),
                    RequestBody.fromBytes(content));
            return key;
        } catch (SdkException ex) {
            throw new IllegalStateException("Failed to store livestock photo", ex);
        }
    }

    @Override
    public Optional<StoredPhoto> load(String storageKey) {
        if (!isValidKey(storageKey)) {
            return Optional.empty();
        }
        try {
            try (var response = s3Client.getObject(
                    GetObjectRequest.builder().bucket(bucket).key(storageKey).build())) {
                byte[] content = response.readAllBytes();
                GetObjectResponse metadata = response.response();
                String contentType = metadata.contentType() == null
                        ? "application/octet-stream"
                        : metadata.contentType();
                return Optional.of(new StoredPhoto(contentType, content));
            }
        } catch (NoSuchKeyException ex) {
            return Optional.empty();
        } catch (SdkException | IOException ex) {
            log.warn("Failed to read stored livestock photo: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void delete(String storageKey) {
        if (!isValidKey(storageKey)) {
            return;
        }
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(storageKey).build());
        } catch (SdkException ex) {
            // Best-effort: the database row is already gone. Never fail the request.
            log.warn("Failed to delete stored livestock photo: {}", ex.getMessage());
        }
    }

    /** Only accept keys this adapter could have generated. */
    private static boolean isValidKey(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return false;
        }
        String normalized = storageKey.replace('\\', '/');
        return normalized.startsWith(KEY_PREFIX) && !normalized.contains("..");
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
}
