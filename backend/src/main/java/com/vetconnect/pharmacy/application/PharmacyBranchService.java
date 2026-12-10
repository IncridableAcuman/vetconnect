package com.vetconnect.pharmacy.application;

import com.vetconnect.pharmacy.api.PharmacyModerationPort;
import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.pharmacy.domain.ApprovalStatus;
import com.vetconnect.pharmacy.domain.PharmacyBranch;
import com.vetconnect.pharmacy.domain.PharmacyBranchDetails;
import com.vetconnect.pharmacy.domain.PharmacyBranchFilter;
import com.vetconnect.pharmacy.domain.PharmacyBranchPage;
import com.vetconnect.pharmacy.domain.PharmacyBranchRepository;
import com.vetconnect.pharmacy.domain.PharmacyErrors;
import com.vetconnect.pharmacy.domain.PharmacySort;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pharmacy branch use cases.
 *
 * <p>Ownership is always derived from the server-side authenticated principal;
 * `providerUserId` is never accepted from request payloads. A provider may own and
 * manage many branches. Providers cannot change moderation state. ADMIN-only review
 * actions record reviewer + timestamp in the same transaction as the status change.</p>
 */
@Service
public class PharmacyBranchService implements PharmacyModerationPort {

    private static final int MAX_PAGE_SIZE = 50;

    private final PharmacyBranchRepository branchRepository;
    private final LocationQueryPort locationQueryPort;
    private final AdminAuditPort adminAuditPort;

    public PharmacyBranchService(
            PharmacyBranchRepository branchRepository,
            LocationQueryPort locationQueryPort,
            AdminAuditPort adminAuditPort
    ) {
        this.branchRepository = branchRepository;
        this.locationQueryPort = locationQueryPort;
        this.adminAuditPort = adminAuditPort;
    }

    // ------------------------------------------------------------------
    // Provider (owner) use cases — a provider may own many branches
    // ------------------------------------------------------------------

    @Transactional
    public PharmacyDtos.PharmacyBranchDto createBranch(
            UUID providerUserId,
            PharmacyDtos.UpsertPharmacyBranchCommand command
    ) {
        requireProvider(providerUserId);
        PharmacyBranchDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        PharmacyBranch branch = PharmacyBranch.create(providerUserId, details);
        return toOwnerDto(branchRepository.save(branch));
    }

