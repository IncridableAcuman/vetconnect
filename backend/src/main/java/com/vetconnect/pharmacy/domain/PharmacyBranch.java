package com.vetconnect.pharmacy.domain;

import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Pharmacy branch aggregate owned by a PROVIDER user.
 *
 * <p>A provider may own any number of branches: each branch is an independent
 * aggregate with its own moderation lifecycle. New branches are
 * {@link ApprovalStatus#PENDING}; only an ADMIN moves them to
 * {@link ApprovalStatus#APPROVED} / {@link ApprovalStatus#REJECTED}. Sensitive
 * edits to an approved branch return it to {@link ApprovalStatus#PENDING}.
 * Rejected branches can be edited and resubmitted. Soft-deleted branches are
 * inactive.</p>
 */
@Entity
@Table(name = "pharmacy_branches")
public class PharmacyBranch extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "provider_user_id", nullable = false, updatable = false)
    private UUID providerUserId;

    @Column(name = "name", nullable = false, length = 150)
    private String name;

    @Column(name = "description", columnDefinition = "text")
    private String description;

    @Column(name = "phone", nullable = false, length = 32)
    private String phone;

    @Column(name = "region_id", nullable = false)
    private UUID regionId;

    @Column(name = "district_id", nullable = false)
    private UUID districtId;

    @Column(name = "address", nullable = false, length = 255)
    private String address;

    @Column(name = "working_hours", nullable = false, length = 150)
    private String workingHours;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_status", nullable = false, length = 32)
    private ApprovalStatus approvalStatus;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "is_owner_blocked", nullable = false)
    private boolean ownerBlocked;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected PharmacyBranch() {
    }

    private PharmacyBranch(UUID id, UUID providerUserId, PharmacyBranchDetails details) {
        this.id = id;
        this.providerUserId = providerUserId;
        this.approvalStatus = ApprovalStatus.PENDING;
        this.ownerBlocked = false;
        this.active = true;
        applyDetails(details);
    }

    /**
     * Creates a new branch in {@link ApprovalStatus#PENDING}. Moderation fields are
     * never caller-controlled; ownership is supplied by the server from the
     * authenticated principal.
     */
    public static PharmacyBranch create(UUID providerUserId, PharmacyBranchDetails details) {
        requireProvider(providerUserId);
        return new PharmacyBranch(UUID.randomUUID(), providerUserId, details);
    }

    /**
     * Applies an owner edit. Sensitive changes to an {@link ApprovalStatus#APPROVED}
     * branch return it to {@link ApprovalStatus#PENDING} so unmoderated content can
     * never remain public. Editing a {@link ApprovalStatus#REJECTED} branch keeps it
     * rejected with its reason until explicitly resubmitted.
     */
    public void updateDetails(PharmacyBranchDetails details) {
        requireNotDeleted();
        boolean sensitiveChange = !hasSameSensitiveContent(details);
        boolean wasApproved = this.approvalStatus == ApprovalStatus.APPROVED;
        applyDetails(details);
        if (sensitiveChange && wasApproved) {
            this.approvalStatus = ApprovalStatus.PENDING;
            this.rejectionReason = null;
        }
    }

    /**
     * ADMIN approval. Requires a PENDING branch, a reviewer, and a reviewer who is
     * not the branch owner. Records reviewer + timestamp.
     */
    public void approve(UUID reviewerId, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.approvalStatus != ApprovalStatus.PENDING) {
            throw PharmacyErrors.invalidStateTransition(
                    "Only a pending branch can be approved");
        }
        this.approvalStatus = ApprovalStatus.APPROVED;
        this.rejectionReason = null;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /**
     * ADMIN rejection. Requires a meaningful reason, a reviewer who is not the
     * branch owner, and a reviewable (PENDING or APPROVED) branch. Records
     * reviewer + timestamp.
     */
    public void reject(UUID reviewerId, String reason, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.approvalStatus == ApprovalStatus.REJECTED) {
            throw PharmacyErrors.invalidStateTransition("Branch is already rejected");
        }
        String trimmed = trimToNull(reason);
        if (trimmed == null
                || trimmed.length() < PharmacyBranchDetails.MIN_REJECTION_REASON_LENGTH) {
            throw PharmacyErrors.rejectionReasonRequired();
        }
        this.approvalStatus = ApprovalStatus.REJECTED;
        this.rejectionReason = trimmed;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /**
     * Owner resubmits a rejected branch for review: REJECTED -&gt; PENDING, clearing
     * the previous rejection reason.
     */
    public void resubmit() {
        requireNotDeleted();
        if (this.approvalStatus != ApprovalStatus.REJECTED) {
            throw PharmacyErrors.invalidStateTransition(
                    "Only a rejected branch can be resubmitted");
        }
        this.approvalStatus = ApprovalStatus.PENDING;
        this.rejectionReason = null;
    }

    public void softDelete(Instant now) {
        requireNotDeleted();
        this.deletedAt = Objects.requireNonNull(now, "deletedAt");
    }

    public void restore() {
        if (this.deletedAt == null) {
            throw PharmacyErrors.invalidStateTransition("Branch is not deleted");
        }
        this.deletedAt = null;
    }

    public void activate() {
        requireNotDeleted();
        this.active = true;
    }

    public void deactivate() {
        requireNotDeleted();
        this.active = false;
    }

    public void markOwnerBlocked() {
        this.ownerBlocked = true;
    }

    public void markOwnerUnblocked() {
        this.ownerBlocked = false;
    }

    public boolean isPubliclyVisible() {
        return this.approvalStatus == ApprovalStatus.APPROVED
                && this.active
                && !this.ownerBlocked
                && this.deletedAt == null;
    }

    public boolean isOwnedBy(UUID userId) {
        return this.providerUserId.equals(userId);
    }

    private void requireReviewer(UUID reviewerId) {
        Objects.requireNonNull(reviewerId, "reviewerId");
        if (reviewerId.equals(this.providerUserId)) {
            throw PharmacyErrors.providerCannotReviewOwnBranch();
        }
    }

    private void requireNotDeleted() {
        if (this.deletedAt != null) {
            throw PharmacyErrors.invalidStateTransition("Branch is deleted");
        }
    }

    private static void requireProvider(UUID providerUserId) {
        Objects.requireNonNull(providerUserId, "providerUserId");
    }

    private boolean hasSameSensitiveContent(PharmacyBranchDetails details) {
        return Objects.equals(this.name, details.name())
                && Objects.equals(this.description, details.description())
                && Objects.equals(this.phone, details.phone())
                && Objects.equals(this.regionId, details.regionId())
                && Objects.equals(this.districtId, details.districtId())
                && Objects.equals(this.address, details.address())
                && Objects.equals(this.workingHours, details.workingHours());
    }

    private void applyDetails(PharmacyBranchDetails details) {
        Objects.requireNonNull(details, "details");
        this.name = details.name();
        this.description = details.description();
        this.phone = details.phone();
        this.regionId = details.regionId();
        this.districtId = details.districtId();
        this.address = details.address();
        this.workingHours = details.workingHours();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public UUID getId() {
        return id;
    }

    public UUID getProviderUserId() {
        return providerUserId;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public String getPhone() {
        return phone;
    }

    public UUID getRegionId() {
        return regionId;
    }

    public UUID getDistrictId() {
        return districtId;
    }

    public String getAddress() {
        return address;
    }

    public String getWorkingHours() {
        return workingHours;
    }

    public ApprovalStatus getApprovalStatus() {
        return approvalStatus;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public UUID getReviewedBy() {
        return reviewedBy;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public boolean isOwnerBlocked() {
        return ownerBlocked;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
