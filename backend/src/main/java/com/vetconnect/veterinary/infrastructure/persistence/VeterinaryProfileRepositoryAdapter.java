package com.vetconnect.veterinary.infrastructure.persistence;

import com.vetconnect.veterinary.domain.ApprovalStatus;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import com.vetconnect.veterinary.domain.VeterinaryProfileFilter;
import com.vetconnect.veterinary.domain.VeterinaryProfilePage;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import com.vetconnect.veterinary.domain.VeterinarySort;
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
class VeterinaryProfileRepositoryAdapter implements VeterinaryProfileRepository {

    private final SpringDataVeterinaryProfileRepository repository;

    VeterinaryProfileRepositoryAdapter(SpringDataVeterinaryProfileRepository repository) {
        this.repository = repository;
    }

    @Override
    public VeterinaryProfile save(VeterinaryProfile profile) {
        return repository.save(profile);
    }

    @Override
    public Optional<VeterinaryProfile> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public Optional<VeterinaryProfile> findActiveById(UUID id) {
        return repository.findByIdAndDeletedAtIsNull(id);
    }

    @Override
    public Optional<VeterinaryProfile> findActiveByProviderUserId(UUID providerUserId) {
        return repository.findByProviderUserIdAndDeletedAtIsNull(providerUserId);
    }

    @Override
    public boolean existsActiveByProviderUserId(UUID providerUserId) {
        return repository.existsByProviderUserIdAndDeletedAtIsNull(providerUserId);
    }

    @Override
    public VeterinaryProfilePage findPublic(
            VeterinaryProfileFilter filter,
            int page,
            int size,
            VeterinarySort sort
    ) {
        Specification<VeterinaryProfile> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            // Public visibility: only APPROVED, operationally active, unblocked, non-deleted.
            predicates.add(cb.equal(root.get("approvalStatus"), ApprovalStatus.APPROVED));
            predicates.add(cb.isTrue(root.get("active")));
            predicates.add(cb.isFalse(root.get("ownerBlocked")));
            predicates.add(cb.isNull(root.get("deletedAt")));

            if (hasText(filter.name())) {
                String like = "%" + escapeLike(filter.name().trim().toLowerCase(Locale.ROOT)) + "%";
                Predicate firstName = cb.like(cb.lower(root.get("firstName")), like);
                Predicate lastName = cb.like(cb.lower(root.get("lastName")), like);
                Predicate fullName = cb.like(
                        cb.lower(cb.concat(cb.concat(root.get("firstName"), " "), root.get("lastName"))),
                        like
                );
                predicates.add(cb.or(firstName, lastName, fullName));
            }
            if (hasText(filter.specialization())) {
                predicates.add(cb.equal(
                        cb.lower(root.get("specialization")),
                        filter.specialization().trim().toLowerCase(Locale.ROOT)
                ));
            }
            if (filter.regionId() != null) {
                predicates.add(cb.equal(root.get("regionId"), filter.regionId()));
            }
            if (filter.districtId() != null) {
                predicates.add(cb.equal(root.get("districtId"), filter.districtId()));
            }
            if (filter.minExperienceYears() != null) {
                predicates.add(cb.greaterThanOrEqualTo(
                        root.get("experienceYears"), filter.minExperienceYears()));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(page, size, toSort(sort));
        Page<VeterinaryProfile> result = repository.findAll(spec, pageable);
        return new VeterinaryProfilePage(result.getContent(), result.getTotalElements());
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
        Specification<VeterinaryProfile> spec = (root, query, cb) -> {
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
        Page<VeterinaryProfile> result = repository.findAll(spec, pageable);
        return new VeterinaryProfilePage(result.getContent(), result.getTotalElements());
    }

    @Override
    public long countTotal() {
        return repository.countTotal();
    }

    @Override
    public long countByApprovalStatus(ApprovalStatus status) {
        return repository.countByApprovalStatus(status);
    }

    private static Sort toSort(VeterinarySort sort) {
        VeterinarySort effective = sort == null ? VeterinarySort.DEFAULT : sort;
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
