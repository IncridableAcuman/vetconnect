package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.livestock.domain.LivestockListing;
import com.vetconnect.livestock.domain.LivestockListingFilter;
import com.vetconnect.livestock.domain.LivestockListingPage;
import com.vetconnect.livestock.domain.LivestockListingRepository;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.livestock.domain.LivestockOwnerStats;
import com.vetconnect.livestock.domain.LivestockSort;
import com.vetconnect.livestock.domain.LivestockType;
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
class LivestockListingRepositoryAdapter implements LivestockListingRepository {

    private final SpringDataLivestockListingRepository repository;

    LivestockListingRepositoryAdapter(SpringDataLivestockListingRepository repository) {
        this.repository = repository;
    }

    @Override
    public LivestockListing save(LivestockListing listing) {
        return repository.save(listing);
    }

    @Override
    public Optional<LivestockListing> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public Optional<LivestockListing> findActiveById(UUID id) {
        return repository.findByIdAndDeletedAtIsNull(id);
    }

    @Override
    public LivestockListingPage findActiveByOwner(UUID ownerUserId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.ASC, "id")));
        Page<LivestockListing> result = repository.findAll(byOwner(ownerUserId), pageable);
        return new LivestockListingPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public List<LivestockListing> findAllActiveByOwner(UUID ownerUserId) {
        return repository.findByOwnerUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(ownerUserId);
    }

    @Override
    public long countActiveByOwner(UUID ownerUserId) {
        return repository.countByOwnerUserIdAndDeletedAtIsNull(ownerUserId);
    }

    @Override
    public LivestockOwnerStats countOwnerStats(UUID ownerUserId) {
        return new LivestockOwnerStats(
                repository.countByOwnerUserIdAndDeletedAtIsNull(ownerUserId),
                repository.countByOwnerAndListingStatus(ownerUserId, LivestockListingStatus.ACTIVE),
                repository.countByOwnerAndModerationStatus(ownerUserId, com.vetconnect.livestock.domain.ApprovalStatus.PENDING),
                repository.countByOwnerAndListingStatus(ownerUserId, LivestockListingStatus.SOLD),
                repository.countByOwnerAndModerationStatus(ownerUserId, com.vetconnect.livestock.domain.ApprovalStatus.REJECTED)
        );
    }

    @Override
    public Optional<LivestockListing> findPublicById(UUID id) {
        Specification<LivestockListing> spec = (root, query, cb) -> cb.and(
                cb.equal(root.get("id"), id),
                cb.equal(root.get("moderationStatus"), ApprovalStatus.APPROVED),
                cb.equal(root.get("listingStatus"), LivestockListingStatus.ACTIVE),
                cb.isFalse(root.get("ownerBlocked")),
                cb.isNull(root.get("deletedAt")));
        return repository.findOne(spec);
    }

    @Override
    public LivestockListingPage findPublic(
            LivestockListingFilter filter,
            int page,
            int size,
            LivestockSort sort
    ) {
        Specification<LivestockListing> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("moderationStatus"), ApprovalStatus.APPROVED));
            predicates.add(cb.equal(root.get("listingStatus"), LivestockListingStatus.ACTIVE));
            predicates.add(cb.isFalse(root.get("ownerBlocked")));
            predicates.add(cb.isNull(root.get("deletedAt")));

            if (hasText(filter.name())) {
                String like = "%" + escapeLike(filter.name().trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.like(cb.lower(root.get("title")), like));
            }
            if (filter.livestockType() != null) {
                predicates.add(cb.equal(root.get("livestockType"), filter.livestockType()));
            }
            if (hasText(filter.breed())) {
                predicates.add(cb.equal(cb.lower(root.get("breed")),
                        filter.breed().trim().toLowerCase(Locale.ROOT)));
            }
            if (filter.gender() != null) {
                predicates.add(cb.equal(root.get("gender"), filter.gender()));
            }
            if (filter.minAgeMonths() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.<Integer>get("ageInMonths"), filter.minAgeMonths()));
            }
            if (filter.maxAgeMonths() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.<Integer>get("ageInMonths"), filter.maxAgeMonths()));
            }
            if (filter.minPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.<java.math.BigDecimal>get("price"), filter.minPrice()));
            }
            if (filter.maxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.<java.math.BigDecimal>get("price"), filter.maxPrice()));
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
        Page<LivestockListing> result = repository.findAll(spec, pageable);
        return new LivestockListingPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public LivestockListingPage findForModeration(
            ApprovalStatus status, Boolean deleted, int page, int size) {
        Specification<LivestockListing> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (deleted == null) {
                // no deletion filter
            } else if (deleted) {
                predicates.add(cb.isNotNull(root.get("deletedAt")));
            } else {
                predicates.add(cb.isNull(root.get("deletedAt")));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("moderationStatus"), status));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Sort sort = Sort.by(Sort.Direction.ASC, "createdAt").and(Sort.by(Sort.Direction.ASC, "id"));
        Pageable pageable = PageRequest.of(page, size, sort);
        Page<LivestockListing> result = repository.findAll(spec, pageable);
        return new LivestockListingPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public long countPendingReview() {
        return repository.count((root, query, cb) -> cb.and(
                cb.equal(root.get("moderationStatus"), ApprovalStatus.PENDING),
                cb.isNull(root.get("deletedAt"))));
    }

    @Override
    public long countTotal() {
        return repository.countTotal();
    }

    @Override
    public long countByModerationStatus(ApprovalStatus status) {
        return repository.countByModerationStatus(status);
    }

    @Override
    public long countByListingStatus(LivestockListingStatus status) {
        return repository.countByListingStatus(status);
    }

    @Override
    public List<com.vetconnect.livestock.domain.DailyCount> countCreationsByDay(
            java.time.Instant from, java.time.Instant to) {
        return repository.countCreationsByDay(from, to).stream()
                .map(row -> new com.vetconnect.livestock.domain.DailyCount(
                        toLocalDate(row[0]), ((Number) row[1]).longValue()))
                .toList();
    }

    private static java.time.LocalDate toLocalDate(Object value) {
        if (value instanceof java.time.LocalDate localDate) {
            return localDate;
        }
        if (value instanceof java.sql.Date date) {
            return date.toLocalDate();
        }
        return java.time.LocalDate.parse(value.toString());
    }

    private static Specification<LivestockListing> byOwner(UUID ownerUserId) {
        return (root, query, cb) -> cb.and(
                cb.equal(root.get("ownerUserId"), ownerUserId),
                cb.isNull(root.get("deletedAt")));
    }

    private static Sort toSort(LivestockSort sort) {
        LivestockSort effective = sort == null ? LivestockSort.DEFAULT : sort;
        Sort.Direction direction = effective.ascending() ? Sort.Direction.ASC : Sort.Direction.DESC;
        return Sort.by(direction, effective.field()).and(Sort.by(Sort.Direction.ASC, "id"));
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
