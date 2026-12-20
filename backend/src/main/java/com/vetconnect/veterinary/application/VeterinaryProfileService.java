package com.vetconnect.veterinary.application;

import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import com.vetconnect.veterinary.api.VeterinaryModerationPort;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import com.vetconnect.veterinary.domain.ApprovalStatus;
import com.vetconnect.veterinary.domain.VeterinaryErrors;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import com.vetconnect.veterinary.domain.VeterinaryProfileDetails;
import com.vetconnect.veterinary.domain.VeterinaryProfileFilter;
import com.vetconnect.veterinary.domain.VeterinaryProfilePage;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import com.vetconnect.veterinary.domain.VeterinarySort;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Veterinary profile use cases.
 *
 * <p>Ownership is always derived from the server-side authenticated principal;
 * `providerUserId` is never accepted from request payloads. Provider cannot change
 * moderation state. ADMIN-only review actions record reviewer + timestamp in the
 * same transaction as the status change.</p>
 */
@Service
public class VeterinaryProfileService implements VeterinaryModerationPort {

    private static final int MAX_PAGE_SIZE = 50;

    private static final String PROFILE_ACTION_URL = "/provider/veterinary-profile/status";

    private final VeterinaryProfileRepository profileRepository;
    private final LocationQueryPort locationQueryPort;
    private final AdminAuditPort adminAuditPort;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public VeterinaryProfileService(
            VeterinaryProfileRepository profileRepository,
            LocationQueryPort locationQueryPort,
            AdminAuditPort adminAuditPort
    ) {
        this(profileRepository, locationQueryPort, adminAuditPort, NotificationPublisher.NO_OP);
    }

    @Autowired
    public VeterinaryProfileService(
            VeterinaryProfileRepository profileRepository,
            LocationQueryPort locationQueryPort,
            AdminAuditPort adminAuditPort,
            NotificationPublisher notificationPublisher
    ) {
        this.profileRepository = profileRepository;
        this.locationQueryPort = locationQueryPort;
        this.adminAuditPort = adminAuditPort;
        this.notificationPublisher = notificationPublisher;
    }

    // ------------------------------------------------------------------
    // Provider (owner) use cases
    // ------------------------------------------------------------------

    @Transactional
    public VeterinaryDtos.VeterinaryProfileDto createMyProfile(
            UUID providerUserId,
            VeterinaryDtos.UpsertVeterinaryProfileCommand command
    ) {
        requireProvider(providerUserId);
        if (profileRepository.existsActiveByProviderUserId(providerUserId)) {
            throw VeterinaryErrors.duplicateActiveProfile();
        }
        VeterinaryProfileDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        VeterinaryProfile profile = VeterinaryProfile.create(providerUserId, details);
        VeterinaryProfile saved = profileRepository.save(profile);
        notifyProvider(saved, "VETERINARY_SUBMITTED", "LISTING",
                "Veterinary profile submitted",
                "Your veterinary profile was created and submitted for review.",
                "veterinary.created:" + saved.getId());
        return toOwnerDto(saved);
    }

    @Transactional(readOnly = true)
    public VeterinaryDtos.VeterinaryProfileDto getMyProfile(UUID providerUserId) {
        requireProvider(providerUserId);
        return toOwnerDto(findActiveOwnedProfile(providerUserId));
    }

