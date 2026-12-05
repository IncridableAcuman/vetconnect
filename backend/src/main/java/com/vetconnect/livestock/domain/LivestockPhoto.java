package com.vetconnect.livestock.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Photo attached to a {@link LivestockListing}. Stored binary lives in a
 * {@code LivestockPhotoStoragePort}; only metadata + a server-generated
 * {@code storageKey} are persisted. Original client filenames are never trusted
 * or stored. Ordered; at most {@link #MAX_PHOTOS_PER_LISTING} per listing; one
 * primary. Child of the listing aggregate (no independent lifecycle).
 */
@Entity
@Table(name = "livestock_listing_photos")
public class LivestockPhoto {

    public static final int MAX_PHOTOS_PER_LISTING = 5;
    public static final long MAX_PHOTO_BYTES = 5L * 1024 * 1024; // 5 MB
    public static final Set<String> ALLOWED_CONTENT_TYPES =
            Set.of("image/jpeg", "image/png", "image/webp");

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "listing_id", nullable = false, updatable = false)
    private UUID listingId;

    @Column(name = "storage_key", nullable = false, updatable = false, length = 255)
    private String storageKey;

    @Column(name = "content_type", nullable = false, length = 64)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @Column(name = "is_primary", nullable = false)
    private boolean primary;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected LivestockPhoto() {
    }

    public LivestockPhoto(
            UUID id,
            UUID listingId,
            String storageKey,
            String contentType,
            long sizeBytes,
            int displayOrder,
            boolean primary,
            Instant createdAt
    ) {
        this.id = Objects.requireNonNull(id, "id");
        this.listingId = Objects.requireNonNull(listingId, "listingId");
        if (storageKey == null || storageKey.isBlank()) {
            throw LivestockErrors.invalidPhoto("storageKey is required");
        }
        this.storageKey = storageKey;
        String normalizedContentType =
                contentType == null ? null : contentType.toLowerCase(Locale.ROOT);
        if (normalizedContentType == null
                || !ALLOWED_CONTENT_TYPES.contains(normalizedContentType)) {
            throw LivestockErrors.unsupportedPhotoType();
        }
        this.contentType = normalizedContentType;
        if (sizeBytes <= 0 || sizeBytes > MAX_PHOTO_BYTES) {
            throw LivestockErrors.photoTooLarge(MAX_PHOTO_BYTES);
        }
        this.sizeBytes = sizeBytes;
        this.displayOrder = Math.max(displayOrder, 0);
        this.primary = primary;
        this.createdAt = createdAt == null ? Instant.now() : createdAt;
    }

    public void markPrimary() {
        this.primary = true;
    }

    public void clearPrimary() {
        this.primary = false;
    }

    public void setDisplayOrder(int displayOrder) {
        this.displayOrder = Math.max(displayOrder, 0);
    }

    public UUID getId() {
        return id;
    }

    public UUID getListingId() {
        return listingId;
    }

    public String getStorageKey() {
        return storageKey;
    }

    public String getContentType() {
        return contentType;
    }

    public long getSizeBytes() {
        return sizeBytes;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }

    public boolean isPrimary() {
        return primary;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
