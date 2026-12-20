package com.vetconnect.livestock.application;

import com.vetconnect.livestock.api.LivestockModerationPort;
import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.livestock.domain.LivestockErrors;
import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockListing;
import com.vetconnect.livestock.domain.LivestockListingDetails;
import com.vetconnect.livestock.domain.LivestockListingFilter;
import com.vetconnect.livestock.domain.LivestockListingPage;
import com.vetconnect.livestock.domain.LivestockListingRepository;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.livestock.domain.LivestockOwnerStats;
import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import com.vetconnect.livestock.domain.LivestockSort;
import com.vetconnect.livestock.domain.LivestockType;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Livestock marketplace use cases.
 *
 * <p>Ownership always derived from server-side authenticated identity; owner id
 * never accepted from payloads. Only `USER`/`PROVIDER` owners create + manage
 * own listings; providers can't moderate; only `ADMIN` approve/reject (+ owner
 * can't review own); no client-controlled moderation/listing fields; region/
 * district validated via {@link LocationQueryPort}. Public = `APPROVED+ACTIVE` +
 * unblocked + non-deleted. Photos ≤5, owner-only management. No M06 dependency.
 */
@Service
public class LivestockListingService implements LivestockModerationPort {

    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> CURRENCY = Set.of(LivestockListingDetails.CURRENCY_UZS);

    private final LivestockListingRepository listingRepository;
    private final LivestockPhotoRepository photoRepository;
    private final LivestockPhotoStoragePort photoStorage;
    private final LocationQueryPort locationQueryPort;
    private final AdminAuditPort adminAuditPort;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public LivestockListingService(
            LivestockListingRepository listingRepository,
            LivestockPhotoRepository photoRepository,
            LivestockPhotoStoragePort photoStorage,
            LocationQueryPort locationQueryPort,
            AdminAuditPort adminAuditPort
    ) {
        this(listingRepository, photoRepository, photoStorage, locationQueryPort,
                adminAuditPort, NotificationPublisher.NO_OP);
    }

    @Autowired
    public LivestockListingService(
            LivestockListingRepository listingRepository,
            LivestockPhotoRepository photoRepository,
            LivestockPhotoStoragePort photoStorage,
            LocationQueryPort locationQueryPort,
            AdminAuditPort adminAuditPort,
            NotificationPublisher notificationPublisher
    ) {
        this.listingRepository = listingRepository;
        this.photoRepository = photoRepository;
        this.photoStorage = photoStorage;
        this.locationQueryPort = locationQueryPort;
        this.adminAuditPort = adminAuditPort;
        this.notificationPublisher = notificationPublisher;
    }

    // ---------------- owner use cases ----------------

    @Transactional
    public LivestockDtos.LivestockOwnerDto createListing(
            UUID ownerUserId,
            LivestockDtos.CreateLivestockCommand command
    ) {
        requireOwner(ownerUserId);
        LivestockListingDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        LivestockListing listing = LivestockListing.create(ownerUserId, details);
        listing = listingRepository.save(listing);
        notifyOwner(listing, "LIVESTOCK_CREATED", "LISTING",
                "Listing submitted",
                "Your livestock listing was submitted for review.",
                "livestock.created:" + listing.getId());
        return toOwnerDto(listing);
    }

