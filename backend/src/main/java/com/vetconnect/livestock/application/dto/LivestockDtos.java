package com.vetconnect.livestock.application.dto;

import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.livestock.domain.LivestockType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Livestock API contracts.
 *
 * <p>Request DTOs never contain owner identity (`ownerUserId`) or moderation
 * fields (`moderationStatus`,`approvalStatus`,`rejectionReason`,`reviewedBy`,
 * `reviewedAt`,`isOwnerBlocked`,`deletedAt`,`id`); ownership is derived from the
 * authenticated principal and moderation state is server-controlled. Public DTOs
 * expose no private/internal moderation or storage data.</p>
 */
public final class LivestockDtos {

    private LivestockDtos() {
    }

    /** Owner-editable listing content. No listing-status here (use PATCH .../status). */
    public record CreateLivestockCommand(
            @NotBlank(message = "Sarlavha kiritilishi shart")
            @Size(max = 160, message = "Sarlavha juda uzun")
            String title,

            @NotBlank(message = "Tavsif kiritilishi shart")
            String description,

            @NotNull(message = "Chorva turi kiritilishi shart")
            LivestockType livestockType,

            @Size(max = 100, message = "Turkum juda uzun")
            String breed,

            @NotNull(message = "Jins kiritilishi shart")
            LivestockGender gender,

            @Min(value = 0, message = "Yosh 0 dan kichik bo'lishi mumkin emas")
            @Max(value = 600, message = "Yosh juda katta")
            Integer ageInMonths,

            @DecimalMin(value = "0", message = "Vazn 0 dan kichik bo'lishi mumkin emas")
            BigDecimal weightKg,

            @Min(value = 1, message = "Soni kamida 1 bo'lishi kerak")
            @Max(value = 10000, message = "Soni juda katta")
            int quantity,

            @NotNull(message = "Narx kiritilishi shart")
            @DecimalMin(value = "0", message = "Narx 0 dan kichik bo'lishi mumkin emas")
            BigDecimal price,

            @Size(max = 3, message = "Valyuta noto'g'ri")
            String currency,

            @NotNull(message = "Viloyat tanlanishi shart")
            UUID regionId,

            @NotNull(message = "Tuman tanlanishi shart")
            UUID districtId,

            @Size(max = 255, message = "Manzil juda uzun")
            String address,

            @NotBlank(message = "Telefon raqami kiritilishi shart")
            @Size(max = 32, message = "Telefon raqami juda uzun")
            String contactPhone
    ) {
    }

    /** Update own listing. Same owner-editable shape. */
    public record UpdateLivestockCommand(
            @NotBlank(message = "Sarlavha kiritilishi shart")
            @Size(max = 160, message = "Sarlavha juda uzun")
            String title,

            @NotBlank(message = "Tavsif kiritilishi shart")
            String description,

            @NotNull(message = "Chorva turi kiritilishi shart")
            LivestockType livestockType,

            @Size(max = 100, message = "Turkum juda uzun")
            String breed,

            @NotNull(message = "Jins kiritilishi shart")
            LivestockGender gender,

            @Min(value = 0, message = "Yosh 0 dan kichik bo'lishi mumkin emas")
            @Max(value = 600, message = "Yosh juda katta")
            Integer ageInMonths,

            @DecimalMin(value = "0", message = "Vazn 0 dan kichik bo'lishi mumkin emas")
            BigDecimal weightKg,

            @Min(value = 1, message = "Soni kamida 1 bo'lishi kerak")
            @Max(value = 10000, message = "Soni juda katta")
            int quantity,

            @NotNull(message = "Narx kiritilishi shart")
            @DecimalMin(value = "0", message = "Narx 0 dan kichik bo'lishi mumkin emas")
            BigDecimal price,

            @Size(max = 3, message = "Valyuta noto'g'ri")
            String currency,

            @NotNull(message = "Viloyat tanlanishi shart")
            UUID regionId,

            @NotNull(message = "Tuman tanlanishi shart")
            UUID districtId,

            @Size(max = 255, message = "Manzil juda uzun")
            String address,

            @NotBlank(message = "Telefon raqami kiritilishi shart")
            @Size(max = 32, message = "Telefon raqami juda uzun")
            String contactPhone
    ) {
    }

    /** Non-sensitive listing-status change. */
    public record UpdateListingStatusCommand(
            @NotNull(message = "Holat kiritilishi shart")
            LivestockListingStatus listingStatus
    ) {
    }

    /** ADMIN rejection payload. */
    public record RejectLivestockCommand(
            @NotBlank(message = "Rad etish sababi kiritilishi shart")
            @Size(min = 3, max = 2000, message = "Rad etish sababi kamida 3 belgidan iborat bo'lishi kerak")
            String reason
    ) {
    }

    /** Reorder photos; orderedPhotoIds = new order. */
    public record ReorderPhotosCommand(
            @NotNull(message = "Rasm tartibi kiritilishi shart")
            List<UUID> orderedPhotoIds
    ) {
    }

    /** Public photo (no storage key, no owner). */
    public record LivestockPhotoDto(
            UUID id,
            String url,
            int displayOrder,
            boolean primary
    ) {
    }

    /** Public approved + active listing. No moderation/owner/internal fields. */
    public record LivestockPublicDto(
            UUID id,
            String title,
            String description,
            LivestockType livestockType,
            String breed,
            LivestockGender gender,
            Integer ageInMonths,
            BigDecimal weightKg,
            int quantity,
            BigDecimal price,
            String currency,
            UUID regionId,
            String regionNameUz,
            UUID districtId,
            String districtNameUz,
            String address,
            String contactPhone,
            LivestockListingStatus listingStatus,
            List<LivestockPhotoDto> photos,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    /** Aggregated owner listing stats for dashboard summary cards. */
    public record LivestockOwnerStats(
            long total,
            long active,
            long pending,
            long sold,
            long rejected
    ) {
    }

    /** Owner-only view. Never exposed to other users. */
    public record LivestockOwnerDto(
            UUID id,
            UUID ownerUserId,
            String title,
            String description,
            LivestockType livestockType,
            String breed,
            LivestockGender gender,
            Integer ageInMonths,
            BigDecimal weightKg,
            int quantity,
            BigDecimal price,
            String currency,
            UUID regionId,
            UUID districtId,
            String address,
            String contactPhone,
            ApprovalStatus moderationStatus,
            LivestockListingStatus listingStatus,
            String rejectionReason,
            List<LivestockPhotoDto> photos,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    /** Complete moderation view for ADMIN. */
    public record LivestockModerationDto(
            UUID id,
            UUID ownerUserId,
            String title,
            String description,
            LivestockType livestockType,
            String breed,
            LivestockGender gender,
            Integer ageInMonths,
            BigDecimal weightKg,
            int quantity,
            BigDecimal price,
            String currency,
            UUID regionId,
            UUID districtId,
            String address,
            String contactPhone,
            ApprovalStatus moderationStatus,
            LivestockListingStatus listingStatus,
            String rejectionReason,
            UUID reviewedBy,
            Instant reviewedAt,
            boolean isOwnerBlocked,
            Instant deletedAt,
            List<LivestockPhotoDto> photos,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
