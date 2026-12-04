package com.vetconnect.veterinary.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class VeterinaryProfileTest {

    private static final UUID PROVIDER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-04T10:00:00Z");

    @Test
    void newProfileStartsPendingAndNotPubliclyVisible() {
        VeterinaryProfile profile = newProfile();

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(profile.getProviderUserId()).isEqualTo(PROVIDER);
        assertThat(profile.isPubliclyVisible()).isFalse();
        assertThat(profile.getRejectionReason()).isNull();
        assertThat(profile.getReviewedBy()).isNull();
        assertThat(profile.getReviewedAt()).isNull();
        assertThat(profile.getDeletedAt()).isNull();
    }

    @Test
    void approveRecordsReviewerAndTimestampAndMakesPublic() {
        VeterinaryProfile profile = newProfile();

        profile.approve(ADMIN, NOW);

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(profile.getReviewedBy()).isEqualTo(ADMIN);
        assertThat(profile.getReviewedAt()).isEqualTo(NOW);
        assertThat(profile.getRejectionReason()).isNull();
        assertThat(profile.isPubliclyVisible()).isTrue();
    }

    @Test
    void providerCannotApproveTheirOwnProfile() {
        VeterinaryProfile profile = newProfile();

        assertThatThrownBy(() -> profile.approve(PROVIDER, NOW))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(403);
                    assertThat(ex.getErrorCode()).isEqualTo("FORBIDDEN");
                });
        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void providerCannotRejectTheirOwnProfile() {
        VeterinaryProfile profile = newProfile();

        assertThatThrownBy(() -> profile.reject(PROVIDER, "not a real veterinarian", NOW))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getStatus().value()).isEqualTo(403));
    }

    @Test
    void approveRequiresPendingState() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);

        assertThatThrownBy(() -> profile.approve(ADMIN, NOW.plusSeconds(5)))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(422);
                    assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION");
                });
    }

    @Test
    void rejectRequiresMeaningfulReason() {
        for (String badReason : new String[] {null, "", "   ", "no", " a "}) {
            VeterinaryProfile profile = newProfile();
            assertThatThrownBy(() -> profile.reject(ADMIN, badReason, NOW))
                    .as("reason=%s", badReason)
                    .isInstanceOfSatisfying(BusinessException.class, ex -> {
                        assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR");
                    });
            assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        }
    }

    @Test
    void rejectRecordsReviewerTimestampReasonAndHidesProfile() {
        VeterinaryProfile profile = newProfile();

        profile.reject(ADMIN, "  insufficient professional documentation  ", NOW);

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(profile.getRejectionReason()).isEqualTo("insufficient professional documentation");
        assertThat(profile.getReviewedBy()).isEqualTo(ADMIN);
        assertThat(profile.getReviewedAt()).isEqualTo(NOW);
        assertThat(profile.isPubliclyVisible()).isFalse();
    }

    @Test
    void rejectedProfileCanBeEditedAndResubmitted() {
        VeterinaryProfile profile = newProfile();
        profile.reject(ADMIN, "incomplete information", NOW);
        assertThat(profile.getRejectionReason()).isNotNull();

        // Editing a rejected profile keeps it rejected with its reason until resubmitted.
        profile.updateDetails(detailsWithDescription("improved description"));
        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);

        profile.resubmit();
        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(profile.getRejectionReason()).isNull();

        profile.approve(ADMIN, NOW.plusSeconds(60));
        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
    }

    @Test
    void resubmitRequiresRejectedState() {
        VeterinaryProfile profile = newProfile();
        assertThatThrownBy(profile::resubmit)
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION"));
    }

    @Test
    void sensitiveEditToApprovedProfileReturnsToPending() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);
        assertThat(profile.isPubliclyVisible()).isTrue();

        profile.updateDetails(detailsWithDescription("changed professional description"));

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(profile.isPubliclyVisible()).isFalse();
    }

    @Test
    void sensitiveEditToApprovedLocationReturnsToPending() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);

        profile.updateDetails(new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 8,
                "Tashkent Veterinary Institute", "description", "+998901234567",
                REGION, UUID.randomUUID(), "12 Navoi street"
        ));

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void noopEditToApprovedProfileKeepsApproval() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);

        profile.updateDetails(baseDetails());

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(profile.isPubliclyVisible()).isTrue();
    }

    @Test
    void editingPendingProfileKeepsPending() {
        VeterinaryProfile profile = newProfile();

        profile.updateDetails(detailsWithDescription("changed"));

        assertThat(profile.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void providerCannotSetModerationStateThroughUpdate() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);

        // updateDetails only accepts owner-editable content; no moderation surface exists.
        profile.updateDetails(baseDetails());

        // approved stays approved only because nothing changed; provider cannot force a status.
        assertThat(profile.getReviewedBy()).isEqualTo(ADMIN);
    }

    @Test
    void invalidExperienceIsRejected() {
        assertThatThrownBy(() -> new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", -1,
                null, null, "+998901234567", REGION, DISTRICT, "12 Navoi street"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 81,
                null, null, "+998901234567", REGION, DISTRICT, "12 Navoi street"
        )).isInstanceOf(BusinessException.class);
    }

    @Test
    void blankRequiredContentIsRejected() {
        assertThatThrownBy(() -> new VeterinaryProfileDetails(
                " ", "Rahimov", "Dr. vet. med.", "Cattle", 5,
                null, null, "+998901234567", REGION, DISTRICT, "12 Navoi street"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "", "Cattle", 5,
                null, null, "+998901234567", REGION, DISTRICT, "12 Navoi street"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 5,
                null, null, "+998901234567", null, DISTRICT, "12 Navoi street"
        )).isInstanceOf(BusinessException.class);
    }

    @Test
    void softDeletedProfileIsInactiveAndNotPublic() {
        VeterinaryProfile profile = newProfile();
        profile.approve(ADMIN, NOW);

        profile.softDelete(NOW.plusSeconds(120));

        assertThat(profile.getDeletedAt()).isNotNull();
        assertThat(profile.isPubliclyVisible()).isFalse();
        assertThatThrownBy(() -> profile.updateDetails(baseDetails()))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void ownershipIsChecked() {
        VeterinaryProfile profile = newProfile();

        assertThat(profile.isOwnedBy(PROVIDER)).isTrue();
        assertThat(profile.isOwnedBy(UUID.randomUUID())).isFalse();
    }

    // ------------------------------------------------------------------

    private static VeterinaryProfile newProfile() {
        return VeterinaryProfile.create(PROVIDER, baseDetails());
    }

    private static VeterinaryProfileDetails baseDetails() {
        return new VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 8,
                "Tashkent Veterinary Institute", "Experienced cattle veterinarian",
                "+998901234567", REGION, DISTRICT, "12 Navoi street"
        );
    }

    private static VeterinaryProfileDetails detailsWithDescription(String description) {
        VeterinaryProfileDetails base = baseDetails();
        return new VeterinaryProfileDetails(
                base.firstName(), base.lastName(), base.professionalTitle(), base.specialization(),
                base.experienceYears(), base.education(), description, base.phone(),
                base.regionId(), base.districtId(), base.address()
        );
    }
}