    @Transactional(readOnly = true)
    public PageResponse<PharmacyDtos.PharmacyBranchDto> listMyBranches(
            UUID providerUserId,
            int page,
            int size
    ) {
        requireProvider(providerUserId);
        int safePage = Math.max(page, 0);
        // Provider self-service returns every owned branch; safe pagination is
        // available but there is no artificial cap on a provider's own listing.
        int safeSize = Math.max(size, 1);
        PharmacyBranchPage result = branchRepository.findActiveByProviderUserId(
                providerUserId, safePage, safeSize);
        List<PharmacyDtos.PharmacyBranchDto> items = result.items().stream()
                .map(this::toOwnerDto)
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public PharmacyDtos.PharmacyBranchDto getMyBranch(UUID providerUserId, UUID branchId) {
        requireProvider(providerUserId);
        return toOwnerDto(findActiveOwnedBranch(providerUserId, branchId));
    }

    @Transactional
    public PharmacyDtos.PharmacyBranchDto updateMyBranch(
            UUID providerUserId,
            UUID branchId,
            PharmacyDtos.UpsertPharmacyBranchCommand command
    ) {
        requireProvider(providerUserId);
        PharmacyBranch branch = findActiveOwnedBranch(providerUserId, branchId);
        PharmacyBranchDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        branch.updateDetails(details);
        return toOwnerDto(branchRepository.save(branch));
    }

    @Transactional
    public PharmacyDtos.PharmacyBranchDto resubmitMyBranch(UUID providerUserId, UUID branchId) {
        requireProvider(providerUserId);
        PharmacyBranch branch = findActiveOwnedBranch(providerUserId, branchId);
        branch.resubmit();
        return toOwnerDto(branchRepository.save(branch));
    }

    // ------------------------------------------------------------------
    // Public directory use cases (approved, unblocked, non-deleted only)
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public PageResponse<PharmacyDtos.PharmacyPublicDto> listPublic(
            PharmacyBranchFilter filter,
            int page,
            int size,
            PharmacySort sort
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        PharmacyBranchPage result = branchRepository.findPublic(
                filter == null ? PharmacyBranchFilter.none() : filter,
                safePage,
                safeSize,
                sort == null ? PharmacySort.DEFAULT : sort
        );
        List<PharmacyDtos.PharmacyPublicDto> items = result.items().stream()
                .map(this::toPublicDto)
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public PharmacyDtos.PharmacyPublicDto getPublicById(UUID id) {
        PharmacyBranch branch = branchRepository.findActiveById(id)
                .filter(PharmacyBranch::isPubliclyVisible)
                // Do not reveal PENDING/REJECTED or hidden branches to public callers.
                .orElseThrow(PharmacyErrors::branchNotFound);
        return toPublicDto(branch);
    }

    // ------------------------------------------------------------------
    // ADMIN moderation use cases (transactional)
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public PageResponse<PharmacyDtos.PharmacyModerationDto> listForModeration(
            ApprovalStatus status,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        PharmacyBranchPage result = branchRepository.findForModeration(status, safePage, safeSize);
        List<PharmacyDtos.PharmacyModerationDto> items = result.items().stream()
                .map(this::toModerationDto)
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public PharmacyDtos.PharmacyModerationDto getForModeration(UUID id) {
        return toModerationDto(loadActive(id));
    }

    @Transactional
    public PharmacyDtos.PharmacyModerationDto approve(UUID branchId, UUID reviewerId) {
        PharmacyBranch branch = loadActive(branchId);
        String previousStatus = branch.getApprovalStatus().name();
        branch.approve(reviewerId, Instant.now());
        PharmacyBranch saved = branchRepository.save(branch);
        recordAudit(reviewerId, saved, AdminAuditAction.APPROVE, null, previousStatus);
        return toModerationDto(saved);
    }

    @Transactional
    public PharmacyDtos.PharmacyModerationDto reject(
            UUID branchId,
            UUID reviewerId,
            String reason
    ) {
        PharmacyBranch branch = loadActive(branchId);
        String previousStatus = branch.getApprovalStatus().name();
        branch.reject(reviewerId, reason, Instant.now());
        PharmacyBranch saved = branchRepository.save(branch);
        recordAudit(reviewerId, saved, AdminAuditAction.REJECT, saved.getRejectionReason(), previousStatus);
        return toModerationDto(saved);
    }

    private void recordAudit(
            UUID reviewerId,
            PharmacyBranch branch,
            AdminAuditAction action,
            String reason,
            String previousStatus
    ) {
        adminAuditPort.record(new AdminAuditEvent(
                reviewerId,
                AdminAuditTargetType.PHARMACY_PROFILE,
                branch.getId(),
                action,
                reason,
                Map.of(
                        "previousStatus", previousStatus,
                        "newStatus", branch.getApprovalStatus().name()
                )
        ));
    }

    // ------------------------------------------------------------------
    // PharmacyModerationPort (cross-module, for Moderation in M05)
    // ------------------------------------------------------------------

    @Override
    @Transactional
    public void approveBranch(UUID branchId, UUID reviewerId) {
        approve(branchId, reviewerId);
    }

    @Override
    @Transactional
    public void rejectBranch(UUID branchId, UUID reviewerId, String reason) {
        reject(branchId, reviewerId, reason);
    }

    @Override
    @Transactional
    public void suspendByOwner(UUID userId) {
        for (PharmacyBranch branch : branchRepository.findAllActiveByProviderUserId(userId)) {
            if (!branch.isOwnerBlocked()) {
                branch.markOwnerBlocked();
                branchRepository.save(branch);
            }
        }
    }

    @Override
    @Transactional
    public void restoreByOwner(UUID userId) {
        // Only undo a suspension caused by an account block. Branch approval
        // status and soft-deletion are never touched here.
        for (PharmacyBranch branch : branchRepository.findAllActiveByProviderUserId(userId)) {
            if (branch.isOwnerBlocked()) {
                branch.markOwnerUnblocked();
                branchRepository.save(branch);
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public long countPendingReview() {
        return branchRepository.findForModeration(ApprovalStatus.PENDING, 0, 1).totalElements();
    }

    @Override
    @Transactional(readOnly = true)
    public ModerationStats moderationStats() {
        return new ModerationStats(
                branchRepository.countTotal(),
                branchRepository.countByApprovalStatus(ApprovalStatus.PENDING),
                branchRepository.countByApprovalStatus(ApprovalStatus.APPROVED),
                branchRepository.countByApprovalStatus(ApprovalStatus.REJECTED));
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private PharmacyBranch findActiveOwnedBranch(UUID providerUserId, UUID branchId) {
        return branchRepository.findActiveById(branchId)
                .filter(branch -> branch.isOwnedBy(providerUserId))
                // Non-owned branches are indistinguishable from missing ones.
                .orElseThrow(PharmacyErrors::branchNotFound);
    }

    private PharmacyBranch loadActive(UUID id) {
        return branchRepository.findActiveById(id)
                .orElseThrow(PharmacyErrors::branchNotFound);
    }

    private static void requireProvider(UUID providerUserId) {
        if (providerUserId == null) {
            throw new BusinessException(
                    "UNAUTHORIZED",
                    HttpStatus.UNAUTHORIZED,
                    "Authentication is required"
            );
        }
    }

    private PharmacyBranchDetails toDetails(PharmacyDtos.UpsertPharmacyBranchCommand command) {
        return new PharmacyBranchDetails(
                command.name(),
                command.description(),
                command.phone(),
                command.regionId(),
                command.districtId(),
                command.address(),
                command.workingHours()
        );
    }

    private void validateLocation(UUID regionId, UUID districtId) {
        Optional<RegionDto> region = locationQueryPort.findRegionById(regionId);
        if (region.isEmpty()) {
            throw PharmacyErrors.invalidLocation("Region not found: " + regionId);
        }
        Optional<DistrictDto> district = locationQueryPort.findDistrictById(districtId);
        if (district.isEmpty()) {
            throw PharmacyErrors.invalidLocation("District not found: " + districtId);
        }
        if (!locationQueryPort.isDistrictInRegion(districtId, regionId)) {
            throw PharmacyErrors.invalidLocation(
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

    private PharmacyDtos.PharmacyPublicDto toPublicDto(PharmacyBranch b) {
        return new PharmacyDtos.PharmacyPublicDto(
                b.getId(),
                b.getName(),
                b.getDescription(),
                b.getPhone(),
                b.getRegionId(),
                regionName(b.getRegionId()),
                b.getDistrictId(),
                districtName(b.getDistrictId()),
                b.getAddress(),
                b.getWorkingHours()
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

    private PharmacyDtos.PharmacyBranchDto toOwnerDto(PharmacyBranch b) {
        return new PharmacyDtos.PharmacyBranchDto(
                b.getId(),
                b.getProviderUserId(),
                b.getName(),
                b.getDescription(),
                b.getPhone(),
                b.getRegionId(),
                b.getDistrictId(),
                b.getAddress(),
                b.getWorkingHours(),
                b.getApprovalStatus(),
                b.getRejectionReason(),
                b.getCreatedAt(),
                b.getUpdatedAt()
        );
    }

    private PharmacyDtos.PharmacyModerationDto toModerationDto(PharmacyBranch b) {
        return new PharmacyDtos.PharmacyModerationDto(
                b.getId(),
                b.getProviderUserId(),
                b.getName(),
                b.getDescription(),
                b.getPhone(),
                b.getRegionId(),
                b.getDistrictId(),
                b.getAddress(),
                b.getWorkingHours(),
                b.getApprovalStatus(),
                b.getRejectionReason(),
                b.getReviewedBy(),
                b.getReviewedAt(),
                b.isOwnerBlocked(),
                b.getCreatedAt(),
                b.getUpdatedAt()
        );
    }
}
