package com.vetconnect.pharmacy.application.dto;

import com.vetconnect.pharmacy.domain.ApprovalStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/**
 * Pharmacy API contracts.
 *
 * <p>Request DTOs never contain provider identity (`providerUserId`) or moderation
 * fields (`approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, ...);
 * ownership is derived from the authenticated principal and moderation state is
 * server-controlled. Public DTOs expose no private/internal moderation data.</p>
 */
public final class PharmacyDtos {

    private PharmacyDtos() {
    }

    /**
     * Owner-editable branch content. Unknown/moderation fields in the payload are
     * ignored by deserialization and can never influence server state.
     */
    public record UpsertPharmacyBranchCommand(
            @NotBlank(message = "Dorixona nomi kiritilishi shart")
            @Size(max = 150, message = "Dorixona nomi juda uzun")
            String name,

            @Size(max = 5000, message = "Tavsif juda uzun")
            String description,

            @NotBlank(message = "Telefon raqami kiritilishi shart")
            @Size(max = 32, message = "Telefon raqami juda uzun")
            String phone,

            @NotNull(message = "Viloyat tanlanishi shart")
            UUID regionId,

            @NotNull(message = "Tuman tanlanishi shart")
            UUID districtId,

            @NotBlank(message = "Manzil kiritilishi shart")
            @Size(max = 255, message = "Manzil juda uzun")
            String address,

            @NotBlank(message = "Ish vaqti kiritilishi shart")
            @Size(max = 150, message = "Ish vaqti juda uzun")
            String workingHours
    ) {
    }

    /**
     * ADMIN rejection payload. Reason is required and must be meaningful.
     */
    public record RejectPharmacyBranchCommand(
            @NotBlank(message = "Rad etish sababi kiritilishi shart")
            @Size(min = 3, max = 2000,
                    message = "Rad etish sababi kamida 3 belgidan iborat bo'lishi kerak")
            String reason
    ) {
    }

    /**
     * Public pharmacy branch. Contains no provider identity, no moderation fields,
     * no audit timestamps and no internal flags.
     */
    public record PharmacyPublicDto(
            UUID id,
            String name,
            String description,
            String phone,
            UUID regionId,
            String regionNameUz,
            UUID districtId,
            String districtNameUz,
            String address,
            String workingHours
    ) {
    }

    /**
     * Authenticated owner's own view of one branch, including approval status and
     * rejection reason. Never exposed to other users.
     */
    public record PharmacyBranchDto(
            UUID id,
            UUID providerUserId,
            String name,
            String description,
            String phone,
            UUID regionId,
            UUID districtId,
            String address,
            String workingHours,
            ApprovalStatus approvalStatus,
            String rejectionReason,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    /**
     * Complete moderation view for ADMIN. Contains reviewer + timestamp + rejection
     * reason + provider identity. Never exposed on public endpoints.
     */
    public record PharmacyModerationDto(
            UUID id,
            UUID providerUserId,
            String name,
            String description,
            String phone,
            UUID regionId,
            UUID districtId,
            String address,
            String workingHours,
            ApprovalStatus approvalStatus,
            String rejectionReason,
            UUID reviewedBy,
            Instant reviewedAt,
            boolean isOwnerBlocked,
            boolean active,
            Instant deletedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
