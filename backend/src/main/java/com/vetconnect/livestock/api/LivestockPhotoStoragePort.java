package com.vetconnect.livestock.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Storage port for livestock listing photos. Local-filesystem MVP adapter; no
 * cloud provider dependency. Original client filenames are never trusted;
 * storage keys are server-generated and never exposed publicly; path traversal
 * is prevented.
 */
public interface LivestockPhotoStoragePort {

    /** Stores bytes, returns a server-generated opaque storage key. */
    String store(UUID listingId, String contentType, byte[] content);

    /** Loads stored bytes + content type; empty if missing. */
    Optional<StoredPhoto> load(String storageKey);

    /** Deletes stored bytes; no-op if missing. */
    void delete(String storageKey);

    /** A stored photo's bytes + content type. */
    record StoredPhoto(String contentType, byte[] content) {
    }
}
