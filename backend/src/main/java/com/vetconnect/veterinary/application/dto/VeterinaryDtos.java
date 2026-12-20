package com.vetconnect.veterinary.application.dto;

import com.vetconnect.veterinary.domain.ApprovalStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/**
 * Veterinary API contracts.
 *
 * <p>Request DTOs never contain provider identity (`providerUserId`) or moderation
 * fields (`approvalStatus`, `rejectionReason`, `reviewedBy`, `reviewedAt`, ...);
 * ownership is derived from the authenticated principal and moderation state is
 * server-controlled. Public DTOs expose no private/internal moderation data.</p>
 */
public final class VeterinaryDtos {

    private VeterinaryDtos() {
    }

    /**
     * Owner-editable profile content. Unknown/moderation fields in the payload are
     * ignored by deserialization and can never influence server state.
     */
    public record UpsertVeterinaryProfileCommand(
            @NotBlank(message = "Ism kiritilishi shart")
            @Size(max = 100, message = "Ism juda uzun")
            String firstName,

            @NotBlank(message = "Familiya kiritilishi shart")
            @Size(max = 100, message = "Familiya juda uzun")
            String lastName,

            @NotBlank(message = "Kasbiy unvon kiritilishi shart")
            @Size(max = 150, message = "Kasbiy unvon juda uzun")
            String professionalTitle,

            @NotBlank(message = "Mutaxassislik kiritilishi shart")
            @Size(max = 100, message = "Mutaxassislik juda uzun")
            String specialization,

            @NotNull(message = "Tajriba yillari kiritilishi shart")
            @Min(value = 0, message = "Tajriba yillari 0 dan kichik bo'lishi mumkin emas")
            @Max(value = 80, message = "Tajriba yillari 80 dan katta bo'lishi mumkin emas")
            Integer experienceYears,

            @Size(max = 2000, message = "Ma'lumotnoma juda uzun")
            String education,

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
            String address
    ) {
    }

    /**
     * ADMIN rejection payload. Reason is required and must be meaningful.
     */
    public record RejectVeterinaryProfileCommand(
            @NotBlank(message = "Rad etish sababi kiritilishi shart")
            @Size(min = 3, max = 2000, message = "Rad etish sababi kamida 3 belgidan iborat bo'lishi kerak")
            String reason
    ) {
    }

    /**
     * Public veterinarian profile. Contains no provider identity, no moderation
     * fields (approvalStatus, rejectionReason, reviewedBy, reviewedAt), no audit
     * timestamps beyond what is public, and no internal flags.
     */
    public record VeterinarianPublicDto(
            UUID id,
            String firstName,
            String lastName,
            String professionalTitle,
            String specialization,
            int experienceYears,
            String education,
            String description,
            String phone,
            UUID regionId,
            String regionNameUz,
            UUID districtId,
            String districtNameUz,
            String address
    ) {
    }

    /**
     * Authenticated owner's own view of their profile, including approval status and
     * rejection reason. Never exposed to other users.
     */
    public record VeterinaryProfileDto(
            UUID id,
            UUID providerUserId,
            String firstName,
            String lastName,
            String professionalTitle,
            String specialization,
            int experienceYears,
            String education,
            String description,
            String phone,
            UUID regionId,
            UUID districtId,
            String address,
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
    public record VeterinaryModerationDto(
            UUID id,
            UUID providerUserId,
            String firstName,
            String lastName,
            String professionalTitle,
            String specialization,
            int experienceYears,
            String education,
            String description,
            String phone,
            UUID regionId,
            UUID districtId,
            String address,
            ApprovalStatus approvalStatus,
            String rejectionReason,
            UUID reviewedBy,
            Instant reviewedAt,
            boolean ownerBlocked,
            boolean active,
            Instant deletedAt,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
