package com.vetconnect.pharmacy.infrastructure.persistence;

import com.vetconnect.pharmacy.domain.ApprovalStatus;
import com.vetconnect.pharmacy.domain.PharmacyBranch;
import com.vetconnect.pharmacy.domain.PharmacyBranchFilter;
import com.vetconnect.pharmacy.domain.PharmacyBranchPage;
import com.vetconnect.pharmacy.domain.PharmacyBranchRepository;
import com.vetconnect.pharmacy.domain.PharmacySort;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

@Component
class PharmacyBranchRepositoryAdapter implements PharmacyBranchRepository {

    private final SpringDataPharmacyBranchRepository repository;

    PharmacyBranchRepositoryAdapter(SpringDataPharmacyBranchRepository repository) {
        this.repository = repository;
    }

    @Override
    public PharmacyBranch save(PharmacyBranch branch) {
        return repository.save(branch);
    }

    @Override
    public Optional<PharmacyBranch> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public Optional<PharmacyBranch> findActiveById(UUID id) {
        return repository.findByIdAndDeletedAtIsNull(id);
    }

    @Override
    public PharmacyBranchPage findActiveByProviderUserId(
            UUID providerUserId,
            int page,
            int size
    ) {
        Pageable pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.ASC, "id"))
        );
        Page<PharmacyBranch> result = repository.findAll(
                byProvider(providerUserId),
                pageable
        );
        return new PharmacyBranchPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public List<PharmacyBranch> findAllActiveByProviderUserId(UUID providerUserId) {
        return repository.findByProviderUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(providerUserId);
    }

    @Override
    public long countActiveByProviderUserId(UUID providerUserId) {
        return repository.countByProviderUserIdAndDeletedAtIsNull(providerUserId);
    }

    @Override
    public PharmacyBranchPage findPublic(
            PharmacyBranchFilter filter,
            int page,
            int size,
            PharmacySort sort
    ) {
        Specification<PharmacyBranch> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            // Public visibility: only APPROVED, operationally active, unblocked, non-deleted.
            predicates.add(cb.equal(root.get("approvalStatus"), ApprovalStatus.APPROVED));
            predicates.add(cb.isTrue(root.get("active")));
            predicates.add(cb.isFalse(root.get("ownerBlocked")));
            predicates.add(cb.isNull(root.get("deletedAt")));

            if (hasText(filter.name())) {
                String like = "%" + escapeLike(filter.name().trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.like(cb.lower(root.get("name")), like));
            }
            if (filter.regionId() != null) {
                predicates.add(cb.equal(root.get("regionId"), filter.regionId()));
            }
            if (filter.districtId() != null) {
                predicates.add(cb.equal(root.get("districtId"), filter.districtId()));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(page, size, toSort(sort));
        Page<PharmacyBranch> result = repository.findAll(spec, pageable);
        return new PharmacyBranchPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public PharmacyBranchPage findForModeration(ApprovalStatus status, int page, int size) {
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
        Specification<PharmacyBranch> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (Boolean.TRUE.equals(deleted)) {
                predicates.add(cb.isNotNull(root.get("deletedAt")));
            } else {
                predicates.add(cb.isNull(root.get("deletedAt")));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("approvalStatus"), status));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        // FIFO queue + stable id tiebreaker.
        Sort sort = Sort.by(Sort.Direction.ASC, "createdAt").and(Sort.by(Sort.Direction.ASC, "id"));
        Pageable pageable = PageRequest.of(page, size, sort);
        Page<PharmacyBranch> result = repository.findAll(spec, pageable);
        return new PharmacyBranchPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public long countTotal() {
        return repository.countTotal();
    }

    @Override
    public long countByApprovalStatus(ApprovalStatus status) {
        return repository.countByApprovalStatus(status);
    }

    private static Specification<PharmacyBranch> byProvider(UUID providerUserId) {
        return (root, query, cb) -> cb.and(
                cb.equal(root.get("providerUserId"), providerUserId),
                cb.isNull(root.get("deletedAt"))
        );
    }

    private static Sort toSort(PharmacySort sort) {
        PharmacySort effective = sort == null ? PharmacySort.DEFAULT : sort;
        Sort.Direction direction = effective.ascending() ? Sort.Direction.ASC : Sort.Direction.DESC;
        // Unique id tiebreaker guarantees stable, deterministic ordering across pages.
        return Sort.by(direction, effective.field()).and(Sort.by(Sort.Direction.ASC, "id"));
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String escapeLike(String value) {
        return value
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}
