package com.vetconnect.identity.domain;

import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Request from a regular USER to be granted the PROVIDER role.
 */
@Entity
@Table(name = "provider_applications")
public class ProviderApplication extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private ProviderApplicationStatus status;

    @Column(name = "application_note", columnDefinition = "text")
    private String applicationNote;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    protected ProviderApplication() {
    }

    private ProviderApplication(UUID id, UUID userId, String applicationNote) {
        this.id = id;
        this.userId = userId;
        this.applicationNote = applicationNote;
        this.status = ProviderApplicationStatus.PENDING;
    }

    public static ProviderApplication submit(UUID userId, String applicationNote) {
        return new ProviderApplication(UUID.randomUUID(), userId, applicationNote);
    }

    public void approve(UUID reviewerId, Instant now) {
        requirePending();
        this.status = ProviderApplicationStatus.APPROVED;
        this.reviewedBy = reviewerId;
        this.reviewedAt = now;
        this.rejectionReason = null;
    }

    public void reject(UUID reviewerId, String reason, Instant now) {
        requirePending();
        if (reason == null || reason.isBlank()) {
            throw IdentityErrors.rejectionReasonRequired();
        }
        this.status = ProviderApplicationStatus.REJECTED;
        this.reviewedBy = reviewerId;
        this.reviewedAt = now;
        this.rejectionReason = reason.trim();
    }

    private void requirePending() {
        if (status != ProviderApplicationStatus.PENDING) {
            throw IdentityErrors.invalidProviderApplicationTransition();
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public ProviderApplicationStatus getStatus() {
        return status;
    }

    public String getApplicationNote() {
        return applicationNote;
    }

    public UUID getReviewedBy() {
        return reviewedBy;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }
}
