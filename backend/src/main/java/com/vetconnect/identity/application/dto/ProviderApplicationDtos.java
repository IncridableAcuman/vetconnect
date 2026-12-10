package com.vetconnect.identity.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Provider application request and response contracts.
 */
public final class ProviderApplicationDtos {

    private ProviderApplicationDtos() {
    }

    public record SubmitProviderApplicationCommand(
            @Size(max = 2000, message = "Izoh juda uzun")
            String applicationNote
    ) {
    }

    public record RejectProviderApplicationCommand(
            @NotBlank(message = "Rad etish sababi kiritilishi shart")
            @Size(max = 2000, message = "Rad etish sababi juda uzun")
            String reason
    ) {
    }

    public record ProviderApplicationResponse(
            UUID id,
            UUID userId,
            String status,
            String applicationNote,
            UUID reviewedBy,
            Instant reviewedAt,
            String rejectionReason,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    /**
     * Non-sensitive applicant context for administrators. Never contains the
     * password hash, tokens or other authentication secrets.
     */
    public record ApplicantSummary(
            UUID userId,
            String firstName,
            String lastName,
            String phoneNumber,
            String email,
            String accountStatus,
            List<String> roles
    ) {
    }

    /** Admin queue row: application state plus applicant identity. */
    public record AdminProviderApplicationSummaryResponse(
            UUID id,
            UUID userId,
            String status,
            String applicationNote,
            UUID reviewedBy,
            Instant reviewedAt,
            String rejectionReason,
            Instant createdAt,
            Instant updatedAt,
            ApplicantSummary applicant
    ) {
    }

    /** Admin detail: the queue row is already complete, kept as a named contract. */
    public record AdminProviderApplicationDetailResponse(
            UUID id,
            UUID userId,
            String status,
            String applicationNote,
            UUID reviewedBy,
            Instant reviewedAt,
            String rejectionReason,
            Instant createdAt,
            Instant updatedAt,
            ApplicantSummary applicant
    ) {
    }
}
