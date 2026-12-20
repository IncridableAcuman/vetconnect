package com.vetconnect.pharmacy.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.pharmacy.domain.ApprovalStatus;
import com.vetconnect.pharmacy.domain.PharmacyBranch;
import com.vetconnect.pharmacy.domain.PharmacyBranchDetails;
import com.vetconnect.pharmacy.domain.PharmacyBranchFilter;
import com.vetconnect.pharmacy.domain.PharmacyBranchPage;
import com.vetconnect.pharmacy.domain.PharmacyBranchRepository;
import com.vetconnect.pharmacy.domain.PharmacySort;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PharmacyBranchServiceTest {

    private static final UUID PROVIDER = UUID.randomUUID();
    private static final UUID OTHER_PROVIDER = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();
    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();

    private InMemoryPharmacyBranchRepository repository;
    private FakeLocationQueryPort locationPort;
    private final List<com.vetconnect.shared.audit.AdminAuditEvent> auditEvents = new ArrayList<>();
    private PharmacyBranchService service;

    @BeforeEach
    void setUp() {
        repository = new InMemoryPharmacyBranchRepository();
        locationPort = new FakeLocationQueryPort();
        auditEvents.clear();
        service = new PharmacyBranchService(repository, locationPort, auditEvents::add);
    }

    // ---------------- creation ----------------

    @Test
    void createBranchStartsPendingAndAssignsProviderFromServer() {
        PharmacyDtos.PharmacyBranchDto created =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));

        assertThat(created.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(created.providerUserId()).isEqualTo(PROVIDER);
        assertThat(created.rejectionReason()).isNull();
        assertThat(repository.findAllActiveByProviderUserId(PROVIDER)).hasSize(1);
    }

    @Test
    void oneProviderCanCreateMultipleBranches() {
        PharmacyDtos.PharmacyBranchDto first =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        PharmacyDtos.PharmacyBranchDto second =
                service.createBranch(PROVIDER, validCommand("Yunusobod filiali"));

        assertThat(first.id()).isNotEqualTo(second.id());
        assertThat(service.listMyBranches(PROVIDER, 0, 20).totalElements()).isEqualTo(2);
        assertThat(repository.countActiveByProviderUserId(PROVIDER)).isEqualTo(2);
    }

    @Test
    void branchIdsAreScopedToTheirOwner() {
        PharmacyDtos.PharmacyBranchDto first =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        PharmacyDtos.PharmacyBranchDto second =
                service.createBranch(PROVIDER, validCommand("Yunusobod filiali"));

        // Both ids resolve to distinct branches for the owner.
        assertThat(service.getMyBranch(PROVIDER, first.id()).name()).isEqualTo("Markaziy dorixona");
        assertThat(service.getMyBranch(PROVIDER, second.id()).name()).isEqualTo("Yunusobod filiali");
    }

    // ---------------- ownership / IDOR ----------------

    @Test
    void otherProviderCannotReadOrModifyAnotherProvidersBranch() {
        PharmacyDtos.PharmacyBranchDto branch =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));

        assertThat(service.listMyBranches(OTHER_PROVIDER, 0, 20).totalElements()).isZero();
        assertThatThrownBy(() -> service.getMyBranch(OTHER_PROVIDER, branch.id()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyBranch(
                OTHER_PROVIDER, branch.id(), validCommand("stolen")))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.resubmitMyBranch(OTHER_PROVIDER, branch.id()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void duplicateBranchNamesAreAllowedBecauseNoNameUniquenessIsRequired() {
        PharmacyDtos.PharmacyBranchDto first =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        PharmacyDtos.PharmacyBranchDto second =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));

        assertThat(first.id()).isNotEqualTo(second.id());
        assertThat(first.name()).isEqualTo(second.name());
        assertThat(service.listMyBranches(PROVIDER, 0, 20).totalElements()).isEqualTo(2);
    }

    @Test
    void updatingOneBranchDoesNotAffectAnother() {
        PharmacyDtos.PharmacyBranchDto first =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        PharmacyDtos.PharmacyBranchDto second =
                service.createBranch(PROVIDER, validCommand("Yunusobod filiali"));

        service.updateMyBranch(PROVIDER, first.id(), validCommand("Markaziy dorixona yangi"));

        assertThat(service.getMyBranch(PROVIDER, first.id()).name())
                .isEqualTo("Markaziy dorixona yangi");
        assertThat(service.getMyBranch(PROVIDER, second.id()).name())
                .isEqualTo("Yunusobod filiali");
    }

    // ---------------- moderation fields cannot be client-controlled ----------------

    @Test
    void providerCannotChangeApprovalStatusDirectly() {
        PharmacyDtos.PharmacyBranchDto created =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        assertThat(created.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);

        PharmacyDtos.PharmacyBranchDto updated =
                service.updateMyBranch(PROVIDER, created.id(), validCommand("Markaziy dorixona"));
        assertThat(updated.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
    }

    // ---------------- location validation ----------------

    @Test
    void unknownRegionIsRejected() {
        PharmacyDtos.UpsertPharmacyBranchCommand command = withLocation(UUID.randomUUID(), DISTRICT);

        assertThatThrownBy(() -> service.createBranch(PROVIDER, command))
                .isInstanceOfSatisfying(BusinessException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(400);
                    assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR");
                });
    }

    @Test
    void unknownDistrictIsRejected() {
        PharmacyDtos.UpsertPharmacyBranchCommand command = withLocation(REGION, UUID.randomUUID());

        assertThatThrownBy(() -> service.createBranch(PROVIDER, command))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void districtMustBelongToRegion() {
        locationPort.districtsByRegion.clear();

        assertThatThrownBy(() -> service.createBranch(PROVIDER, withLocation(REGION, DISTRICT)))
                .isInstanceOfSatisfying(BusinessException.class, ex ->
                        assertThat(ex.getErrorCode()).isEqualTo("VALIDATION_ERROR"));
    }

    @Test
    void locationConsistencyAlsoCheckedOnUpdate() {
        PharmacyDtos.PharmacyBranchDto branch =
                service.createBranch(PROVIDER, validCommand("Markaziy dorixona"));
        locationPort.districtsByRegion.clear();

        assertThatThrownBy(() -> service.updateMyBranch(
                PROVIDER, branch.id(), validCommand("Markaziy dorixona")))
                .isInstanceOf(BusinessException.class);
    }

    // ---------------- sensitive edit reapproval ----------------

    @Test
    void sensitiveEditToApprovedBranchReturnsToPendingAndHidesIt() {
        PharmacyBranch approved = approvedBranchFor(PROVIDER, "Markaziy dorixona");
        assertThat(service.getPublicById(approved.getId())).isNotNull();

        service.updateMyBranch(PROVIDER, approved.getId(), validCommand("Renamed"));

        assertThat(approved.getApprovalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThatThrownBy(() -> service.getPublicById(approved.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    // ---------------- public visibility ----------------

    @Test
    void publicDirectoryOnlyShowsApprovedUnblockedNonDeletedBranches() {
        PharmacyBranch pending = save(PharmacyBranch.create(PROVIDER, validDetails("Pending")));
        assertThat(service.listPublic(
                PharmacyBranchFilter.none(), 0, 20, PharmacySort.DEFAULT).totalElements()).isZero();
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);

        pending.approve(ADMIN, Instant.now());
        repository.save(pending);
        assertThat(service.getPublicById(pending.getId())).isNotNull();
        assertThat(service.listPublic(
                PharmacyBranchFilter.none(), 0, 20, PharmacySort.DEFAULT).totalElements())
                .isEqualTo(1);

        pending.markOwnerBlocked();
        repository.save(pending);
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);

        pending.markOwnerUnblocked();
        pending.softDelete(Instant.now());
        repository.save(pending);
        assertThatThrownBy(() -> service.getPublicById(pending.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void publicDtoDoesNotExposeInternalModerationData() {
        PharmacyBranch approved = approvedBranchFor(PROVIDER, "Markaziy dorixona");

        PharmacyDtos.PharmacyPublicDto dto = service.getPublicById(approved.getId());

        assertThat(dto.toString()).doesNotContain(
                "rejectionReason", "reviewedBy", "reviewedAt", "providerUserId",
                "PENDING", "REJECTED", "ownerBlocked", "deletedAt", "approvalStatus"
        );
    }

    // ---------------- admin moderation ----------------

    @Test
    void approveRequiresReviewerDistinctFromOwner() {
        PharmacyBranch branch = save(PharmacyBranch.create(PROVIDER, validDetails("Markaziy")));

        assertThatThrownBy(() -> service.approve(branch.getId(), PROVIDER))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getStatus().value()).isEqualTo(403));

        PharmacyDtos.PharmacyModerationDto result = service.approve(branch.getId(), ADMIN);
        assertThat(result.approvalStatus()).isEqualTo(ApprovalStatus.APPROVED);
        assertThat(result.reviewedBy()).isEqualTo(ADMIN);
        assertThat(result.reviewedAt()).isNotNull();
        assertThat(auditEvents).singleElement().satisfies(event -> {
            assertThat(event.targetType())
                    .isEqualTo(com.vetconnect.shared.audit.AdminAuditTargetType.PHARMACY_PROFILE);
            assertThat(event.action())
                    .isEqualTo(com.vetconnect.shared.audit.AdminAuditAction.APPROVE);
            assertThat(event.metadata())
                    .containsEntry("previousStatus", "PENDING")
                    .containsEntry("newStatus", "APPROVED");
        });
    }

    @Test
    void rejectRequiresMeaningfulReasonAndRecordsReviewer() {
        PharmacyBranch branch = save(PharmacyBranch.create(PROVIDER, validDetails("Markaziy")));

        assertThatThrownBy(() -> service.reject(branch.getId(), ADMIN, " "))
                .isInstanceOf(BusinessException.class);

        PharmacyDtos.PharmacyModerationDto result =
                service.reject(branch.getId(), ADMIN, "license could not be verified");
        assertThat(result.approvalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThat(result.rejectionReason()).isEqualTo("license could not be verified");
        assertThat(result.reviewedBy()).isEqualTo(ADMIN);
        assertThat(result.reviewedAt()).isNotNull();
    }

    @Test
    void rejectedBranchCanBeEditedAndResubmitted() {
        PharmacyBranch branch = save(PharmacyBranch.create(PROVIDER, validDetails("Markaziy")));
        service.reject(branch.getId(), ADMIN, "insufficient information provided");

        service.updateMyBranch(PROVIDER, branch.getId(), validCommand("Markaziy dorixona"));
        PharmacyDtos.PharmacyBranchDto resubmitted =
                service.resubmitMyBranch(PROVIDER, branch.getId());

        assertThat(resubmitted.approvalStatus()).isEqualTo(ApprovalStatus.PENDING);
        assertThat(resubmitted.rejectionReason()).isNull();
    }

    @Test
    void resubmitOnlyAllowedForRejectedBranches() {
        PharmacyBranch branch = save(PharmacyBranch.create(PROVIDER, validDetails("Markaziy")));

        assertThatThrownBy(() -> service.resubmitMyBranch(PROVIDER, branch.getId()))
                .isInstanceOfSatisfying(BusinessException.class, ex ->
                        assertThat(ex.getErrorCode()).isEqualTo("INVALID_STATE_TRANSITION"));
    }

    @Test
    void moderationQueueFiltersByStatusAndCountsPending() {
        save(PharmacyBranch.create(PROVIDER, validDetails("First")));
        PharmacyBranch rejected = save(PharmacyBranch.create(OTHER_PROVIDER, validDetails("Second")));
        rejected.reject(ADMIN, "not a pharmacy", Instant.now());
        repository.save(rejected);

        assertThat(service.listForModeration(ApprovalStatus.PENDING, 0, 20).totalElements())
                .isEqualTo(1);
        assertThat(service.listForModeration(null, 0, 20).totalElements()).isEqualTo(2);
        assertThat(service.countPendingReview()).isEqualTo(1);
    }

    @Test
    void unknownBranchIsNotFound() {
        assertThatThrownBy(() -> service.approve(UUID.randomUUID(), ADMIN))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getForModeration(UUID.randomUUID()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    // ---------------- moderation port ----------------

    @Test
    void suspendAndRestoreByOwnerAffectEveryBranchOfTheProvider() {
        PharmacyBranch first = approvedBranchFor(PROVIDER, "Markaziy dorixona");
        PharmacyBranch second = approvedBranchFor(PROVIDER, "Yunusobod filiali");
        PharmacyBranch other = approvedBranchFor(OTHER_PROVIDER, "Boshqa dorixona");

        service.suspendByOwner(PROVIDER);
        assertThatThrownBy(() -> service.getPublicById(first.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getPublicById(second.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
        // Another provider is unaffected.
        assertThat(service.getPublicById(other.getId())).isNotNull();

        service.restoreByOwner(PROVIDER);
        assertThat(service.getPublicById(first.getId())).isNotNull();
        assertThat(service.getPublicById(second.getId())).isNotNull();
    }

    @Test
    void restoreKeepsRejectedAndSoftDeletedBranchesHidden() {
        PharmacyBranch approved = approvedBranchFor(PROVIDER, "Approved");
        PharmacyBranch rejected = save(PharmacyBranch.create(PROVIDER, validDetails("Rejected")));
        service.reject(rejected.getId(), ADMIN, "license invalid");
        PharmacyBranch deleted = approvedBranchFor(PROVIDER, "Deleted");
        deleted.softDelete(Instant.now());
        repository.save(deleted);

        service.suspendByOwner(PROVIDER);
        service.restoreByOwner(PROVIDER);

        assertThat(service.getPublicById(approved.getId())).isNotNull();
        PharmacyBranch rejectedAfter = repository.findActiveById(rejected.getId()).orElseThrow();
        assertThat(rejectedAfter.getApprovalStatus()).isEqualTo(ApprovalStatus.REJECTED);
        assertThatThrownBy(() -> service.getPublicById(rejected.getId()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(repository.findActiveById(deleted.getId())).isEmpty();
    }

    @Test
    void portApproveAndRejectDelegateToDomainLifecycle() {
        PharmacyBranch branch = save(PharmacyBranch.create(PROVIDER, validDetails("Port")));

        service.approveBranch(branch.getId(), ADMIN);
        assertThat(repository.findActiveById(branch.getId()).orElseThrow().getApprovalStatus())
                .isEqualTo(ApprovalStatus.APPROVED);

        service.rejectBranch(branch.getId(), ADMIN, "license expired");
        assertThat(repository.findActiveById(branch.getId()).orElseThrow().getApprovalStatus())
                .isEqualTo(ApprovalStatus.REJECTED);
    }

    // ---------------- helpers ----------------

    private PharmacyBranch approvedBranchFor(UUID providerUserId, String name) {
        PharmacyBranch branch = save(PharmacyBranch.create(providerUserId, validDetails(name)));
        branch.approve(ADMIN, Instant.now());
        return repository.save(branch);
    }

    private PharmacyBranch save(PharmacyBranch branch) {
        return repository.save(branch);
    }

    private static PharmacyDtos.UpsertPharmacyBranchCommand validCommand(String name) {
        return new PharmacyDtos.UpsertPharmacyBranchCommand(
                name,
                "Veterinariya dorixonasi",
                "+998901234567",
                REGION,
                DISTRICT,
                "12 Navoi street",
                "09:00-21:00"
        );
    }

    private static PharmacyDtos.UpsertPharmacyBranchCommand withLocation(
            UUID regionId,
            UUID districtId
    ) {
        return new PharmacyDtos.UpsertPharmacyBranchCommand(
                "Markaziy dorixona",
                null,
                "+998901234567",
                regionId,
                districtId,
                "12 Navoi street",
                "09:00-21:00"
        );
    }

    private static PharmacyBranchDetails validDetails(String name) {
        return new PharmacyBranchDetails(
                name,
                "Veterinariya dorixonasi",
                "+998901234567",
                REGION,
                DISTRICT,
                "12 Navoi street",
                "09:00-21:00"
        );
    }

    // ---------------- fakes ----------------

    private static final class FakeLocationQueryPort implements LocationQueryPort {
        final List<RegionDto> regions = new ArrayList<>(List.of(
                new RegionDto(REGION, "UZ-TK", "Toshkent", "Toshkent")
        ));
        final List<DistrictDto> districts = new ArrayList<>(List.of(
                new DistrictDto(DISTRICT, REGION, "TOSHKENT", "Toshkent shahri", "Toshkent")
        ));
        final Set<UUID> districtsByRegion = new HashSet<>(List.of(DISTRICT));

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

    private static final class InMemoryPharmacyBranchRepository
            implements PharmacyBranchRepository {

        private final List<PharmacyBranch> store = new ArrayList<>();

        @Override
        public PharmacyBranch save(PharmacyBranch branch) {
            store.removeIf(b -> b.getId().equals(branch.getId()));
            store.add(branch);
            return branch;
        }

        @Override
        public Optional<PharmacyBranch> findById(UUID id) {
            return store.stream().filter(b -> b.getId().equals(id)).findFirst();
        }

        @Override
        public Optional<PharmacyBranch> findActiveById(UUID id) {
            return findById(id).filter(b -> b.getDeletedAt() == null);
        }

        @Override
        public PharmacyBranchPage findActiveByProviderUserId(
                UUID providerUserId,
                int page,
                int size
        ) {
            List<PharmacyBranch> items = store.stream()
                    .filter(b -> b.getProviderUserId().equals(providerUserId))
                    .filter(b -> b.getDeletedAt() == null)
                    .sorted(Comparator.comparing(PharmacyBranch::getId))
                    .toList();
            return slice(items, page, size);
        }

        @Override
        public List<PharmacyBranch> findAllActiveByProviderUserId(UUID providerUserId) {
            return store.stream()
                    .filter(b -> b.getProviderUserId().equals(providerUserId))
                    .filter(b -> b.getDeletedAt() == null)
                    .toList();
        }

        @Override
        public long countActiveByProviderUserId(UUID providerUserId) {
            return findAllActiveByProviderUserId(providerUserId).size();
        }

        @Override
        public PharmacyBranchPage findPublic(
                PharmacyBranchFilter filter,
                int page,
                int size,
                PharmacySort sort
        ) {
            List<PharmacyBranch> items = store.stream()
                    .filter(PharmacyBranch::isPubliclyVisible)
                    .filter(b -> filter.regionId() == null || filter.regionId().equals(b.getRegionId()))
                    .filter(b -> filter.districtId() == null || filter.districtId().equals(b.getDistrictId()))
                    .filter(b -> filter.name() == null
                            || b.getName().toLowerCase().contains(filter.name().toLowerCase()))
                    .toList();
            return slice(items, page, size);
        }

        @Override
        public PharmacyBranchPage findForModeration(
                ApprovalStatus status,
                int page,
                int size
        ) {
            return findForModeration(status, null, false, page, size);
        }

        @Override
        public PharmacyBranchPage findForModeration(
                ApprovalStatus status,
                Boolean active,
                Boolean deleted,
                int page,
                int size
        ) {
            boolean wantDeleted = Boolean.TRUE.equals(deleted);
            List<PharmacyBranch> items = store.stream()
                    .filter(b -> wantDeleted ? b.getDeletedAt() != null : b.getDeletedAt() == null)
                    .filter(b -> status == null || b.getApprovalStatus() == status)
                    .filter(b -> active == null || b.isActive() == active)
                    .toList();
            return slice(items, page, size);
        }

        @Override
        public long countTotal() {
            return store.stream().filter(b -> b.getDeletedAt() == null).count();
        }

        @Override
        public long countByApprovalStatus(ApprovalStatus status) {
            return store.stream()
                    .filter(b -> b.getDeletedAt() == null)
                    .filter(b -> b.getApprovalStatus() == status)
                    .count();
        }

        private static PharmacyBranchPage slice(List<PharmacyBranch> items, int page, int size) {
            int from = Math.min(page * size, items.size());
            int to = Math.min(from + size, items.size());
            return new PharmacyBranchPage(items.subList(from, to), items.size());
        }
    }
}
