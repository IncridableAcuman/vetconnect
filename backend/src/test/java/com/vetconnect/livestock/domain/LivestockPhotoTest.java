package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LivestockPhotoTest {

    private static final UUID LISTING = UUID.randomUUID();

    @Test
    void acceptsSupportedMetadata() {
        LivestockPhoto photo = photo("image/png", 1024, 2, true);

        assertThat(photo.getListingId()).isEqualTo(LISTING);
        assertThat(photo.getContentType()).isEqualTo("image/png");
        assertThat(photo.getSizeBytes()).isEqualTo(1024);
        assertThat(photo.getDisplayOrder()).isEqualTo(2);
        assertThat(photo.isPrimary()).isTrue();
        assertThat(photo.getCreatedAt()).isNotNull();
    }

    @Test
    void rejectsMissingIdentityAndStorageKey() {
        assertThatThrownBy(() -> new LivestockPhoto(
                null, LISTING, "k", "image/png", 10, 0, false, Instant.now()))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new LivestockPhoto(
                UUID.randomUUID(), null, "k", "image/png", 10, 0, false, Instant.now()))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new LivestockPhoto(
                UUID.randomUUID(), LISTING, " ", "image/png", 10, 0, false, Instant.now()))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsUnsupportedContentType() {
        assertThatThrownBy(() -> photo("image/gif", 10, 0, false))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> photo(null, 10, 0, false))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsInvalidSize() {
        assertThatThrownBy(() -> photo("image/jpeg", 0, 0, false))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> photo("image/jpeg", LivestockPhoto.MAX_PHOTO_BYTES + 1, 0, false))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void primaryAndOrderingHelpersStayConsistent() {
        LivestockPhoto photo = photo("image/webp", 10, 0, false);

        photo.markPrimary();
        assertThat(photo.isPrimary()).isTrue();
        photo.clearPrimary();
        assertThat(photo.isPrimary()).isFalse();

        photo.setDisplayOrder(3);
        assertThat(photo.getDisplayOrder()).isEqualTo(3);
        photo.setDisplayOrder(-5);
        assertThat(photo.getDisplayOrder()).isZero();
    }

    @Test
    void normalizesContentTypeCase() {
        assertThat(photo("IMAGE/JPEG", 10, 0, false).getContentType()).isEqualTo("image/jpeg");
    }

    private static LivestockPhoto photo(String contentType, long size, int order, boolean primary) {
        return new LivestockPhoto(
                UUID.randomUUID(), LISTING, "livestock/" + LISTING + "/" + UUID.randomUUID() + ".png",
                contentType, size, order, primary, Instant.now());
    }
}