    @Transactional
    public VeterinaryDtos.VeterinaryProfileDto updateMyProfile(
            UUID providerUserId,
            VeterinaryDtos.UpsertVeterinaryProfileCommand command
    ) {
        requireProvider(providerUserId);
        VeterinaryProfile profile = findActiveOwnedProfile(providerUserId);
        // Defensive ownership re-check: profile must belong to the authenticated principal.
        if (!profile.isOwnedBy(providerUserId)) {
            throw VeterinaryErrors.notProfileOwner();
        }
        VeterinaryProfileDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        ApprovalStatus previousApproval = profile.getApprovalStatus();
        profile.updateDetails(details);
        VeterinaryProfile saved = profileRepository.save(profile);
        if (previousApproval == ApprovalStatus.APPROVED
                && saved.getApprovalStatus() == ApprovalStatus.PENDING) {
            notifyProvider(saved, "VETERINARY_SUBMITTED", "LISTING",
                    "Veterinary profile submitted for review",
                    "Your updated veterinary profile is awaiting moderation again.", null);
        } else {
            notifyProvider(saved, "VETERINARY_UPDATED", "LISTING",
                    "Veterinary profile updated",
                    "Your veterinary profile details were updated.", null);
        }
        return toOwnerDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryProfileDto resubmitMyProfile(UUID providerUserId) {
        requireProvider(providerUserId);
        VeterinaryProfile profile = findActiveOwnedProfile(providerUserId);
        profile.resubmit();
        VeterinaryProfile saved = profileRepository.save(profile);
        notifyProvider(saved, "VETERINARY_SUBMITTED", "LISTING",
                "Veterinary profile submitted for review",
                "Your veterinary profile was resubmitted for moderation.", null);
        return toOwnerDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryProfileDto activateMyProfile(UUID providerUserId) {
        requireProvider(providerUserId);
        VeterinaryProfile profile = findActiveOwnedProfile(providerUserId);
        profile.activate();
        VeterinaryProfile saved = profileRepository.save(profile);
        notifyProvider(saved, "VETERINARY_ACTIVATED", "LISTING",
                "Veterinary profile activated",
                "Your veterinary profile was activated.", null);
        return toOwnerDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryProfileDto deactivateMyProfile(UUID providerUserId) {
        requireProvider(providerUserId);
        VeterinaryProfile profile = findActiveOwnedProfile(providerUserId);
        profile.deactivate();
        VeterinaryProfile saved = profileRepository.save(profile);
        notifyProvider(saved, "VETERINARY_DEACTIVATED", "LISTING",
                "Veterinary profile deactivated",
                "Your veterinary profile was deactivated and is hidden from the catalog.", null);
        return toOwnerDto(saved);
    }

    // ------------------------------------------------------------------
    // Public directory use cases (approved, unblocked, non-deleted only)
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public PageResponse<VeterinaryDtos.VeterinarianPublicDto> listPublic(
            VeterinaryProfileFilter filter,
            int page,
            int size,
            VeterinarySort sort
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        VeterinaryProfilePage result = profileRepository.findPublic(
                filter == null ? VeterinaryProfileFilter.none() : filter,
                safePage,
                safeSize,
                sort == null ? VeterinarySort.DEFAULT : sort
        );
        List<VeterinaryDtos.VeterinarianPublicDto> items = result.items().stream()
                .map(this::toPublicDto)
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public VeterinaryDtos.VeterinarianPublicDto getPublicById(UUID id) {
        VeterinaryProfile profile = profileRepository.findActiveById(id)
                .filter(VeterinaryProfile::isPubliclyVisible)
                // Do not reveal PENDING/REJECTED or hidden profiles to public callers.
                .orElseThrow(VeterinaryErrors::profileNotFound);
        return toPublicDto(profile);
    }

    // ------------------------------------------------------------------
    // ADMIN moderation use cases (transactional)
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public PageResponse<VeterinaryDtos.VeterinaryModerationDto> listForModeration(
            ApprovalStatus status,
            int page,
            int size
    ) {
        return listForModeration(status, null, false, page, size);
    }

    @Transactional(readOnly = true)
    public PageResponse<VeterinaryDtos.VeterinaryModerationDto> listForModeration(
            ApprovalStatus status,
            Boolean active,
            Boolean deleted,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        VeterinaryProfilePage result = profileRepository.findForModeration(status, active, deleted, safePage, safeSize);
        List<VeterinaryDtos.VeterinaryModerationDto> items = result.items().stream()
                .map(this::toModerationDto)
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public VeterinaryDtos.VeterinaryModerationDto getForModeration(UUID id) {
        return toModerationDto(loadAny(id));
    }

    @Transactional
    public VeterinaryDtos.VeterinaryModerationDto approve(UUID profileId, UUID reviewerId) {
        VeterinaryProfile profile = loadActive(profileId);
        String previousStatus = profile.getApprovalStatus().name();
        profile.approve(reviewerId, Instant.now());
        VeterinaryProfile saved = profileRepository.save(profile);
        recordAudit(reviewerId, saved, AdminAuditAction.APPROVE, null, previousStatus);
        notifyProvider(saved, "VETERINARY_APPROVED", "Veterinary profile approved",
                "Your veterinary profile was approved and is now publicly visible.",
                "veterinary.approved:" + saved.getId() + ":" + saved.getReviewedAt().toEpochMilli());
        return toModerationDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryModerationDto reject(UUID profileId, UUID reviewerId, String reason) {
        VeterinaryProfile profile = loadActive(profileId);
        String previousStatus = profile.getApprovalStatus().name();
        profile.reject(reviewerId, reason, Instant.now());
        VeterinaryProfile saved = profileRepository.save(profile);
        recordAudit(reviewerId, saved, AdminAuditAction.REJECT, saved.getRejectionReason(), previousStatus);
        notifyProvider(saved, "VETERINARY_REJECTED", "Veterinary profile rejected",
                "Your veterinary profile was rejected."
                        + (saved.getRejectionReason() == null ? "" : " Reason: " + saved.getRejectionReason()),
                "veterinary.rejected:" + saved.getId() + ":" + saved.getReviewedAt().toEpochMilli());
        return toModerationDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryModerationDto activate(UUID profileId, UUID actorId) {
        VeterinaryProfile profile = loadActive(profileId);
        String previousStatus = profile.isActive() ? "ACTIVE" : "INACTIVE";
        profile.activate();
        VeterinaryProfile saved = profileRepository.save(profile);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.ACTIVATE,
                Map.of("previousStatus", previousStatus, "newStatus", "ACTIVE"));
        notifyProvider(saved, "VETERINARY_ACTIVATED", "Veterinary profile activated",
                "Your veterinary profile was activated by an administrator.", null);
        return toModerationDto(saved);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryModerationDto deactivate(UUID profileId, UUID actorId) {
        VeterinaryProfile profile = loadActive(profileId);
        String previousStatus = profile.isActive() ? "ACTIVE" : "INACTIVE";
        profile.deactivate();
        VeterinaryProfile saved = profileRepository.save(profile);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.DEACTIVATE,
                Map.of("previousStatus", previousStatus, "newStatus", "INACTIVE"));
        notifyProvider(saved, "VETERINARY_DEACTIVATED", "Veterinary profile deactivated",
                "Your veterinary profile was deactivated by an administrator.", null);
        return toModerationDto(saved);
    }

    @Transactional
    public void softDelete(UUID profileId, UUID actorId) {
        VeterinaryProfile profile = loadActive(profileId);
        profile.softDelete(Instant.now());
        VeterinaryProfile saved = profileRepository.save(profile);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.SOFT_DELETE,
                Map.of("previousStatus", saved.getApprovalStatus().name(), "newStatus", "DELETED"));
        notifyProvider(saved, "VETERINARY_DELETED", "Veterinary profile deleted",
                "Your veterinary profile was removed by an administrator.", null);
    }

    @Transactional
    public VeterinaryDtos.VeterinaryModerationDto restore(UUID profileId, UUID actorId) {
        VeterinaryProfile profile = loadAny(profileId);
        if (profile.getDeletedAt() != null
                && profileRepository.existsActiveByProviderUserId(profile.getProviderUserId())) {
            throw VeterinaryErrors.duplicateActiveProfile();
        }
        profile.restore();
        VeterinaryProfile saved = profileRepository.save(profile);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.RESTORE,
                Map.of("previousStatus", "DELETED", "newStatus", saved.getApprovalStatus().name()));
        notifyProvider(saved, "VETERINARY_RESTORED", "Veterinary profile restored",
                "Your veterinary profile was restored by an administrator.", null);
        return toModerationDto(saved);
    }

    private void notifyProvider(
            VeterinaryProfile profile,
            String type,
            String title,
            String message,
            String dedupeKey
    ) {
        notifyProvider(profile, type, "MODERATION", title, message, dedupeKey);
    }

    private void notifyProvider(
            VeterinaryProfile profile,
            String type,
            String category,
            String title,
            String message,
            String dedupeKey
    ) {
        notificationPublisher.publish(new NotificationEvent(
                profile.getProviderUserId(),
                type,
                category,
                title,
                message,
                "VETERINARY_PROFILE",
                profile.getId().toString(),
                PROFILE_ACTION_URL,
                dedupeKey
        ));
    }

    private void recordLifecycleAudit(
            UUID actorId,
            VeterinaryProfile profile,
            AdminAuditAction action,
            Map<String, String> metadata
    ) {
        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.VETERINARIAN_PROFILE,
                profile.getId(),
                action,
                null,
                metadata
        ));
    }

    private void recordAudit(
            UUID reviewerId,
            VeterinaryProfile profile,
            AdminAuditAction action,
            String reason,
            String previousStatus
    ) {
        adminAuditPort.record(new AdminAuditEvent(
                reviewerId,
                AdminAuditTargetType.VETERINARIAN_PROFILE,
                profile.getId(),
                action,
                reason,
                Map.of(
                        "previousStatus", previousStatus,
                        "newStatus", profile.getApprovalStatus().name()
                )
        ));
    }

    // ------------------------------------------------------------------
    // VeterinaryModerationPort (cross-module, for Moderation in M05)
    // ------------------------------------------------------------------

    @Override
    @Transactional
    public void approveProfile(UUID profileId, UUID reviewerId) {
        approve(profileId, reviewerId);
    }

    @Override
    @Transactional
    public void rejectProfile(UUID profileId, UUID reviewerId, String reason) {
        reject(profileId, reviewerId, reason);
    }

    @Override
    @Transactional
    public void suspendByOwner(UUID userId) {
        profileRepository.findActiveByProviderUserId(userId).ifPresent(profile -> {
            if (!profile.isOwnerBlocked()) {
                profile.markOwnerBlocked();
                profileRepository.save(profile);
            }
        });
    }

    @Override
    @Transactional
    public void restoreByOwner(UUID userId) {
        // Only undo a suspension caused by an account block. A profile that was
        // never owner-blocked (or was hidden for another reason) is left alone.
        profileRepository.findActiveByProviderUserId(userId).ifPresent(profile -> {
            if (profile.isOwnerBlocked()) {
                profile.markOwnerUnblocked();
                profileRepository.save(profile);
            }
        });
    }

    @Override
    @Transactional(readOnly = true)
    public long countPendingReview() {
        return profileRepository.findForModeration(ApprovalStatus.PENDING, 0, 1).totalElements();
    }

    @Override
    @Transactional(readOnly = true)
    public ModerationStats moderationStats() {
        return new ModerationStats(
                profileRepository.countTotal(),
                profileRepository.countByApprovalStatus(ApprovalStatus.PENDING),
                profileRepository.countByApprovalStatus(ApprovalStatus.APPROVED),
                profileRepository.countByApprovalStatus(ApprovalStatus.REJECTED));
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private VeterinaryProfile findActiveOwnedProfile(UUID providerUserId) {
        return profileRepository.findActiveByProviderUserId(providerUserId)
                .filter(p -> p.isOwnedBy(providerUserId))
                .orElseThrow(VeterinaryErrors::profileNotFound);
    }

    private VeterinaryProfile loadActive(UUID id) {
        return profileRepository.findActiveById(id)
                .orElseThrow(VeterinaryErrors::profileNotFound);
    }

    private VeterinaryProfile loadAny(UUID id) {
        return profileRepository.findById(id)
                .orElseThrow(VeterinaryErrors::profileNotFound);
    }

    private static void requireProvider(UUID providerUserId) {
        if (providerUserId == null) {
            throw new com.vetconnect.shared.exception.BusinessException(
                    "UNAUTHORIZED",
                    org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Authentication is required"
            );
        }
    }

    private VeterinaryProfileDetails toDetails(VeterinaryDtos.UpsertVeterinaryProfileCommand command) {
        return new VeterinaryProfileDetails(
                command.firstName(),
                command.lastName(),
                command.professionalTitle(),
                command.specialization(),
                command.experienceYears(),
                command.education(),
                command.description(),
                command.phone(),
                command.regionId(),
                command.districtId(),
                command.address()
        );
    }

    private void validateLocation(UUID regionId, UUID districtId) {
        Optional<RegionDto> region = locationQueryPort.findRegionById(regionId);
        if (region.isEmpty()) {
            throw VeterinaryErrors.invalidLocation("Region not found: " + regionId);
        }
        Optional<DistrictDto> district = locationQueryPort.findDistrictById(districtId);
        if (district.isEmpty()) {
            throw VeterinaryErrors.invalidLocation("District not found: " + districtId);
        }
        if (!locationQueryPort.isDistrictInRegion(districtId, regionId)) {
            throw VeterinaryErrors.invalidLocation(
                    "District does not belong to the selected region");
        }
    }

    private static int clampSize(int size) {
        if (size < 1) {
            return 1;
        }
        return Math.min(size, MAX_PAGE_SIZE);
    }

    private static <T> PageResponse<T> pageResponse(List<T> items, int page, int size, long total) {
        int totalPages = size == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PageResponse<>(
                items,
                page,
                size,
                total,
                totalPages,
                page + 1 < totalPages,
                page > 0
        );
    }

    // ------------------------------------------------------------------
    // Mapping
    // ------------------------------------------------------------------

    private VeterinaryDtos.VeterinarianPublicDto toPublicDto(VeterinaryProfile p) {
        return new VeterinaryDtos.VeterinarianPublicDto(
                p.getId(),
                p.getFirstName(),
                p.getLastName(),
                p.getProfessionalTitle(),
                p.getSpecialization(),
                p.getExperienceYears(),
                p.getEducation(),
                p.getDescription(),
                p.getPhone(),
                p.getRegionId(),
                regionName(p.getRegionId()),
                p.getDistrictId(),
                districtName(p.getDistrictId()),
                p.getAddress()
        );
    }

    private String regionName(UUID regionId) {
        return locationQueryPort.findRegionById(regionId)
                .map(RegionDto::nameUz)
                .orElse(null);
    }

    private String districtName(UUID districtId) {
        return locationQueryPort.findDistrictById(districtId)
                .map(DistrictDto::nameUz)
                .orElse(null);
    }

    private VeterinaryDtos.VeterinaryProfileDto toOwnerDto(VeterinaryProfile p) {
        return new VeterinaryDtos.VeterinaryProfileDto(
                p.getId(),
                p.getProviderUserId(),
                p.getFirstName(),
                p.getLastName(),
                p.getProfessionalTitle(),
                p.getSpecialization(),
                p.getExperienceYears(),
                p.getEducation(),
                p.getDescription(),
                p.getPhone(),
                p.getRegionId(),
                p.getDistrictId(),
                p.getAddress(),
                p.getApprovalStatus(),
                p.getRejectionReason(),
                p.isActive(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }

    private VeterinaryDtos.VeterinaryModerationDto toModerationDto(VeterinaryProfile p) {
        return new VeterinaryDtos.VeterinaryModerationDto(
                p.getId(),
                p.getProviderUserId(),
                p.getFirstName(),
                p.getLastName(),
                p.getProfessionalTitle(),
                p.getSpecialization(),
                p.getExperienceYears(),
                p.getEducation(),
                p.getDescription(),
                p.getPhone(),
                p.getRegionId(),
                p.getDistrictId(),
                p.getAddress(),
                p.getApprovalStatus(),
                p.getRejectionReason(),
                p.getReviewedBy(),
                p.getReviewedAt(),
                p.isOwnerBlocked(),
                p.isActive(),
                p.getDeletedAt(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }
}
