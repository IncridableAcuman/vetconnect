package com.vetconnect.livestock.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockListing;
import com.vetconnect.livestock.domain.LivestockListingDetails;
import com.vetconnect.livestock.domain.LivestockListingFilter;
import com.vetconnect.livestock.domain.LivestockListingPage;
import com.vetconnect.livestock.domain.LivestockListingRepository;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import com.vetconnect.livestock.domain.LivestockSort;
import com.vetconnect.livestock.domain.LivestockType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import net.coobird.thumbnailator.Thumbnails;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class LivestockListingServiceTest {

    private static final UUID OWNER = UUID.randomUUID();
    private static final UUID OTHER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();

    private InMemoryListingRepo listingRepo;
    private InMemoryPhotoRepo photoRepo;
    private FakeStorage storage;
    private FakeLocation location;
    private final List<com.vetconnect.shared.audit.AdminAuditEvent> auditEvents = new ArrayList<>();
    private LivestockListingService service;

    @BeforeEach
    void setUp() {
        listingRepo = new InMemoryListingRepo();
        photoRepo = new InMemoryPhotoRepo();
        storage = new FakeStorage();
        location = new FakeLocation();
        auditEvents.clear();
        service = new LivestockListingService(
                listingRepo, photoRepo, storage, location, auditEvents::add);
    }

    @Test
    void createStartsPendingOwnerFromServer() {
        LivestockDtos.LivestockOwnerDto created = service.createListing(OWNER, createCmd("Qoramol"));
        assertThat(created.moderationStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(created.listingStatus()).isEqualTo(LivestockListingStatus.ACTIVE);
        assertThat(created.ownerUserId()).isEqualTo(OWNER);
        assertThat(created.currency()).isEqualTo("UZS");
    }

    @Test
    void ownershipEnforcedAndNoIdor() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        assertThatThrownBy(() -> service.getMyListing(OTHER, c.id())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyListing(OTHER, c.id(), updateCmd("x"))).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyListingStatus(OTHER, c.id(), LivestockListingStatus.SOLD)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.resubmitMyListing(OTHER, c.id())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.addPhoto(OTHER, c.id(), "image/png", png())).isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.listMyListings(OTHER, 0, 20).totalElements()).isZero();
    }

    @Test
    void regionDistrictConsistencyValidated() {
        LivestockDtos.CreateLivestockCommand bad = createCmd("x", UUID.randomUUID(), DISTRICT);
        assertThatThrownBy(() -> service.createListing(OWNER, bad)).isInstanceOf(BusinessException.class);
        location.districts.clear();
        assertThatThrownBy(() -> service.createListing(OWNER, createCmd("x"))).isInstanceOf(BusinessException.class);
    }

    @Test
    void sensitiveEditReapprovalAndNonSensitiveStatusNoReapproval() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        service.approve(c.id(), ADMIN);
        assertThat(service.getPublicById(c.id())).isNotNull();

        // non-sensitive listing status change keeps approval + public
        service.updateMyListingStatus(OWNER, c.id(), LivestockListingStatus.SOLD);
        assertThat(service.listMyListings(OWNER, 0, 20).items().get(0).moderationStatus()).isEqualTo(ApprovalStatus.APPROVED);

        // sensitive edit -> PENDING + hidden
        service.updateMyListing(OWNER, c.id(), updateCmd("Qoramol yangi"));
        assertThat(service.listMyListings(OWNER, 0, 20).items().get(0).moderationStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThatThrownBy(() -> service.getPublicById(c.id())).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void publicVisibilityRules() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        assertThat(service.listPublic(LivestockListingFilter.none(), 0, 20, LivestockSort.DEFAULT).totalElements()).isZero();
        service.approve(c.id(), ADMIN);
        assertThat(service.listPublic(LivestockListingFilter.none(), 0, 20, LivestockSort.DEFAULT).totalElements()).isEqualTo(1);

        service.updateMyListingStatus(OWNER, c.id(), LivestockListingStatus.INACTIVE);
        assertThatThrownBy(() -> service.getPublicById(c.id())).isInstanceOf(ResourceNotFoundException.class);
        service.updateMyListingStatus(OWNER, c.id(), LivestockListingStatus.ACTIVE);
        assertThat(service.getPublicById(c.id())).isNotNull();

        service.suspendByOwner(OWNER); // blocked owner hidden
        assertThatThrownBy(() -> service.getPublicById(c.id())).isInstanceOf(ResourceNotFoundException.class);
        service.restoreByOwner(OWNER);
        assertThat(service.getPublicById(c.id())).isNotNull();
    }

    @Test
    void publicDtoHasNoInternalFields() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        service.approve(c.id(), ADMIN);
        LivestockDtos.LivestockPublicDto dto = service.getPublicById(c.id());
        String s = dto.toString();
        assertThat(s).doesNotContain("ownerUserId", "moderationStatus", "rejectionReason", "reviewedBy",
                "reviewedAt", "isOwnerBlocked", "deletedAt", "storageKey");
    }

    @Test
    void adminModerationAndPort() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        // owner cannot moderate self
        assertThatThrownBy(() -> service.approve(c.id(), OWNER)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reject(c.id(), OWNER, "reason ok")).isInstanceOf(BusinessException.class);

        service.reject(c.id(), ADMIN, "not a real listing");
        assertThat(service.listForModeration(ApprovalStatus.REJECTED, 0, 20).totalElements()).isEqualTo(1);
        // resubmit
        service.resubmitMyListing(OWNER, c.id());
        assertThat(service.countPendingReview()).isEqualTo(1);

        // port
        service.approveListing(c.id(), ADMIN);
        assertThat(listingRepo.findActiveById(c.id()).orElseThrow().getModerationStatus()).isEqualTo(ApprovalStatus.APPROVED);
        service.rejectListing(c.id(), ADMIN, "license issue");
        assertThat(listingRepo.findActiveById(c.id()).orElseThrow().getModerationStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(auditEvents)
                .extracting(com.vetconnect.shared.audit.AdminAuditEvent::action)
                .contains(
                        com.vetconnect.shared.audit.AdminAuditAction.APPROVE,
                        com.vetconnect.shared.audit.AdminAuditAction.REJECT);
        assertThat(auditEvents)
                .allSatisfy(event -> assertThat(event.targetType())
                        .isEqualTo(com.vetconnect.shared.audit.AdminAuditTargetType.LIVESTOCK_LISTING));
    }

    @Test
    void softDeleteHidesListingAndBlocksFurtherOwnerOperations() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        service.approve(c.id(), ADMIN);
        assertThat(service.getPublicById(c.id())).isNotNull();

        // another user cannot delete it (standard 404, listing untouched)
        assertThatThrownBy(() -> service.deleteMyListing(OTHER, c.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.getPublicById(c.id())).isNotNull();

        service.deleteMyListing(OWNER, c.id());

        // deleted: gone from owner list/detail and public, immutable afterwards
        assertThat(service.listMyListings(OWNER, 0, 20).totalElements()).isZero();
        assertThatThrownBy(() -> service.getMyListing(OWNER, c.id())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getPublicById(c.id())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyListing(OWNER, c.id(), updateCmd("edited")))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyListingStatus(OWNER, c.id(), LivestockListingStatus.SOLD))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.resubmitMyListing(OWNER, c.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.deleteMyListing(OWNER, c.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(listingRepo.findActiveByOwner(OWNER, 0, 20).totalElements()).isZero();
    }

    @Test
    void ownerListPageSizeIsClampedToFifty() {
        service.createListing(OWNER, createCmd("Qoramol"));
        assertThat(service.listMyListings(OWNER, 0, 500).size()).isEqualTo(50);
        assertThat(service.listMyListings(OWNER, 0, 0).size()).isEqualTo(1);
    }

    @Test
    void ownerStatsAggregateListingAndModerationCounts() {
        LivestockDtos.LivestockOwnerDto approved = service.createListing(OWNER, createCmd("Approved"));
        service.createListing(OWNER, createCmd("Pending"));
        LivestockDtos.LivestockOwnerDto sold = service.createListing(OWNER, createCmd("Sold"));
        LivestockDtos.LivestockOwnerDto rejected = service.createListing(OWNER, createCmd("Rejected"));
        LivestockDtos.LivestockOwnerDto deleted = service.createListing(OWNER, createCmd("Deleted"));
        service.approve(approved.id(), ADMIN);
        service.updateMyListingStatus(OWNER, sold.id(), LivestockListingStatus.SOLD);
        service.reject(rejected.id(), ADMIN, "not acceptable");
        service.deleteMyListing(OWNER, deleted.id());

        LivestockDtos.LivestockOwnerStats stats = service.getOwnerStats(OWNER);

        assertThat(stats.total()).isEqualTo(4);
        assertThat(stats.active()).isEqualTo(3); // listingStatus ACTIVE (approved + pending + rejected)
        assertThat(stats.pending()).isEqualTo(2); // moderation PENDING (pending + sold)
        assertThat(stats.sold()).isEqualTo(1);
        assertThat(stats.rejected()).isEqualTo(1);
    }

    @Test
    void rejectRequiresMeaningfulReason() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        assertThatThrownBy(() -> service.reject(c.id(), ADMIN, "  ")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reject(c.id(), ADMIN, "no")).isInstanceOf(BusinessException.class);
    }

    @Test
    void maxFivePhotosOrderingPrimaryAndAuthorization() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        UUID listingId = c.id();
        List<UUID> ids = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            ids.add(service.addPhoto(OWNER, listingId, "image/png", png()).id());
        }
        assertThatThrownBy(() -> service.addPhoto(OWNER, listingId, "image/png", png()))
                .isInstanceOf(BusinessException.class);
        // first photo primary
        assertThat(service.listMyListings(OWNER, 0, 20).items().get(0).photos().get(0).primary()).isTrue();

        // reorder
        List<UUID> reversed = new ArrayList<>(ids);
        java.util.Collections.reverse(reversed);
        List<LivestockDtos.LivestockPhotoDto> ordered = service.reorderPhotos(OWNER, listingId, reversed);
        assertThat(ordered.get(0).id()).isEqualTo(ids.get(4));

        // set primary
        service.setPrimaryPhoto(OWNER, listingId, ids.get(0));
        assertThat(service.listMyListings(OWNER, 0, 20).items().get(0).photos().stream()
                .filter(LivestockDtos.LivestockPhotoDto::primary).map(LivestockDtos.LivestockPhotoDto::id).toList())
                .containsExactly(ids.get(0));

        // remove + authorization
        service.removePhoto(OWNER, listingId, ids.get(0));
        assertThat(service.listMyListings(OWNER, 0, 20).items().get(0).photos()).hasSize(4);
        assertThatThrownBy(() -> service.removePhoto(OTHER, listingId, ids.get(1))).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void reorderRejectsDuplicateMissingForeignAndNullIds() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        UUID first = service.addPhoto(OWNER, c.id(), "image/png", png()).id();
        UUID second = service.addPhoto(OWNER, c.id(), "image/png", png()).id();

        assertThatThrownBy(() -> service.reorderPhotos(OWNER, c.id(), List.of(first, first)))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reorderPhotos(OWNER, c.id(), List.of(first)))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reorderPhotos(OWNER, c.id(), List.of(first, UUID.randomUUID())))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reorderPhotos(OWNER, c.id(), java.util.Arrays.asList(first, null)))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reorderPhotos(OWNER, c.id(), null))
                .isInstanceOf(BusinessException.class);

        // a complete, unique permutation still works
        assertThat(service.reorderPhotos(OWNER, c.id(), List.of(second, first)))
                .extracting(LivestockDtos.LivestockPhotoDto::id)
                .containsExactly(second, first);
    }

    @Test
    void failedMetadataPersistenceRemovesStoredBinary() {
        FakeStorage failingStorage = new FakeStorage();
        InMemoryPhotoRepo failingRepo = new InMemoryPhotoRepo() {
            @Override
            public LivestockPhoto save(LivestockPhoto photo) {
                throw new IllegalStateException("metadata persistence failed");
            }
        };
        LivestockListingService failingService = new LivestockListingService(
                listingRepo, failingRepo, failingStorage, location, auditEvents::add);
        LivestockDtos.LivestockOwnerDto c = failingService.createListing(OWNER, createCmd("Qoramol"));

        assertThatThrownBy(() -> failingService.addPhoto(OWNER, c.id(), "image/png", png()))
                .isInstanceOf(IllegalStateException.class);
        assertThat(failingStorage.store).isEmpty();
        assertThat(failingStorage.deleted).hasSize(1);
    }

    @Test
    void invalidPhotoRejected() {
        LivestockDtos.LivestockOwnerDto c = service.createListing(OWNER, createCmd("Qoramol"));
        assertThatThrownBy(() -> service.addPhoto(OWNER, c.id(), "image/png", new byte[] {1, 2, 3}))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void restorePreservesSoldRejectedAndDeletedListings() {
        LivestockDtos.LivestockOwnerDto active = service.createListing(OWNER, createCmd("Active"));
        service.approve(active.id(), ADMIN);
        LivestockDtos.LivestockOwnerDto sold = service.createListing(OWNER, createCmd("Sold"));
        service.approve(sold.id(), ADMIN);
        service.updateMyListingStatus(OWNER, sold.id(), LivestockListingStatus.SOLD);
        LivestockDtos.LivestockOwnerDto rejected = service.createListing(OWNER, createCmd("Rejected"));
        service.reject(rejected.id(), ADMIN, "not acceptable");
        LivestockDtos.LivestockOwnerDto deleted = service.createListing(OWNER, createCmd("Deleted"));
        service.approve(deleted.id(), ADMIN);
        service.deleteMyListing(OWNER, deleted.id());

        service.suspendByOwner(OWNER);
        assertThatThrownBy(() -> service.getPublicById(active.id()))
                .isInstanceOf(ResourceNotFoundException.class);

        service.restoreByOwner(OWNER);

        assertThat(service.getPublicById(active.id())).isNotNull();
        assertThat(listingRepo.findActiveById(sold.id()).orElseThrow().getListingStatus())
                .isEqualTo(LivestockListingStatus.SOLD);
        assertThatThrownBy(() -> service.getPublicById(sold.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(listingRepo.findActiveById(rejected.id()).orElseThrow().getModerationStatus())
                .isEqualTo(ApprovalStatus.REJECTED);
        assertThatThrownBy(() -> service.getPublicById(rejected.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(listingRepo.findActiveById(deleted.id())).isEmpty();
    }

    // ---- helpers ----

    private static byte[] png() {
        try {
            BufferedImage img = new BufferedImage(10, 10, BufferedImage.TYPE_INT_ARGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        } catch (Exception ex) {
            throw new RuntimeException("Failed to create test PNG", ex);
        }
    }

    private static LivestockDtos.CreateLivestockCommand createCmd(String title) {
        return createCmd(title, REGION, DISTRICT);
    }

    private static LivestockDtos.CreateLivestockCommand createCmd(String title, UUID region, UUID district) {
        return new LivestockDtos.CreateLivestockCommand(
                title, "Tavsif", LivestockType.CATTLE, "Holstein", LivestockGender.FEMALE, 24, null,
                1, new BigDecimal("1000000"), "UZS", region, district, "12 Navoi", "+998901234567");
    }

    private static LivestockDtos.UpdateLivestockCommand updateCmd(String title) {
        return new LivestockDtos.UpdateLivestockCommand(
                title, "Tavsif", LivestockType.CATTLE, "Holstein", LivestockGender.FEMALE, 24, null,
                1, new BigDecimal("1000000"), "UZS", REGION, DISTRICT, "12 Navoi", "+998901234567");
    }

    // ---- fakes ----

    static final class FakeStorage implements LivestockPhotoStoragePort {
        final Map<String, byte[]> store = new HashMap<>();
        final Set<String> deleted = new HashSet<>();
        @Override public String store(UUID listingId, String contentType, byte[] content) {
            String key = "k-" + UUID.randomUUID(); store.put(key, content); return key;
        }
        @Override public Optional<StoredPhoto> load(String storageKey) {
            return Optional.ofNullable(store.get(storageKey)).map(c -> new StoredPhoto("image/png", c));
        }
        @Override public void delete(String storageKey) { store.remove(storageKey); deleted.add(storageKey); }
    }

    static final class FakeLocation implements LocationQueryPort {
        final List<RegionDto> regions = new ArrayList<>(List.of(new RegionDto(REGION, "UZ-TK", "Toshkent", "Toshkent")));
        final Set<UUID> districts = new HashSet<>(List.of(DISTRICT));
        @Override public List<RegionDto> findAllRegions() { return regions; }
        @Override public List<DistrictDto> findDistrictsByRegionId(UUID regionId) { return List.of(); }
        @Override public Optional<RegionDto> findRegionById(UUID regionId) { return regions.stream().filter(r -> r.id().equals(regionId)).findFirst(); }
        @Override public Optional<DistrictDto> findDistrictById(UUID districtId) {
            return districts.contains(districtId) ? Optional.of(new DistrictDto(DISTRICT, REGION, "TK", "Toshkent shahri", null)) : Optional.empty();
        }
        @Override public boolean isDistrictInRegion(UUID districtId, UUID regionId) { return REGION.equals(regionId) && districts.contains(districtId); }
    }

    static final class InMemoryListingRepo implements LivestockListingRepository {
        final List<LivestockListing> store = new ArrayList<>();
        @Override public LivestockListing save(LivestockListing l) { store.removeIf(x -> x.getId().equals(l.getId())); store.add(l); return l; }
        @Override public Optional<LivestockListing> findById(UUID id) { return store.stream().filter(l -> l.getId().equals(id)).findFirst(); }
        @Override public Optional<LivestockListing> findActiveById(UUID id) { return findById(id).filter(l -> l.getDeletedAt() == null); }
        @Override public LivestockListingPage findActiveByOwner(UUID owner, int page, int size) {
            List<LivestockListing> items = store.stream().filter(l -> l.getOwnerUserId().equals(owner)).filter(l -> l.getDeletedAt() == null).toList();
            return slice(items, page, size);
        }
        @Override public List<LivestockListing> findAllActiveByOwner(UUID owner) { return store.stream().filter(l -> l.getOwnerUserId().equals(owner)).filter(l -> l.getDeletedAt() == null).toList(); }
        @Override public com.vetconnect.livestock.domain.LivestockOwnerStats countOwnerStats(UUID owner) {
            List<LivestockListing> owned = findAllActiveByOwner(owner);
            return new com.vetconnect.livestock.domain.LivestockOwnerStats(
                    owned.size(),
                    owned.stream().filter(l -> l.getListingStatus() == LivestockListingStatus.ACTIVE).count(),
                    owned.stream().filter(l -> l.getModerationStatus() == ApprovalStatus.PENDING).count(),
                    owned.stream().filter(l -> l.getListingStatus() == LivestockListingStatus.SOLD).count(),
                    owned.stream().filter(l -> l.getModerationStatus() == ApprovalStatus.REJECTED).count());
        }
        @Override public long countActiveByOwner(UUID owner) { return findAllActiveByOwner(owner).size(); }
        @Override public Optional<LivestockListing> findPublicById(UUID id) {
            return findById(id).filter(LivestockListing::isPubliclyVisible);
        }
        @Override public LivestockListingPage findPublic(LivestockListingFilter f, int page, int size, LivestockSort sort) {
            return slice(store.stream().filter(LivestockListing::isPubliclyVisible).toList(), page, size);
        }
        @Override public LivestockListingPage findForModeration(ApprovalStatus status, Boolean deleted, int page, int size) {
            return slice(store.stream()
                    .filter(l -> deleted == null || (deleted ? l.getDeletedAt() != null : l.getDeletedAt() == null))
                    .filter(l -> status == null || l.getModerationStatus() == status).toList(), page, size);
        }
        @Override
        public long countPendingReview() { return store.stream().filter(l -> l.getDeletedAt() == null).filter(l -> l.getModerationStatus() == ApprovalStatus.PENDING).count(); }

        @Override
        public long countTotal() {
            return store.stream().filter(l -> l.getDeletedAt() == null).count();
        }

        @Override
        public long countByModerationStatus(ApprovalStatus status) {
            return store.stream()
                    .filter(l -> l.getDeletedAt() == null)
                    .filter(l -> l.getModerationStatus() == status)
                    .count();
        }

        @Override
        public long countByListingStatus(LivestockListingStatus status) {
            return store.stream()
                    .filter(l -> l.getDeletedAt() == null)
                    .filter(l -> l.getListingStatus() == status)
                    .count();
        }

        @Override
        public List<com.vetconnect.livestock.domain.DailyCount> countCreationsByDay(
                java.time.Instant from, java.time.Instant to) {
            return List.of();
        }

        private static LivestockListingPage slice(List<LivestockListing> items, int page, int size) {
            int from = Math.min(page * size, items.size()); int to = Math.min(from + size, items.size());
            return new LivestockListingPage(items.subList(from, to), items.size());
        }
    }
    static class InMemoryPhotoRepo implements LivestockPhotoRepository {
        final List<LivestockPhoto> store = new ArrayList<>();
        @Override public LivestockPhoto save(LivestockPhoto p) { store.removeIf(x -> x.getId().equals(p.getId())); store.add(p); return p; }
        @Override public Optional<LivestockPhoto> findById(UUID id) { return store.stream().filter(p -> p.getId().equals(id)).findFirst(); }
        @Override public List<LivestockPhoto> findByListingId(UUID listingId) { return store.stream().filter(p -> p.getListingId().equals(listingId)).sorted((a,b)->a.getDisplayOrder()-b.getDisplayOrder()).toList(); }
        @Override public List<LivestockPhoto> findByListingIds(java.util.Collection<UUID> listingIds) { return store.stream().filter(p -> listingIds.contains(p.getListingId())).sorted((a,b)->a.getDisplayOrder()-b.getDisplayOrder()).toList(); }
        @Override public long countByListingId(UUID listingId) { return store.stream().filter(p -> p.getListingId().equals(listingId)).count(); }
        @Override public void delete(LivestockPhoto p) { store.removeIf(x -> x.getId().equals(p.getId())); }
        @Override public void deleteByListingId(UUID listingId) { store.removeIf(p -> p.getListingId().equals(listingId)); }
        @Override public Set<String> findAllStorageKeys() { return store.stream().map(LivestockPhoto::getStorageKey).collect(java.util.stream.Collectors.toSet()); }
    }
}
