package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LivestockListingTest {

    private static final UUID OWNER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-04T10:00:00Z");

    @Test
    void newListingStartsPendingActiveNotPublic() {
        LivestockListing l = newListing();
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(l.getListingStatus()).isEqualTo(LivestockListingStatus.ACTIVE);
        assertThat(l.isPubliclyVisible()).isFalse();
        assertThat(l.isOwnerBlocked()).isFalse();
        assertThat(l.getDeletedAt()).isNull();
        assertThat(l.getOwnerUserId()).isEqualTo(OWNER);
    }

    @Test
    void onlyApprovedActiveUnblockedNonDeletedIsPublic() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);
        assertThat(l.isPubliclyVisible()).isTrue();

        l.changeListingStatus(LivestockListingStatus.SOLD);
        assertThat(l.isPubliclyVisible()).isFalse();
        l.changeListingStatus(LivestockListingStatus.ACTIVE);
        assertThat(l.isPubliclyVisible()).isTrue();

        l.markOwnerBlocked();
        assertThat(l.isPubliclyVisible()).isFalse();
        l.markOwnerUnblocked();
        assertThat(l.isPubliclyVisible()).isTrue();

        l.softDelete(NOW);
        assertThat(l.isPubliclyVisible()).isFalse();
    }

    @Test
    void approveRequiresPendingAndReviewerNotOwnerRecordsTimestamp() {
        LivestockListing l = newListing();
        assertThatThrownBy(() -> l.approve(OWNER, NOW)).isInstanceOf(BusinessException.class);
        l.approve(ADMIN, NOW);
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(l.getReviewedBy()).isEqualTo(ADMIN);
        assertThat(l.getReviewedAt()).isEqualTo(NOW);
        assertThatThrownBy(() -> l.approve(ADMIN, NOW)).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectRequiresMeaningfulReasonAndReviewerNotOwner() {
        for (String bad : new String[] {null, "", "  ", "no", " a "}) {
            LivestockListing l = newListing();
            assertThatThrownBy(() -> l.reject(ADMIN, bad, NOW)).isInstanceOf(BusinessException.class);
        }
        LivestockListing l = newListing();
        assertThatThrownBy(() -> l.reject(OWNER, "valid reason", NOW)).isInstanceOf(BusinessException.class);
        l.reject(ADMIN, "  not a real listing  ", NOW);
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(l.getRejectionReason()).isEqualTo("not a real listing");
        assertThat(l.getReviewedBy()).isEqualTo(ADMIN);
    }

    @Test
    void rejectedCanBeEditedAndResubmitted() {
        LivestockListing l = newListing();
        l.reject(ADMIN, "insufficient info", NOW);
        l.updateDetails(details("New title"));
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.REJECTED);
        l.resubmit();
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(l.getRejectionReason()).isNull();
    }

    @Test
    void sensitiveEditToApprovedReturnsPendingButStatusChangeDoesNot() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);

        l.changeListingStatus(LivestockListingStatus.SOLD);
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.APPROVED); // non-sensitive

        l.updateDetails(details("Renamed"));
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.PENDING); // sensitive
    }

    @Test
    void noopEditToApprovedKeepsApproval() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);
        l.updateDetails(baseDetails());
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.APPROVED);
    }

    @Test
    void photoChangeToApprovedReturnsPending() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);
        l.onPhotosChanged();
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void moderationFieldsAreNotOwnerEditable() {
        LivestockListing l = newListing();
        // updateDetails only accepts owner-editable content; no moderation inputs exist.
        l.updateDetails(baseDetails());
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void validationRejectsInvalidQuantityPriceTypeGenderLocation() {
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 0, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.valueOf(-1),
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", null, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, null, null, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "UZS", null, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
    }

    @Test
    void currencyIsUzsOnly() {
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "USD", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
    }

    @Test
    void priceNormalizedToTwoScale() {
        LivestockListingDetails d = baseDetails();
        assertThat(d.price().scale()).isEqualTo(2);
    }

    @Test
    void deletedListingCannotBeModified() {
        LivestockListing l = newListing();
        l.softDelete(NOW);

        assertThatThrownBy(() -> l.updateDetails(details("Changed"))).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> l.changeListingStatus(LivestockListingStatus.SOLD)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(l::onPhotosChanged).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> l.approve(ADMIN, NOW)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> l.reject(ADMIN, "valid reason", NOW)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(l::resubmit).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> l.softDelete(NOW)).isInstanceOf(BusinessException.class);
    }

    @Test
    void invalidModerationTransitionsAreRejected() {
        LivestockListing pending = newListing();
        assertThatThrownBy(pending::resubmit).isInstanceOf(BusinessException.class);

        LivestockListing rejected = newListing();
        rejected.reject(ADMIN, "valid reason", NOW);
        assertThatThrownBy(() -> rejected.reject(ADMIN, "another reason", NOW))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> rejected.approve(ADMIN, NOW)).isInstanceOf(BusinessException.class);
    }

    @Test
    void approveRequiresReviewer() {
        LivestockListing l = newListing();
        assertThatThrownBy(() -> l.approve(null, NOW)).isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> l.reject(null, "valid reason", NOW)).isInstanceOf(NullPointerException.class);
    }

    @Test
    void rejectedPhotoChangeKeepsRejectedUntilResubmit() {
        LivestockListing l = newListing();
        l.reject(ADMIN, "photo missing", NOW);
        l.onPhotosChanged();
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(l.getRejectionReason()).isEqualTo("photo missing");
    }

    @Test
    void ownerBlockedStateCanBeToggled() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);
        l.markOwnerBlocked();
        assertThat(l.isOwnerBlocked()).isTrue();
        assertThat(l.isPubliclyVisible()).isFalse();
        l.markOwnerUnblocked();
        assertThat(l.isOwnerBlocked()).isFalse();
        assertThat(l.isPubliclyVisible()).isTrue();
    }

    @Test
    void priceScaleDifferenceIsNotASensitiveChange() {
        LivestockListing l = newListing();
        l.approve(ADMIN, NOW);
        LivestockListingDetails samePriceDifferentScale = new LivestockListingDetails(
                "Qoramol sotiladi", "Tavsif", LivestockType.CATTLE, "Holstein", LivestockGender.FEMALE,
                24, null, 1, new BigDecimal("1000000.0"), "UZS", REGION, DISTRICT,
                "12 Navoi street", "+998901234567");
        l.updateDetails(samePriceDifferentScale);
        assertThat(l.getModerationStatus()).isEqualTo(ApprovalStatus.APPROVED);
    }

    // helpers
    private static LivestockListing newListing() {
        return LivestockListing.create(OWNER, baseDetails());
    }

    private static LivestockListingDetails baseDetails() {
        return details("Qoramol sotiladi");
    }

    private static LivestockListingDetails details(String title) {
        return new LivestockListingDetails(
                title, "Tavsif", LivestockType.CATTLE, "Holstein", LivestockGender.FEMALE, 24, null,
                1, new BigDecimal("1000000"), "UZS", REGION, DISTRICT, "12 Navoi street", "+998901234567");
    }
}
