package com.vetconnect.veterinary.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import com.vetconnect.veterinary.domain.ApprovalStatus;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import com.vetconnect.veterinary.domain.VeterinaryProfileFilter;
import com.vetconnect.veterinary.domain.VeterinaryProfilePage;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import com.vetconnect.veterinary.domain.VeterinarySort;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class VeterinaryProfileServiceTest {

    private static final UUID PROVIDER = UUID.randomUUID();
    private static final UUID OTHER_PROVIDER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID OTHER_REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();

    private InMemoryVeterinaryProfileRepository repository;
    private FakeLocationQueryPort locationPort;
    private final List<com.vetconnect.shared.audit.AdminAuditEvent> auditEvents = new ArrayList<>();
    private VeterinaryProfileService service;

    @BeforeEach
    void setUp() {
        repository = new InMemoryVeterinaryProfileRepository();
        locationPort = new FakeLocationQueryPort();
        auditEvents.clear();
        service = new VeterinaryProfileService(repository, locationPort, auditEvents::add);
    }

    // ---------------- creation ----------------

    @Test
    void createMyProfileStartsPendingAndAssignsProviderFromServer() {
        VeterinaryDtos.VeterinaryProfileDto created =
                service.createMyProfile(PROVIDER, validCommand());

        assertThat(created.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(created.providerUserId()).isEqualTo(PROVIDER);
        assertThat(created.rejectionReason()).isNull();
        assertThat(repository.findActiveByProviderUserId(PROVIDER)).isPresent();
    }

    @Test
    void duplicateActiveProfileIsRejected() {
        service.createMyProfile(PROVIDER, validCommand());

        assertThatThrownBy(() -> service.createMyProfile(PROVIDER, validCommand()))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(409);
                    assertThat(ex.getErrorCode()).isEqualTo("DUPLICATE_VETERINARY_PROFILE");
                });
    }

    @Test
    void differentProvidersCanEachCreateOneProfile() {
        service.createMyProfile(PROVIDER, validCommand());
        service.createMyProfile(OTHER_PROVIDER, validCommand());

        assertThat(repository.findActiveByProviderUserId(PROVIDER)).isPresent();
        assertThat(repository.findActiveByProviderUserId(OTHER_PROVIDER)).isPresent();
    }

    // ---------------- ownership / IDOR ----------------

    @Test
    void ownProfileIsLoadedOnlyForAuthenticatedOwner() {
        service.createMyProfile(PROVIDER, validCommand());

        assertThat(service.getMyProfile(PROVIDER).providerUserId()).isEqualTo(PROVIDER);
        // Another provider cannot read or modify someone else's profile.
        assertThatThrownBy(() -> service.getMyProfile(OTHER_PROVIDER))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyProfile(OTHER_PROVIDER, validCommand()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.resubmitMyProfile(OTHER_PROVIDER))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void updatesOnlyTouchOwnProfile() {
        service.createMyProfile(PROVIDER, validCommand());
        VeterinaryProfile other = VeterinaryProfile.create(OTHER_PROVIDER, validDetails());
        repository.save(other);

        service.updateMyProfile(PROVIDER, commandWithDescription("my new description"));

        assertThat(service.getMyProfile(PROVIDER).description()).isEqualTo("my new description");
        assertThat(repository.findActiveByProviderUserId(OTHER_PROVIDER).orElseThrow().getDescription())
                .isEqualTo("Experienced cattle veterinarian");
    }

    // ---------------- moderation fields cannot be client-controlled ----------------

    @Test
    void providerCannotChangeApprovalStatusDirectly() {
        VeterinaryDtos.VeterinaryProfileDto created =
                service.createMyProfile(PROVIDER, validCommand());
        // No API on the service accepts moderation state; provider remains PENDING.
        assertThat(created.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);

        VeterinaryDtos.VeterinaryProfileDto updated =
                service.updateMyProfile(PROVIDER, validCommand());
        assertThat(updated.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    // ---------------- location validation ----------------

    @Test
    void unknownRegionIsRejected() {
        VeterinaryDtos.UpsertVeterinaryProfileCommand command = withLocation(
                UUID.randomUUID(), DISTRICT);

        assertThatThrownBy(() -> service.createMyProfile(PROVIDER, command))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(400);
                    assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR");
                });
    }

    @Test
    void unknownDistrictIsRejected() {
        VeterinaryDtos.UpsertVeterinaryProfileCommand command = withLocation(
                REGION, UUID.randomUUID());

        assertThatThrownBy(() -> service.createMyProfile(PROVIDER, command))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void districtMustBelongToRegion() {
        // district exists but in a different region
        locationPort.districtsByRegion.clear();
        VeterinaryDtos.UpsertVeterinaryProfileCommand command = withLocation(REGION, DISTRICT);

        assertThatThrownBy(() -> service.createMyProfile(PROVIDER, command))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR");
                });
    }

    @Test
    void locationConsistencyAlsoCheckedOnUpdate() {
        service.createMyProfile(PROVIDER, validCommand());
        locationPort.districtsByRegion.clear();

        assertThatThrownBy(() -> service.updateMyProfile(PROVIDER, validCommand()))
                .isInstanceOf(BusinessException.class);
    }

    // ---------------- sensitive edit reapproval ----------------

    @Test
    void sensitiveEditToApprovedProfileReturnsToPending() {
        VeterinaryProfile approved = approvedProfileFor(PROVIDER);

        service.updateMyProfile(PROVIDER, commandWithDescription("new marketing copy"));

        assertThat(approved.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    @Test
    void sensitiveEditRemovesProfileFromPublicDirectoryUntilReapproved() {
        VeterinaryProfile approved = approvedProfileFor(PROVIDER);
        UUID id = approved.getId();
        assertThat(service.getPublicById(id)).isNotNull();

        service.updateMyProfile(PROVIDER, commandWithDescription("changed after approval"));

        assertThatThrownBy(() -> service.getPublicById(id))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    // ---------------- public visibility ----------------

    @Test
    void publicVisibilityOnlyApprovedUnblockedNonDeleted() {
        VeterinaryProfile pending = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(pending);
        // pending not visible
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.listPublic(VeterinaryProfileFilter.none(), 0, 20, VeterinarySort.DEFAULT)
                .totalElements()).isZero();

        pending.approve(ADMIN, java.time.Instant.now());
        repository.save(pending);
        assertThat(service.getPublicById(pending.getId())).isNotNull();

        pending.markOwnerBlocked();
        repository.save(pending);
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);

        pending.markOwnerUnblocked();
        pending.softDelete(java.time.Instant.now());
        repository.save(pending);
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void publicDtoDoesNotExposeInternalModerationData() {
        VeterinaryProfile approved = approvedProfileFor(PROVIDER);

        VeterinaryDtos.VeterinarianPublicDto dto = service.getPublicById(approved.getId());

        // Record components are fixed; assert no moderation data leaks via serialized form.
        String json = dto.toString();
        assertThat(json).doesNotContain("rejectionReason", "reviewedBy", "reviewedAt",
                "providerUserId", "PENDING", "REJECTED", "ownerBlocked", "deletedAt");
    }

    // ---------------- admin moderation ----------------

    @Test
    void approveRequiresAdminReviewerDistinctFromOwner() {
        VeterinaryProfile profile = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(profile);

        // provider cannot approve own profile even if it invoked the service
        assertThatThrownBy(() -> service.approve(profile.getId(), PROVIDER))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getStatus().value()).isEqualTo(403));

        VeterinaryDtos.VeterinaryModerationDto result = service.approve(profile.getId(), ADMIN);
        assertThat(result.approvalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(result.reviewedBy()).isEqualTo(ADMIN);
        assertThat(result.reviewedAt()).isNotNull();
        assertThat(auditEvents).singleElement().satisfies(event -> {
            assertThat(event.targetType())
                    .isEqualTo(com.vetconnect.shared.audit.AdminAuditTargetType.VETERINARIAN_PROFILE);
            assertThat(event.action())
                    .isEqualTo(com.vetconnect.shared.audit.AdminAuditAction.APPROVE);
            assertThat(event.metadata())
                    .containsEntry("previousStatus", "PENDING")
                    .containsEntry("newStatus", "APPROVED");
        });
    }

    @Test
    void rejectRequiresMeaningfulReasonAndRecordsReviewer() {
        VeterinaryProfile profile = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(profile);

        assertThatThrownBy(() -> service.reject(profile.getId(), ADMIN, " "))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.reject(profile.getId(), ADMIN, ""))
                .isInstanceOf(BusinessException.class);

        VeterinaryDtos.VeterinaryModerationDto result =
                service.reject(profile.getId(), ADMIN, "professional title not verifiable");
        assertThat(result.approvalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(result.rejectionReason()).isEqualTo("professional title not verifiable");
        assertThat(result.reviewedBy()).isEqualTo(ADMIN);
        assertThat(result.reviewedAt()).isNotNull();
    }

    @Test
    void rejectedProfileCanBeResubmittedAfterEdit() {
        VeterinaryProfile profile = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(profile);
        service.reject(profile.getId(), ADMIN, "insufficient information provided");

        service.updateMyProfile(PROVIDER, commandWithDescription("now with full documentation"));
        VeterinaryDtos.VeterinaryProfileDto resubmitted = service.resubmitMyProfile(PROVIDER);

        assertThat(resubmitted.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(resubmitted.rejectionReason()).isNull();
    }

    @Test
    void resubmitOnlyAllowedForRejectedProfiles() {
        VeterinaryProfile profile = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(profile);

        assertThatThrownBy(() -> service.resubmitMyProfile(PROVIDER))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION"));
    }

    @Test
    void moderationDetailExposesFullInternalStateForAdmin() {
        VeterinaryProfile profile = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(profile);
        service.reject(profile.getId(), ADMIN, "documentation missing");

        VeterinaryDtos.VeterinaryModerationDto dto = service.getForModeration(profile.getId());

        assertThat(dto.providerUserId()).isEqualTo(PROVIDER);
        assertThat(dto.rejectionReason()).isEqualTo("documentation missing");
        assertThat(dto.reviewedBy()).isEqualTo(ADMIN);
        assertThat(dto.reviewedAt()).isNotNull();
    }

    @Test
    void moderationQueueFiltersByStatus() {
        VeterinaryProfile pending = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(pending);
        VeterinaryProfile rejected = VeterinaryProfile.create(OTHER_PROVIDER, validDetails());
        repository.save(rejected);
        rejected.reject(ADMIN, "not a veterinarian", java.time.Instant.now());
        repository.save(rejected);

        PageResponse<VeterinaryDtos.VeterinaryModerationDto> pendingPage =
                service.listForModeration(ApprovalStatus.PENDING, 0, 20);
        assertThat(pendingPage.totalElements()).isEqualTo(1);
        assertThat(pendingPage.items().getFirst().approvalStatus()).isEqualTo(ApprovalStatus.PENDING);

        PageResponse<VeterinaryDtos.VeterinaryModerationDto> all =
                service.listForModeration(null, 0, 20);
        assertThat(all.totalElements()).isEqualTo(2);

        assertThat(service.countPendingReview()).isEqualTo(1);
    }

    @Test
    void unknownProfileIsNotFound() {
        assertThatThrownBy(() -> service.approve(UUID.randomUUID(), ADMIN))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getForModeration(UUID.randomUUID()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void suspendAndRestoreByOwner() {
        VeterinaryProfile profile = approvedProfileFor(PROVIDER);
        assertThat(service.getPublicById(profile.getId())).isNotNull();

        service.suspendByOwner(PROVIDER);
        assertThatThrownBy(() -> service.getPublicById(profile.getId()))
                .isInstanceOf(ResourceNotFoundException.class);

        service.restoreByOwner(PROVIDER);
        assertThat(service.getPublicById(profile.getId())).isNotNull();
    }

    @Test
    void restoreDoesNotApproveRejectedProfile() {
        VeterinaryProfile rejected = VeterinaryProfile.create(PROVIDER, validDetails());
        repository.save(rejected);
        rejected.reject(ADMIN, "not a veterinarian", java.time.Instant.now());
        repository.save(rejected);

        service.suspendByOwner(PROVIDER);
        service.restoreByOwner(PROVIDER);

        VeterinaryProfile after = repository.findActiveByProviderUserId(PROVIDER).orElseThrow();
        assertThat(after.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThatThrownBy(() -> service.getPublicById(rejected.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void restoreSkipsSoftDeletedProfile() {
        VeterinaryProfile profile = approvedProfileFor(PROVIDER);
        service.suspendByOwner(PROVIDER);
        profile.softDelete(java.time.Instant.now());
        repository.save(profile);

        service.restoreByOwner(PROVIDER);

        assertThat(repository.findActiveByProviderUserId(PROVIDER)).isEmpty();
        // The deleted row was not even loaded, so its block marker is untouched.
        assertThat(repository.findById(profile.getId()).orElseThrow().isOwnerBlocked()).isTrue();
        assertThatThrownBy(() -> service.getPublicById(profile.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    // ---------------- helpers ----------------

    private VeterinaryProfile approvedProfileFor(UUID providerUserId) {
        VeterinaryProfile profile = VeterinaryProfile.create(providerUserId, validDetails());
        repository.save(profile);
        profile.approve(ADMIN, java.time.Instant.now());
        return repository.save(profile);
    }

    private static VeterinaryDtos.UpsertVeterinaryProfileCommand validCommand() {
        return commandWithDescription("Experienced cattle veterinarian");
    }

    private static VeterinaryDtos.UpsertVeterinaryProfileCommand commandWithDescription(String description) {
        return new VeterinaryDtos.UpsertVeterinaryProfileCommand(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 8,
                "Tashkent Veterinary Institute", description, "+998901234567",
                REGION, DISTRICT, "12 Navoi street"
        );
    }

    private static VeterinaryDtos.UpsertVeterinaryProfileCommand withLocation(UUID regionId, UUID districtId) {
        return new VeterinaryDtos.UpsertVeterinaryProfileCommand(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 8,
                null, null, "+998901234567", regionId, districtId, "12 Navoi street"
        );
    }

    private static com.vetconnect.veterinary.domain.VeterinaryProfileDetails validDetails() {
        return new com.vetconnect.veterinary.domain.VeterinaryProfileDetails(
                "Sardor", "Rahimov", "Dr. vet. med.", "Cattle", 8,
                "Tashkent Veterinary Institute", "Experienced cattle veterinarian",
                "+998901234567", REGION, DISTRICT, "12 Navoi street"
        );
    }

    // ---------------- fakes ----------------

    private static final class FakeLocationQueryPort implements LocationQueryPort {
        final List<RegionDto> regions = new ArrayList<>(List.of(
                new RegionDto(REGION, "UZ-TK", "Toshkent", "Toshkent"),
                new RegionDto(OTHER_REGION, "UZ-SA", "Samarqand", "Samarqand")
        ));
        final List<DistrictDto> districts = new ArrayList<>(List.of(
                new DistrictDto(DISTRICT, REGION, "TOSHKENT", "Toshkent shahri", "Toshkent")
        ));
        final java.util.Set<UUID> districtsByRegion = new java.util.HashSet<>(List.of(DISTRICT));

        @Override
        public List<RegionDto> findAllRegions() {
            return regions;
        }

        @Override
        public List<DistrictDto> findDistrictsByRegionId(UUID regionId) {
            return districts;
        }

        @Override
        public Optional<RegionDto> findRegionById(UUID regionId) {
            return regions.stream().filter(r -> r.id().equals(regionId)).findFirst();
        }

        @Override
        public Optional<DistrictDto> findDistrictById(UUID districtId) {
            return districts.stream().filter(d -> d.id().equals(districtId)).findFirst();
        }

        @Override
        public boolean isDistrictInRegion(UUID districtId, UUID regionId) {
            return REGION.equals(regionId) && districtsByRegion.contains(districtId);
        }
    }

    private static final class InMemoryVeterinaryProfileRepository implements VeterinaryProfileRepository {
        private final List<VeterinaryProfile> store = new ArrayList<>();

        @Override
        public VeterinaryProfile save(VeterinaryProfile profile) {
            store.removeIf(p -> p.getId().equals(profile.getId()));
            store.add(profile);
            return profile;
        }

        @Override
        public Optional<VeterinaryProfile> findById(UUID id) {
            return store.stream().filter(p -> p.getId().equals(id)).findFirst();
        }

        @Override
        public Optional<VeterinaryProfile> findActiveById(UUID id) {
            return findById(id).filter(p -> p.getDeletedAt() == null);
        }

        @Override
        public Optional<VeterinaryProfile> findActiveByProviderUserId(UUID providerUserId) {
            return store.stream()
                    .filter(p -> p.getProviderUserId().equals(providerUserId))
                    .filter(p -> p.getDeletedAt() == null)
                    .findFirst();
        }

        @Override
        public boolean existsActiveByProviderUserId(UUID providerUserId) {
            return findActiveByProviderUserId(providerUserId).isPresent();
        }

        @Override
        public VeterinaryProfilePage findPublic(
                VeterinaryProfileFilter filter,
                int page,
                int size,
                VeterinarySort sort
        ) {
            List<VeterinaryProfile> visible = store.stream().filter(VeterinaryProfile::isPubliclyVisible).toList();
            return new VeterinaryProfilePage(visible, visible.size());
        }

        @Override
        public VeterinaryProfilePage findForModeration(ApprovalStatus status, int page, int size) {
            return findForModeration(status, null, false, page, size);
        }

        @Override
        public VeterinaryProfilePage findForModeration(
                ApprovalStatus status,
                Boolean active,
                Boolean deleted,
                int page,
                int size
        ) {
            boolean wantDeleted = Boolean.TRUE.equals(deleted);
            List<VeterinaryProfile> items = store.stream()
                    .filter(p -> wantDeleted ? p.getDeletedAt() != null : p.getDeletedAt() == null)
                    .filter(p -> status == null || p.getApprovalStatus() == status)
                    .filter(p -> active == null || p.isActive() == active)
                    .toList();
            return new VeterinaryProfilePage(items, items.size());
        }

        @Override
        public long countTotal() {
            return store.stream().filter(p -> p.getDeletedAt() == null).count();
        }

        @Override
        public long countByApprovalStatus(ApprovalStatus status) {
            return store.stream()
                    .filter(p -> p.getDeletedAt() == null)
                    .filter(p -> p.getApprovalStatus() == status)
                    .count();
        }
    }
}