    @Transactional(readOnly = true)
    public PageResponse<LivestockDtos.LivestockOwnerDto> listMyListings(UUID ownerUserId, int page, int size) {
        requireOwner(ownerUserId);
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        LivestockListingPage result = listingRepository.findActiveByOwner(ownerUserId, safePage, safeSize);
        MappingContext context = preload(result.items());
        List<LivestockDtos.LivestockOwnerDto> items = result.items().stream()
                .map(listing -> toOwnerDto(listing, context))
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public LivestockDtos.LivestockOwnerStats getOwnerStats(UUID ownerUserId) {
        requireOwner(ownerUserId);
        LivestockOwnerStats stats = listingRepository.countOwnerStats(ownerUserId);
        return new LivestockDtos.LivestockOwnerStats(
                stats.total(), stats.active(), stats.pending(), stats.sold(), stats.rejected());
    }

    @Transactional(readOnly = true)
    public LivestockDtos.LivestockOwnerDto getMyListing(UUID ownerUserId, UUID listingId) {
        requireOwner(ownerUserId);
        return toOwnerDto(findActiveOwned(ownerUserId, listingId));
    }

    @Transactional
    public LivestockDtos.LivestockOwnerDto updateMyListing(
            UUID ownerUserId,
            UUID listingId,
            LivestockDtos.UpdateLivestockCommand command
    ) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        LivestockListingDetails details = toDetails(command);
        validateLocation(details.regionId(), details.districtId());
        ApprovalStatus previousModeration = listing.getModerationStatus();
        listing.updateDetails(details); // sensitive-edit reapproval in domain
        LivestockListing saved = listingRepository.save(listing);
        if (previousModeration == ApprovalStatus.APPROVED
                && saved.getModerationStatus() == ApprovalStatus.PENDING) {
            notifyOwner(saved, "LIVESTOCK_SUBMITTED", "LISTING",
                    "Listing submitted for review",
                    "Your updated listing is awaiting moderation again.",
                    null);
        } else {
            notifyOwner(saved, "LIVESTOCK_UPDATED", "LISTING",
                    "Listing updated",
                    "Your livestock listing was updated.",
                    null);
        }
        return toOwnerDto(saved);
    }

