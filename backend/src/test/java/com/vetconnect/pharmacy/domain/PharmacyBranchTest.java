package com.vetconnect.pharmacy.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PharmacyBranchTest {

    private static final UUID PROVIDER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-04T10:00:00Z");

    @Test
    void newBranchStartsPendingAndNotPubliclyVisible() {
        PharmacyBranch branch = newBranch();

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(branch.getProviderUserId()).isEqualTo(PROVIDER);
        assertThat(branch.isPubliclyVisible()).isFalse();
        assertThat(branch.getRejectionReason()).isNull();
        assertThat(branch.getReviewedBy()).isNull();
        assertThat(branch.getReviewedAt()).isNull();
        assertThat(branch.getDeletedAt()).isNull();
        assertThat(branch.isOwnerBlocked()).isFalse();
    }

    @Test
    void oneProviderCanOwnMultipleIndependentBranches() {
        PharmacyBranch first = PharmacyBranch.create(PROVIDER, baseDetails("Markaziy dorixona"));
        PharmacyBranch second = PharmacyBranch.create(PROVIDER, baseDetails("Yunusobod filiali"));

        assertThat(first.getId()).isNotEqualTo(second.getId());
        assertThat(first.getProviderUserId()).isEqualTo(PROVIDER);
        assertThat(second.getProviderUserId()).isEqualTo(PROVIDER);

        first.approve(ADMIN, NOW);

        // Approving one branch does not change the other's lifecycle.
        assertThat(first.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(second.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void approveRecordsReviewerAndTimestampAndMakesPublic() {
        PharmacyBranch branch = newBranch();

        branch.approve(ADMIN, NOW);

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(branch.getReviewedBy()).isEqualTo(ADMIN);
        assertThat(branch.getReviewedAt()).isEqualTo(NOW);
        assertThat(branch.getRejectionReason()).isNull();
        assertThat(branch.isPubliclyVisible()).isTrue();
    }

    @Test
    void providerCannotApproveOrRejectTheirOwnBranch() {
        PharmacyBranch branch = newBranch();

        assertThatThrownBy(() -> branch.approve(PROVIDER, NOW))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(403);
                    assertThat(ex.getErrorCode()).isEqualTo("FORBIDDEN");
                });
        assertThatThrownBy(() -> branch.reject(PROVIDER, "not a real pharmacy", NOW))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getStatus().value()).isEqualTo(403));
        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void approveRequiresPendingState() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);

        assertThatThrownBy(() -> branch.approve(ADMIN, NOW.plusSeconds(5)))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(422);
                    assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION");
                });
    }

    @Test
    void rejectRequiresMeaningfulReason() {
        for (String badReason : new String[] {null, "", "   ", "no", " a "}) {
            PharmacyBranch branch = newBranch();
            assertThatThrownBy(() -> branch.reject(ADMIN, badReason, NOW))
                    .as("reason=%s", badReason)
                    .isInstanceOfSatisfying(BusinessException.class, ex ->
                            assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR"));
            assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        }
    }

    @Test
    void rejectRecordsReviewerTimestampReasonAndHidesBranch() {
        PharmacyBranch branch = newBranch();

        branch.reject(ADMIN, "  pharmacy license could not be verified  ", NOW);

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(branch.getRejectionReason())
                .isEqualTo("pharmacy license could not be verified");
        assertThat(branch.getReviewedBy()).isEqualTo(ADMIN);
        assertThat(branch.getReviewedAt()).isEqualTo(NOW);
        assertThat(branch.isPubliclyVisible()).isFalse();
    }

    @Test
    void rejectedBranchCanBeEditedAndResubmitted() {
        PharmacyBranch branch = newBranch();
        branch.reject(ADMIN, "incomplete information", NOW);

        branch.updateDetails(detailsWithName("Updated branch name"));
        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);

        branch.resubmit();
        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(branch.getRejectionReason()).isNull();

        branch.approve(ADMIN, NOW.plusSeconds(60));
        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
    }

    @Test
    void resubmitRequiresRejectedState() {
        PharmacyBranch branch = newBranch();
        assertThatThrownBy(branch::resubmit)
                .isInstanceOfSatisfying(BusinessException.class, ex ->
                        assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION"));
    }

    @Test
    void sensitiveEditToApprovedBranchReturnsToPending() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);
        assertThat(branch.isPubliclyVisible()).isTrue();

        branch.updateDetails(detailsWithName("Renamed after approval"));

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(branch.isPubliclyVisible()).isFalse();
    }

    @Test
    void sensitiveLocationEditToApprovedBranchReturnsToPending() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);

        branch.updateDetails(new PharmacyBranchDetails(
                "Markaziy dorixona", "desc", "+998901234567",
                REGION, UUID.randomUUID(), "12 Navoi street", "09:00-21:00"
        ));

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void noopEditToApprovedBranchKeepsApproval() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);

        branch.updateDetails(baseDetails("Markaziy dorixona"));

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(branch.isPubliclyVisible()).isTrue();
    }

    @Test
    void editingPendingBranchKeepsPending() {
        PharmacyBranch branch = newBranch();

        branch.updateDetails(detailsWithName("Changed"));

        assertThat(branch.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void blankRequiredContentIsRejected() {
        assertThatThrownBy(() -> new PharmacyBranchDetails(
                " ", null, "+998901234567", REGION, DISTRICT, "12 Navoi street", "09:00-21:00"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new PharmacyBranchDetails(
                "Markaziy dorixona", null, "", REGION, DISTRICT, "12 Navoi street", "09:00-21:00"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new PharmacyBranchDetails(
                "Markaziy dorixona", null, "+998901234567", REGION, DISTRICT, "12 Navoi street", " "
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new PharmacyBranchDetails(
                "Markaziy dorixona", null, "+998901234567", null, DISTRICT, "12 Navoi street", "09:00-21:00"
        )).isInstanceOf(BusinessException.class);

        assertThatThrownBy(() -> new PharmacyBranchDetails(
                "Markaziy dorixona", null, "+998901234567", REGION, null, "12 Navoi street", "09:00-21:00"
        )).isInstanceOf(BusinessException.class);
    }

    @Test
    void softDeletedBranchIsInactiveAndNotPublic() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);

        branch.softDelete(NOW.plusSeconds(120));

        assertThat(branch.getDeletedAt()).isNotNull();
        assertThat(branch.isPubliclyVisible()).isFalse();
        assertThatThrownBy(() -> branch.updateDetails(baseDetails("x")))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void ownerBlockingHidesAnApprovedBranch() {
        PharmacyBranch branch = newBranch();
        branch.approve(ADMIN, NOW);

        branch.markOwnerBlocked();
        assertThat(branch.isPubliclyVisible()).isFalse();

        branch.markOwnerUnblocked();
        assertThat(branch.isPubliclyVisible()).isTrue();
    }

    @Test
    void ownershipIsChecked() {
        PharmacyBranch branch = newBranch();

        assertThat(branch.isOwnedBy(PROVIDER)).isTrue();
        assertThat(branch.isOwnedBy(UUID.randomUUID())).isFalse();
    }

    // ------------------------------------------------------------------

    private static PharmacyBranch newBranch() {
        return PharmacyBranch.create(PROVIDER, baseDetails("Markaziy dorixona"));
    }

    private static PharmacyBranchDetails baseDetails(String name) {
        return new PharmacyBranchDetails(
                name,
                "Veterinariya dorixonasi",
                "+998901234567",
                REGION,
                DISTRICT,
                "12 Navoi street",
                "09:00-21:00"
        );
    }

    private static PharmacyBranchDetails detailsWithName(String name) {
        return baseDetails(name);
    }
}
