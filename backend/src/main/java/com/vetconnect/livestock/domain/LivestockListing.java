package com.vetconnect.livestock.domain;

import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * LivestockListing aggregate root owned by an authenticated USER or PROVIDER.
 *
 * <p>Ownership is supplied by the server from the authenticated principal; never
 * accepted from request payloads. New listings are {@link ApprovalStatus#PENDING}
 * + {@link LivestockListingStatus#ACTIVE}; only an ADMIN moves moderation to
 * {@link ApprovalStatus#APPROVED}/{@link ApprovalStatus#REJECTED}. Public
 * visibility requires {@link ApprovalStatus#APPROVED} +
 * {@link LivestockListingStatus#ACTIVE} + not soft-deleted + owner not blocked.
 * Listing status is INDEPENDENT of moderation; non-sensitive listing-status
 * changes do not trigger reapproval. Sensitive edits to an approved listing
 * return it to {@link ApprovalStatus#PENDING}. Rejected listings can be edited
 * and resubmitted. Photos (≤5) live in {@link LivestockPhoto}, managed through
 * the aggregate. Soft-deleted listings are inactive. No M06 dependency.</p>
 */
@Entity
@Table(name = "livestock_listings")
public class LivestockListing extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "owner_user_id", nullable = false, updatable = false)
    private UUID ownerUserId;

    @Column(name = "title", nullable = false, length = 160)
    private String title;

    @Column(name = "description", nullable = false, columnDefinition = "text")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "livestock_type", nullable = false, length = 32)
    private LivestockType livestockType;

    @Column(name = "breed", length = 100)
    private String breed;

    @Enumerated(EnumType.STRING)
    @Column(name = "gender", nullable = false, length = 16)
    private LivestockGender gender;

    @Column(name = "age_in_months")
    private Integer ageInMonths;

    @Column(name = "weight_kg", precision = 10, scale = 2)
    private BigDecimal weightKg;

    @Column(name = "quantity", nullable = false)
    private int quantity;

    @Column(name = "price", nullable = false, precision = 15, scale = 2)
    private BigDecimal price;

    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "region_id", nullable = false)
    private UUID regionId;

    @Column(name = "district_id", nullable = false)
    private UUID districtId;

    @Column(name = "address", length = 255)
    private String address;

    @Column(name = "contact_phone", nullable = false, length = 32)
    private String contactPhone;

    @Enumerated(EnumType.STRING)
    @Column(name = "moderation_status", nullable = false, length = 32)
    private ApprovalStatus moderationStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "listing_status", nullable = false, length = 16)
    private LivestockListingStatus listingStatus;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "is_owner_blocked", nullable = false)
    private boolean ownerBlocked;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected LivestockListing() {
    }

    private LivestockListing(UUID id, UUID ownerUserId, LivestockListingDetails details) {
        this.id = id;
        this.ownerUserId = ownerUserId;
        this.moderationStatus = ApprovalStatus.PENDING;
        this.listingStatus = LivestockListingStatus.ACTIVE;
        this.ownerBlocked = false;
        applyDetails(details);
    }

    /** Creates a new listing PENDING + ACTIVE. Moderation never caller-controlled. */
    public static LivestockListing create(UUID ownerUserId, LivestockListingDetails details) {
        Objects.requireNonNull(ownerUserId, "ownerUserId");
        return new LivestockListing(UUID.randomUUID(), ownerUserId, details);
    }

    /**
     * Applies an owner edit. Sensitive changes to an {@link ApprovalStatus#APPROVED}
     * listing return it to {@link ApprovalStatus#PENDING}; editing a
     * {@link ApprovalStatus#REJECTED} listing keeps it rejected until resubmitted.
     */
    public void updateDetails(LivestockListingDetails details) {
        requireNotDeleted();
        boolean sensitiveChange = !hasSameSensitiveContent(details);
        boolean wasApproved = this.moderationStatus == ApprovalStatus.APPROVED;
        applyDetails(details);
        if (sensitiveChange && wasApproved) {
            this.moderationStatus = ApprovalStatus.PENDING;
            this.rejectionReason = null;
        }
    }

    /**
     * Photo set changed. A photo change is a sensitive content edit: an
     * {@link ApprovalStatus#APPROVED} listing returns to {@link ApprovalStatus#PENDING}
     * until re-approved; a rejected listing stays rejected.
     */
    public void onPhotosChanged() {
        requireNotDeleted();
        if (this.moderationStatus == ApprovalStatus.APPROVED) {
            this.moderationStatus = ApprovalStatus.PENDING;
            this.rejectionReason = null;
        }
    }

    /** Non-sensitive listing-status change; never triggers reapproval. */
    public void changeListingStatus(LivestockListingStatus status) {
        requireNotDeleted();
        this.listingStatus = Objects.requireNonNull(status, "listingStatus");
    }

    /** ADMIN approval. Requires PENDING, reviewer, reviewer != owner. */
    public void approve(UUID reviewerId, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.moderationStatus != ApprovalStatus.PENDING) {
            throw LivestockErrors.invalidStateTransition("Only a pending listing can be approved");
        }
        this.moderationStatus = ApprovalStatus.APPROVED;
        this.rejectionReason = null;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /** ADMIN rejection. Requires meaningful reason, reviewer != owner, reviewable. */
    public void reject(UUID reviewerId, String reason, Instant now) {
        requireReviewer(reviewerId);
        requireNotDeleted();
        if (this.moderationStatus == ApprovalStatus.REJECTED) {
            throw LivestockErrors.invalidStateTransition("Listing is already rejected");
        }
        String trimmed = trimToNull(reason);
        if (trimmed == null || trimmed.length() < LivestockListingDetails.MIN_REJECTION_REASON_LENGTH) {
            throw LivestockErrors.rejectionReasonRequired();
        }
        this.moderationStatus = ApprovalStatus.REJECTED;
        this.rejectionReason = trimmed;
        this.reviewedBy = reviewerId;
        this.reviewedAt = Objects.requireNonNull(now, "reviewedAt");
    }

    /** Owner resubmits a rejected listing: REJECTED -&gt; PENDING, clears reason. */
    public void resubmit() {
        requireNotDeleted();
        if (this.moderationStatus != ApprovalStatus.REJECTED) {
            throw LivestockErrors.invalidStateTransition("Only a rejected listing can be resubmitted");
        }
        this.moderationStatus = ApprovalStatus.PENDING;
        this.rejectionReason = null;
    }

    public void softDelete(Instant now) {
        requireNotDeleted();
        this.deletedAt = Objects.requireNonNull(now, "deletedAt");
    }

    /**
     * ADMIN restore of a soft-deleted listing. Moderation and listing status are
     * preserved exactly as they were before deletion.
     */
    public void restore() {
        if (this.deletedAt == null) {
            throw LivestockErrors.invalidStateTransition("Listing is not deleted");
        }
        this.deletedAt = null;
    }

    public void markOwnerBlocked() {
        this.ownerBlocked = true;
    }

    public void markOwnerUnblocked() {
        this.ownerBlocked = false;
    }

    public boolean isPubliclyVisible() {
        return this.moderationStatus == ApprovalStatus.APPROVED
                && this.listingStatus == LivestockListingStatus.ACTIVE
                && !this.ownerBlocked
                && this.deletedAt == null;
    }

    public boolean isOwnedBy(UUID userId) {
        return this.ownerUserId.equals(userId);
    }

    private void requireReviewer(UUID reviewerId) {
        Objects.requireNonNull(reviewerId, "reviewerId");
        if (reviewerId.equals(this.ownerUserId)) {
            throw LivestockErrors.ownerCannotReviewOwnListing();
        }
    }

    private void requireNotDeleted() {
        if (this.deletedAt != null) {
            throw LivestockErrors.invalidStateTransition("Listing is deleted");
        }
    }

    private boolean hasSameSensitiveContent(LivestockListingDetails details) {
        return Objects.equals(this.title, details.title())
                && Objects.equals(this.description, details.description())
                && this.livestockType == details.livestockType()
                && Objects.equals(this.breed, details.breed())
                && this.gender == details.gender()
                && Objects.equals(this.ageInMonths, details.ageInMonths())
                && compareDecimal(this.weightKg, details.weightKg())
                && this.quantity == details.quantity()
                && compareDecimal(this.price, details.price())
                && Objects.equals(this.currency, details.currency())
                && Objects.equals(this.regionId, details.regionId())
                && Objects.equals(this.districtId, details.districtId())
                && Objects.equals(this.address, details.address())
                && Objects.equals(this.contactPhone, details.contactPhone());
    }

    private static boolean compareDecimal(BigDecimal a, BigDecimal b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return a.compareTo(b) == 0;
    }

    private void applyDetails(LivestockListingDetails details) {
        Objects.requireNonNull(details, "details");
        this.title = details.title();
        this.description = details.description();
        this.livestockType = details.livestockType();
        this.breed = details.breed();
        this.gender = details.gender();
        this.ageInMonths = details.ageInMonths();
        this.weightKg = details.weightKg();
        this.quantity = details.quantity();
        this.price = details.price();
        this.currency = details.currency();
        this.regionId = details.regionId();
        this.districtId = details.districtId();
        this.address = details.address();
        this.contactPhone = details.contactPhone();
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    // ---- accessors ----
    public UUID getId() { return id; }
    public UUID getOwnerUserId() { return ownerUserId; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public LivestockType getLivestockType() { return livestockType; }
    public String getBreed() { return breed; }
    public LivestockGender getGender() { return gender; }
    public Integer getAgeInMonths() { return ageInMonths; }
    public BigDecimal getWeightKg() { return weightKg; }
    public int getQuantity() { return quantity; }
    public BigDecimal getPrice() { return price; }
    public String getCurrency() { return currency; }
    public UUID getRegionId() { return regionId; }
    public UUID getDistrictId() { return districtId; }
    public String getAddress() { return address; }
    public String getContactPhone() { return contactPhone; }
    public ApprovalStatus getModerationStatus() { return moderationStatus; }
    public LivestockListingStatus getListingStatus() { return listingStatus; }
    public String getRejectionReason() { return rejectionReason; }
    public UUID getReviewedBy() { return reviewedBy; }
    public Instant getReviewedAt() { return reviewedAt; }
    public boolean isOwnerBlocked() { return ownerBlocked; }
    public Instant getDeletedAt() { return deletedAt; }
}
