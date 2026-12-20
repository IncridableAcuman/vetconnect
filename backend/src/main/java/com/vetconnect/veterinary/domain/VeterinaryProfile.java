package com.vetconnect.veterinary.domain;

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
 * Veterinary profile aggregate owned by a single PROVIDER user.
 *
 * <p>A provider may have at most one active (non-deleted) profile. New profiles are
 * {@link ApprovalStatus#PENDING}; only an ADMIN moves them to
 * {@link ApprovalStatus#APPROVED} / {@link ApprovalStatus#REJECTED}. Sensitive edits
 * to an approved profile return it to {@link ApprovalStatus#PENDING}. Rejected
 * profiles can be edited and resubmitted. Soft-deleted profiles are inactive.</p>
 */
@Entity
@Table(name = "veterinarian_profiles")
public class VeterinaryProfile extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID providerUserId;

    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    @Column(name = "professional_title", nullable = false, length = 150)
    private String professionalTitle;

    @Column(name = "specialization", nullable = false, length = 100)
    private String specialization;

    @Column(name = "experience_years", nullable = false)
    private int experienceYears;

    @Column(name = "education", columnDefinition = "text")
    private String education;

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

    protected VeterinaryProfile() {
    }

    private VeterinaryProfile(
            UUID id,
            UUID providerUserId,
            VeterinaryProfileDetails details
    ) {
        this.id = id;
        this.providerUserId = providerUserId;
        this.approvalStatus = ApprovalStatus.PENDING;
        this.active = true;
        applyDetails(details);
    }

    /**
     * Creates a new profile in {@link ApprovalStatus#PENDING}. Moderation fields are
     * never caller-controlled; ownership is supplied by the server from the
     * authenticated principal.
     */
    public static VeterinaryProfile create(UUID providerUserId, VeterinaryProfileDetails details) {
        requireProvider(providerUserId);
        return new VeterinaryProfile(UUID.randomUUID(), providerUserId, details);
    }

    /**
     * Applies an owner edit. Sensitive changes to an {@link ApprovalStatus#APPROVED}
     * profile return it to {@link ApprovalStatus#PENDING} so unmoderated content can
     * never remain public. Editing a {@link ApprovalStatus#REJECTED} profile keeps it
     * rejected until explicitly resubmitted; a rejected profile's rejection reason is
     * cleared once the owner changes the content.
     */
    public void updateDetails(VeterinaryProfileDetails details) {
        requireNotDeleted();
        boolean sensitiveChange = !hasSameSensitiveContent(details);
        boolean wasApproved = this.approvalStatus == ApprovalStatus.APPROVED;
        boolean wasRejected = this.approvalStatus == ApprovalStatus.REJECTED;
        applyDetails(details);
        if (sensitiveChange) {
            if (wasApproved) {
                this.approvalStatus = ApprovalStatus.PENDING;
                this.rejectionReason = null;
            }
            // A REJECTED profile stays rejected with its reason until resubmitted;
            // the reason is cleared by resubmit().
        }
    }

    /**
     * ADMIN approval. Requires a PENDING profile, a reviewer, and a reviewer who is
     * not the profile owner. Records reviewer + timestamp.
     */
    public void approve(UUID reviewerId, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.approvalStatus != ApprovalStatus.PENDING) {
            throw VeterinaryErrors.invalidStateTransition(
                    "Only a pending profile can be approved");
        }
        this.approvalStatus = ApprovalStatus.APPROVED;
        this.rejectionReason = null;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /**
     * ADMIN rejection. Requires a meaningful reason, a reviewer who is not the
     * profile owner, and a reviewable (PENDING or APPROVED) profile. Records
     * reviewer + timestamp.
     */
    public void reject(UUID reviewerId, String reason, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.approvalStatus == ApprovalStatus.REJECTED) {
            throw VeterinaryErrors.invalidStateTransition(
                    "Profile is already rejected");
        }
        String trimmed = trimToNull(reason);
        if (trimmed == null || trimmed.length() < VeterinaryProfileDetails.MIN_REJECTION_REASON_LENGTH) {
            throw VeterinaryErrors.rejectionReasonRequired();
        }
        this.approvalStatus = ApprovalStatus.REJECTED;
        this.rejectionReason = trimmed;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /**
     * Owner resubmits a rejected profile for review: REJECTED -&gt; PENDING, clearing
     * the previous rejection reason.
     */
    public void resubmit() {
        requireNotDeleted();
        if (this.approvalStatus != ApprovalStatus.REJECTED) {
            throw VeterinaryErrors.invalidStateTransition(
                    "Only a rejected profile can be resubmitted");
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
            throw VeterinaryErrors.invalidStateTransition("Profile is not deleted");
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
            throw VeterinaryErrors.providerCannotSelfApprove();
        }
    }

    private void requireNotDeleted() {
        if (this.deletedAt != null) {
            throw VeterinaryErrors.invalidStateTransition("Profile is deleted");
        }
    }

    private static void requireProvider(UUID providerUserId) {
        Objects.requireNonNull(providerUserId, "providerUserId");
    }

    private boolean hasSameSensitiveContent(VeterinaryProfileDetails details) {
        return Objects.equals(this.firstName, details.firstName())
                && Objects.equals(this.lastName, details.lastName())
                && Objects.equals(this.professionalTitle, details.professionalTitle())
                && Objects.equals(this.specialization, details.specialization())
                && this.experienceYears == details.experienceYears()
                && Objects.equals(this.education, details.education())
                && Objects.equals(this.description, details.description())
                && Objects.equals(this.phone, details.phone())
                && Objects.equals(this.regionId, details.regionId())
                && Objects.equals(this.districtId, details.districtId())
                && Objects.equals(this.address, details.address());
    }

    private void applyDetails(VeterinaryProfileDetails details) {
        Objects.requireNonNull(details, "details");
        this.firstName = details.firstName();
        this.lastName = details.lastName();
        this.professionalTitle = details.professionalTitle();
        this.specialization = details.specialization();
        this.experienceYears = details.experienceYears();
        this.education = details.education();
        this.description = details.description();
        this.phone = details.phone();
        this.regionId = details.regionId();
        this.districtId = details.districtId();
        this.address = details.address();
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

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public String getProfessionalTitle() {
        return professionalTitle;
    }

    public String getSpecialization() {
        return specialization;
    }

    public int getExperienceYears() {
        return experienceYears;
    }

    public String getEducation() {
        return education;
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