    /** Non-sensitive listing-status change; no reapproval. */
    @Transactional
    public LivestockDtos.LivestockOwnerDto updateMyListingStatus(
            UUID ownerUserId,
            UUID listingId,
            LivestockListingStatus status
    ) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        listing.changeListingStatus(status);
        LivestockListing saved = listingRepository.save(listing);
        switch (saved.getListingStatus()) {
            case SOLD -> notifyOwner(saved, "LIVESTOCK_SOLD", "LISTING",
                    "Listing marked as sold",
                    "Your livestock listing was marked as sold and is hidden from the catalog.",
                    null);
            case INACTIVE -> notifyOwner(saved, "LIVESTOCK_DEACTIVATED", "LISTING",
                    "Listing deactivated",
                    "Your livestock listing was deactivated and is hidden from the catalog.",
                    null);
            case ACTIVE -> notifyOwner(saved, "LIVESTOCK_ACTIVATED", "LISTING",
                    "Listing activated",
                    "Your livestock listing is active again.",
                    null);
        }
        return toOwnerDto(saved);
    }

    @Transactional
    public LivestockDtos.LivestockOwnerDto resubmitMyListing(UUID ownerUserId, UUID listingId) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        listing.resubmit();
        LivestockListing saved = listingRepository.save(listing);
        notifyOwner(saved, "LIVESTOCK_SUBMITTED", "LISTING",
                "Listing submitted for review",
                "Your livestock listing was resubmitted for moderation.",
                null);
        return toOwnerDto(saved);
    }

    /**
     * Soft-deletes an owned listing. Afterwards it behaves as absent everywhere:
     * public queries, owner list/detail and every owner mutation return the
     * standard not-found outcome (photos are retained for audit cleanup).
     */
    @Transactional
    public void deleteMyListing(UUID ownerUserId, UUID listingId) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        listing.softDelete(Instant.now());
        LivestockListing saved = listingRepository.save(listing);
        notifyOwner(saved, "LIVESTOCK_DELETED", "LISTING",
                "Listing deleted",
                "Your livestock listing was deleted.",
                "livestock.deleted:" + saved.getId());
    }

    // ---------------- photos (owner-only, max 5, ordering, primary) ----------------

    @Transactional
    public LivestockDtos.LivestockPhotoDto addPhoto(
            UUID ownerUserId,
            UUID listingId,
            String declaredContentType,
            byte[] content
    ) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        if (photoRepository.countByListingId(listingId) >= LivestockPhoto.MAX_PHOTOS_PER_LISTING) {
            throw LivestockErrors.tooManyPhotos();
        }
        LivestockPhotoContentValidator.ValidatedPhoto validated = LivestockPhotoContentValidator.validateAndSanitize(declaredContentType, content);
        List<LivestockPhoto> existing = photoRepository.findByListingId(listingId);
        int nextOrder = existing.stream().mapToInt(LivestockPhoto::getDisplayOrder).max().orElse(-1) + 1;

        String storageKey = photoStorage.store(listingId, validated.contentType(), validated.content());
        try {
            boolean firstPrimary = existing.isEmpty();
            LivestockPhoto photo = new LivestockPhoto(
                    UUID.randomUUID(), listingId, storageKey, validated.contentType(), validated.content().length,
                    nextOrder, firstPrimary, Instant.now());
            photo = photoRepository.save(photo);
            listing.onPhotosChanged();
            listingRepository.save(listing);
            return toPhotoDto(listingId, photo);
        } catch (RuntimeException ex) {
            // compensate: remove orphaned binary if DB persistence failed
            photoStorage.delete(storageKey);
            throw ex;
        }
    }

    @Transactional
    public void removePhoto(UUID ownerUserId, UUID listingId, UUID photoId) {
        requireOwner(ownerUserId);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        LivestockPhoto photo = photoRepository.findById(photoId)
                .filter(p -> p.getListingId().equals(listingId))
                .orElseThrow(LivestockErrors::photoNotFound);
        photoRepository.delete(photo);
        photoStorage.delete(photo.getStorageKey()); // delete DB row first, then binary (orphan-safe)
        // renumber remaining + ensure a primary exists
        List<LivestockPhoto> remaining = photoRepository.findByListingId(listingId);
        renumber(remaining);
        if (photo.isPrimary() && !remaining.isEmpty()
                && remaining.stream().noneMatch(LivestockPhoto::isPrimary)) {
            remaining.get(0).markPrimary();
            photoRepository.save(remaining.get(0));
        }
        listing.onPhotosChanged();
        listingRepository.save(listing);
    }

    @Transactional
    public List<LivestockDtos.LivestockPhotoDto> reorderPhotos(
            UUID ownerUserId,
            UUID listingId,
            List<UUID> orderedPhotoIds
    ) {
        requireOwner(ownerUserId);
        findActiveOwned(ownerUserId, listingId);
        List<LivestockPhoto> photos = photoRepository.findByListingId(listingId);
        Map<UUID, LivestockPhoto> byId = photos.stream()
                .collect(Collectors.toMap(LivestockPhoto::getId, Function.identity()));
        if (orderedPhotoIds == null
                || orderedPhotoIds.size() != photos.size()
                || orderedPhotoIds.stream().anyMatch(Objects::isNull)
                || new HashSet<>(orderedPhotoIds).size() != photos.size()
                || !byId.keySet().containsAll(orderedPhotoIds)) {
            throw LivestockErrors.invalidPhoto("orderedPhotoIds must contain every photo exactly once");
        }
        List<LivestockPhoto> ordered = new ArrayList<>();
        for (UUID id : orderedPhotoIds) {
            ordered.add(byId.get(id));
        }
        renumber(ordered);
        ordered.forEach(photoRepository::save);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        listing.onPhotosChanged();
        listingRepository.save(listing);
        return ordered.stream().map(p -> toPhotoDto(listingId, p)).toList();
    }

    @Transactional
    public LivestockDtos.LivestockPhotoDto setPrimaryPhoto(UUID ownerUserId, UUID listingId, UUID photoId) {
        requireOwner(ownerUserId);
        findActiveOwned(ownerUserId, listingId);
        List<LivestockPhoto> photos = photoRepository.findByListingId(listingId);
        LivestockPhoto target = photos.stream()
                .filter(p -> p.getId().equals(photoId))
                .findFirst()
                .orElseThrow(LivestockErrors::photoNotFound);
        for (LivestockPhoto p : photos) {
            if (p.isPrimary() && !p.getId().equals(photoId)) {
                p.clearPrimary();
                photoRepository.save(p);
            }
        }
        target.markPrimary();
        target = photoRepository.save(target);
        LivestockListing listing = findActiveOwned(ownerUserId, listingId);
        listing.onPhotosChanged();
        listingRepository.save(listing);
        return toPhotoDto(listingId, target);
    }

    /** Load photo bytes for serving. Allowed if listing publicly visible OR requester is owner. */
    @Transactional(readOnly = true)
    public LivestockPhotoStoragePort.StoredPhoto loadPhoto(
            UUID listingId,
            UUID photoId,
            UUID requesterId,
            boolean requesterIsAdmin
    ) {
        LivestockListing listing = listingRepository.findActiveById(listingId)
                .orElseThrow(LivestockErrors::listingNotFound);
        LivestockPhoto photo = photoRepository.findById(photoId)
                .filter(p -> p.getListingId().equals(listingId))
                .orElseThrow(LivestockErrors::photoNotFound);
        boolean publicVisible = listing.isPubliclyVisible();
        boolean owner = requesterId != null && listing.isOwnedBy(requesterId);
        if (!publicVisible && !owner && !requesterIsAdmin) {
            // don't reveal existence of hidden listings' photos
            throw LivestockErrors.photoNotFound();
        }
        return photoStorage.load(photo.getStorageKey()).orElseThrow(LivestockErrors::photoNotFound);
    }

    // ---------------- public directory ----------------

    @Transactional(readOnly = true)
    public PageResponse<LivestockDtos.LivestockPublicDto> listPublic(
            LivestockListingFilter filter,
            int page,
            int size,
            LivestockSort sort
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        LivestockListingPage result = listingRepository.findPublic(
                filter == null ? LivestockListingFilter.none() : filter, safePage, safeSize,
                sort == null ? LivestockSort.DEFAULT : sort);
        MappingContext context = preload(result.items());
        List<LivestockDtos.LivestockPublicDto> items = result.items().stream()
                .map(listing -> toPublicDto(listing, context))
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public LivestockDtos.LivestockPublicDto getPublicById(UUID id) {
        // Visibility predicates are applied in the persistence layer; the
        // domain predicate stays as the single source of the same rule.
        LivestockListing listing = listingRepository.findPublicById(id)
                .filter(LivestockListing::isPubliclyVisible)
                .orElseThrow(LivestockErrors::listingNotFound);
        return toPublicDto(listing);
    }

    // ---------------- admin moderation ----------------

    @Transactional(readOnly = true)
    public PageResponse<LivestockDtos.LivestockModerationDto> listForModeration(
            ApprovalStatus status, int page, int size
    ) {
        return listForModeration(status, false, page, size);
    }

    @Transactional(readOnly = true)
    public PageResponse<LivestockDtos.LivestockModerationDto> listForModeration(
            ApprovalStatus status, Boolean deleted, int page, int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        LivestockListingPage result = listingRepository.findForModeration(
                status, deleted, safePage, safeSize);
        MappingContext context = preload(result.items());
        List<LivestockDtos.LivestockModerationDto> items = result.items().stream()
                .map(listing -> toModerationDto(listing, context))
                .toList();
        return pageResponse(items, safePage, safeSize, result.totalElements());
    }

    @Transactional(readOnly = true)
    public LivestockDtos.LivestockModerationDto getForModeration(UUID id) {
        return toModerationDto(loadActive(id));
    }

    @Transactional
    public LivestockDtos.LivestockModerationDto approve(UUID listingId, UUID reviewerId) {
        LivestockListing listing = loadActive(listingId);
        String previousStatus = listing.getModerationStatus().name();
        listing.approve(reviewerId, Instant.now());
        LivestockListing saved = listingRepository.save(listing);
        recordAudit(reviewerId, saved, AdminAuditAction.APPROVE, null, previousStatus);
        notifyOwner(saved, "LIVESTOCK_APPROVED", "MODERATION", "Listing approved",
                "Your listing was approved and is now publicly visible.",
                "livestock.approved:" + saved.getId() + ":" + saved.getReviewedAt().toEpochMilli());
        return toModerationDto(saved);
    }

    @Transactional
    public LivestockDtos.LivestockModerationDto reject(UUID listingId, UUID reviewerId, String reason) {
        LivestockListing listing = loadActive(listingId);
        String previousStatus = listing.getModerationStatus().name();
        listing.reject(reviewerId, reason, Instant.now());
        LivestockListing saved = listingRepository.save(listing);
        recordAudit(reviewerId, saved, AdminAuditAction.REJECT, saved.getRejectionReason(), previousStatus);
        notifyOwner(saved, "LIVESTOCK_REJECTED", "MODERATION", "Listing rejected",
                "Your listing was rejected."
                        + (saved.getRejectionReason() == null ? "" : " Reason: " + saved.getRejectionReason()),
                "livestock.rejected:" + saved.getId() + ":" + saved.getReviewedAt().toEpochMilli());
        return toModerationDto(saved);
    }

    /** ADMIN deactivation: hides the listing without changing moderation state. */
    @Transactional
    public LivestockDtos.LivestockModerationDto deactivateByAdmin(UUID listingId, UUID actorId) {
        LivestockListing listing = loadActive(listingId);
        String previousStatus = listing.getListingStatus().name();
        listing.changeListingStatus(LivestockListingStatus.INACTIVE);
        LivestockListing saved = listingRepository.save(listing);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.DEACTIVATE,
                Map.of("previousStatus", previousStatus, "newStatus", "INACTIVE"));
        notifyOwner(saved, "LIVESTOCK_DEACTIVATED", "MODERATION", "Listing deactivated",
                "Your livestock listing was deactivated by an administrator.", null);
        return toModerationDto(saved);
    }

    /** ADMIN activation: makes a non-deleted listing ACTIVE again. */
    @Transactional
    public LivestockDtos.LivestockModerationDto activateByAdmin(UUID listingId, UUID actorId) {
        LivestockListing listing = loadActive(listingId);
        String previousStatus = listing.getListingStatus().name();
        listing.changeListingStatus(LivestockListingStatus.ACTIVE);
        LivestockListing saved = listingRepository.save(listing);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.ACTIVATE,
                Map.of("previousStatus", previousStatus, "newStatus", "ACTIVE"));
        notifyOwner(saved, "LIVESTOCK_ACTIVATED", "MODERATION", "Listing activated",
                "Your livestock listing was activated by an administrator.", null);
        return toModerationDto(saved);
    }

    /** ADMIN soft delete. The listing disappears from owner and public views. */
    @Transactional
    public void softDeleteByAdmin(UUID listingId, UUID actorId) {
        LivestockListing listing = loadActive(listingId);
        listing.softDelete(Instant.now());
        LivestockListing saved = listingRepository.save(listing);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.SOFT_DELETE,
                Map.of("previousStatus", saved.getModerationStatus().name(), "newStatus", "DELETED"));
        notifyOwner(saved, "LIVESTOCK_DELETED", "MODERATION", "Listing deleted",
                "Your livestock listing was removed by an administrator.", null);
    }

    /** ADMIN restore of a soft-deleted listing; moderation/listing status is preserved. */
    @Transactional
    public LivestockDtos.LivestockModerationDto restoreByAdmin(UUID listingId, UUID actorId) {
        LivestockListing listing = listingRepository.findById(listingId)
                .orElseThrow(LivestockErrors::listingNotFound);
        listing.restore();
        LivestockListing saved = listingRepository.save(listing);
        recordLifecycleAudit(actorId, saved, AdminAuditAction.RESTORE,
                Map.of("previousStatus", "DELETED", "newStatus", saved.getModerationStatus().name()));
        notifyOwner(saved, "LIVESTOCK_RESTORED", "MODERATION", "Listing restored",
                "Your livestock listing was restored by an administrator.", null);
        return toModerationDto(saved);
    }

    private void notifyOwner(
            LivestockListing listing,
            String type,
            String category,
            String title,
            String message,
            String dedupeKey
    ) {
        notificationPublisher.publish(new NotificationEvent(
                listing.getOwnerUserId(),
                type,
                category,
                title,
                message,
                "LIVESTOCK_LISTING",
                listing.getId().toString(),
                type.endsWith("_DELETED")
                        ? "/profile/listings"
                        : "/profile/listings/" + listing.getId(),
                dedupeKey
        ));
    }

    private void recordLifecycleAudit(
            UUID actorId,
            LivestockListing listing,
            AdminAuditAction action,
            Map<String, String> metadata
    ) {
        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.LIVESTOCK_LISTING,
                listing.getId(),
                action,
                null,
                metadata
        ));
    }

    private void recordAudit(
            UUID reviewerId,
            LivestockListing listing,
            AdminAuditAction action,
            String reason,
            String previousStatus
    ) {
        adminAuditPort.record(new AdminAuditEvent(
                reviewerId,
                AdminAuditTargetType.LIVESTOCK_LISTING,
                listing.getId(),
                action,
                reason,
                Map.of(
                        "previousStatus", previousStatus,
                        "newStatus", listing.getModerationStatus().name()
                )
        ));
    }

    // ---------------- LivestockModerationPort (M06; transactional) ----------------

    @Override
    @Transactional
    public void approveListing(UUID listingId, UUID reviewerId) {
        approve(listingId, reviewerId);
    }

    @Override
    @Transactional
    public void rejectListing(UUID listingId, UUID reviewerId, String reason) {
        reject(listingId, reviewerId, reason);
    }

    @Override
    @Transactional
    public void suspendByOwner(UUID ownerUserId) {
        for (LivestockListing listing : listingRepository.findAllActiveByOwner(ownerUserId)) {
            if (!listing.isOwnerBlocked()) {
                listing.markOwnerBlocked();
                listingRepository.save(listing);
            }
        }
    }

    @Override
    @Transactional
    public void restoreByOwner(UUID ownerUserId) {
        // Only undo a suspension caused by an account block. Listing status
        // (SOLD/ACTIVE), moderation status (REJECTED) and soft-deletion are
        // never changed by restore.
        for (LivestockListing listing : listingRepository.findAllActiveByOwner(ownerUserId)) {
            if (listing.isOwnerBlocked()) {
                listing.markOwnerUnblocked();
                listingRepository.save(listing);
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public long countPendingReview() {
        return listingRepository.countPendingReview();
    }

    @Override
    @Transactional(readOnly = true)
    public ModerationStats moderationStats() {
        return new ModerationStats(
                listingRepository.countTotal(),
                listingRepository.countByModerationStatus(ApprovalStatus.PENDING),
                listingRepository.countByModerationStatus(ApprovalStatus.APPROVED),
                listingRepository.countByListingStatus(LivestockListingStatus.SOLD),
                listingRepository.countByListingStatus(LivestockListingStatus.ACTIVE),
                listingRepository.countByModerationStatus(ApprovalStatus.REJECTED));
    }

    @Override
    @Transactional(readOnly = true)
    public List<DailyCount> listingCreations(Instant from, Instant to) {
        return listingRepository.countCreationsByDay(from, to).stream()
                .map(row -> new DailyCount(row.date(), row.count()))
                .toList();
    }

    // ---------------- helpers ----------------

    private LivestockListing findActiveOwned(UUID ownerUserId, UUID listingId) {
        return listingRepository.findActiveById(listingId)
                .filter(listing -> listing.isOwnedBy(ownerUserId))
                .orElseThrow(LivestockErrors::listingNotFound);
    }

    private LivestockListing loadActive(UUID id) {
        return listingRepository.findActiveById(id).orElseThrow(LivestockErrors::listingNotFound);
    }

    private void validateLocation(UUID regionId, UUID districtId) {
        Optional<RegionDto> region = locationQueryPort.findRegionById(regionId);
        if (region.isEmpty()) {
            throw LivestockErrors.invalidLocation("Region not found: " + regionId);
        }
        Optional<DistrictDto> district = locationQueryPort.findDistrictById(districtId);
        if (district.isEmpty()) {
            throw LivestockErrors.invalidLocation("District not found: " + districtId);
        }
        if (!locationQueryPort.isDistrictInRegion(districtId, regionId)) {
            throw LivestockErrors.invalidLocation("District does not belong to the selected region");
        }
    }

    private void renumber(List<LivestockPhoto> photos) {
        for (int i = 0; i < photos.size(); i++) {
            photos.get(i).setDisplayOrder(i);
            photoRepository.save(photos.get(i));
        }
    }

    private static void requireOwner(UUID ownerUserId) {
        if (ownerUserId == null) {
            throw new BusinessException("UNAUTHORIZED", HttpStatus.UNAUTHORIZED, "Authentication is required");
        }
    }

    private LivestockListingDetails toDetails(LivestockDtos.CreateLivestockCommand c) {
        return details(c.title(), c.description(), c.livestockType(), c.breed(), c.gender(), c.ageInMonths(),
                c.weightKg(), c.quantity(), c.price(), c.currency(), c.regionId(), c.districtId(), c.address(), c.contactPhone());
    }

    private LivestockListingDetails toDetails(LivestockDtos.UpdateLivestockCommand c) {
        return details(c.title(), c.description(), c.livestockType(), c.breed(), c.gender(), c.ageInMonths(),
                c.weightKg(), c.quantity(), c.price(), c.currency(), c.regionId(), c.districtId(), c.address(), c.contactPhone());
    }

    private LivestockListingDetails details(
            String title, String description, LivestockType type, String breed, LivestockGender gender,
            Integer ageInMonths, BigDecimal weightKg, int quantity, BigDecimal price, String currency,
            UUID regionId, UUID districtId, String address, String contactPhone
    ) {
        // MVP currency UZS only; default UZS when omitted.
        String effectiveCurrency = (currency == null || currency.isBlank())
                ? LivestockListingDetails.CURRENCY_UZS : currency.trim().toUpperCase();
        if (!CURRENCY.contains(effectiveCurrency)) {
            throw LivestockErrors.invalidDetails("currency must be UZS");
        }
        return new LivestockListingDetails(
                title, description, type, breed, gender, ageInMonths, weightKg, quantity, price,
                effectiveCurrency, regionId, districtId, address, contactPhone);
    }

    private static int clampSize(int size) {
        if (size < 1) return 1;
        return Math.min(size, MAX_PAGE_SIZE);
    }

    private static <T> PageResponse<T> pageResponse(List<T> items, int page, int size, long total) {
        int totalPages = size == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PageResponse<>(items, page, size, total, totalPages, page + 1 < totalPages, page > 0);
    }

    // ---- mapping ----

    private LivestockDtos.LivestockPhotoDto toPhotoDto(UUID listingId, LivestockPhoto p) {
        return new LivestockDtos.LivestockPhotoDto(
                p.getId(),
                "/api/v1/livestock/" + listingId + "/photos/" + p.getId(),
                p.getDisplayOrder(),
                p.isPrimary());
    }

    /**
     * Batch-loads what a page mapping needs: all photos in one query, region
     * names in one query, and district names grouped per distinct region (at
     * most the number of regions in the page). Before this, mapping N listings
     * issued 3N extra queries (one photo query and two location queries each).
     */
    private MappingContext preload(List<LivestockListing> listings) {
        if (listings.isEmpty()) {
            return MappingContext.empty();
        }
        List<UUID> listingIds = listings.stream().map(LivestockListing::getId).distinct().toList();
        Map<UUID, List<LivestockPhoto>> photosByListing =
                photoRepository.findByListingIds(listingIds).stream()
                        .collect(Collectors.groupingBy(
                                LivestockPhoto::getListingId,
                                LinkedHashMap::new,
                                Collectors.toList()));
        Map<UUID, String> regionNames = locationQueryPort.findAllRegions().stream()
                .collect(Collectors.toMap(RegionDto::id, RegionDto::nameUz, (first, ignored) -> first));
        Map<UUID, String> districtNames = new HashMap<>();
        listings.stream()
                .map(LivestockListing::getRegionId)
                .filter(Objects::nonNull)
                .distinct()
                .forEach(regionId -> locationQueryPort.findDistrictsByRegionId(regionId)
                        .forEach(district -> districtNames.put(district.id(), district.nameUz())));
        return new MappingContext(photosByListing, regionNames, districtNames);
    }

    private List<LivestockDtos.LivestockPhotoDto> photos(UUID listingId, MappingContext context) {
        return context.photos(listingId).stream()
                .map(p -> toPhotoDto(listingId, p)).toList();
    }

    private LivestockDtos.LivestockPublicDto toPublicDto(LivestockListing l) {
        return toPublicDto(l, preload(List.of(l)));
    }

    private LivestockDtos.LivestockPublicDto toPublicDto(LivestockListing l, MappingContext context) {
        return new LivestockDtos.LivestockPublicDto(
                l.getId(), l.getTitle(), l.getDescription(), l.getLivestockType(), l.getBreed(), l.getGender(),
                l.getAgeInMonths(), l.getWeightKg(), l.getQuantity(), l.getPrice(), l.getCurrency(),
                l.getRegionId(), context.regionName(l.getRegionId()),
                l.getDistrictId(), context.districtName(l.getDistrictId()),
                l.getAddress(), l.getContactPhone(), l.getListingStatus(), photos(l.getId(), context),
                l.getCreatedAt(), l.getUpdatedAt());
    }

    private LivestockDtos.LivestockOwnerDto toOwnerDto(LivestockListing l) {
        return toOwnerDto(l, preload(List.of(l)));
    }

    private LivestockDtos.LivestockOwnerDto toOwnerDto(LivestockListing l, MappingContext context) {
        return new LivestockDtos.LivestockOwnerDto(
                l.getId(), l.getOwnerUserId(), l.getTitle(), l.getDescription(), l.getLivestockType(), l.getBreed(),
                l.getGender(), l.getAgeInMonths(), l.getWeightKg(), l.getQuantity(), l.getPrice(), l.getCurrency(),
                l.getRegionId(), l.getDistrictId(), l.getAddress(), l.getContactPhone(),
                l.getModerationStatus(), l.getListingStatus(), l.getRejectionReason(), photos(l.getId(), context),
                l.getCreatedAt(), l.getUpdatedAt());
    }

    private LivestockDtos.LivestockModerationDto toModerationDto(LivestockListing l) {
        return toModerationDto(l, preload(List.of(l)));
    }

    private LivestockDtos.LivestockModerationDto toModerationDto(
            LivestockListing l,
            MappingContext context
    ) {
        return new LivestockDtos.LivestockModerationDto(
                l.getId(), l.getOwnerUserId(), l.getTitle(), l.getDescription(), l.getLivestockType(), l.getBreed(),
                l.getGender(), l.getAgeInMonths(), l.getWeightKg(), l.getQuantity(), l.getPrice(), l.getCurrency(),
                l.getRegionId(), l.getDistrictId(), l.getAddress(), l.getContactPhone(),
                l.getModerationStatus(), l.getListingStatus(), l.getRejectionReason(),
                l.getReviewedBy(), l.getReviewedAt(), l.isOwnerBlocked(), l.getDeletedAt(), photos(l.getId(), context),
                l.getCreatedAt(), l.getUpdatedAt());
    }

    private record MappingContext(
            Map<UUID, List<LivestockPhoto>> photosByListing,
            Map<UUID, String> regionNames,
            Map<UUID, String> districtNames
    ) {

        static MappingContext empty() {
            return new MappingContext(Map.of(), Map.of(), Map.of());
        }

        List<LivestockPhoto> photos(UUID listingId) {
            return photosByListing.getOrDefault(listingId, List.of());
        }

        String regionName(UUID regionId) {
            return regionId == null ? null : regionNames.get(regionId);
        }

        String districtName(UUID districtId) {
            return districtId == null ? null : districtNames.get(districtId);
        }
    }
}
