package com.vetconnect.moderation.infrastructure.persistence;

import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionDailyCount;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.moderation.domain.ModerationActionSearchCriteria;
import com.vetconnect.moderation.domain.ModerationActionSortField;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

/**
 * Persistence adapter for the append-only audit. New rows are inserted with
 * {@link EntityManager#persist} (never merge), so an existing id can never be
 * updated through this adapter. The domain repository interface exposes no
 * delete operation.
 */
@Component
class ModerationActionRepositoryAdapter implements ModerationActionRepository {

    private final SpringDataModerationActionRepository repository;
    private final EntityManager entityManager;

    ModerationActionRepositoryAdapter(
            SpringDataModerationActionRepository repository,
            EntityManager entityManager
    ) {
        this.repository = repository;
        this.entityManager = entityManager;
    }

    @Override
    public ModerationAction save(ModerationAction action) {
        entityManager.persist(toEntity(action));
        return action;
    }

    @Override
    public Optional<ModerationAction> findById(UUID id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    public List<ModerationAction> findRecent(int limit) {
        Sort sort = Sort.by(Sort.Direction.DESC, "createdAt")
                .and(Sort.by(Sort.Direction.DESC, "id"));
        return repository.findAll(PageRequest.of(0, limit, sort))
                .map(this::toDomain)
                .getContent();
    }

    @Override
    public List<ModerationAction> search(
            ModerationActionSearchCriteria criteria,
            ModerationActionSortField sortField,
            boolean ascending,
            int offset,
            int limit
    ) {
        int page = limit <= 0 ? 0 : offset / limit;
        PageRequest pageRequest = PageRequest.of(
                page,
                Math.max(limit, 1),
                Sort.by(ascending ? Sort.Direction.ASC : Sort.Direction.DESC, propertyOf(sortField))
                        .and(Sort.by(Sort.Direction.ASC, "id"))
        );
        return repository.findAll(specification(criteria), pageRequest)
                .map(this::toDomain)
                .getContent();
    }

    @Override
    public long countSearch(ModerationActionSearchCriteria criteria) {
        return repository.count(specification(criteria));
    }

    @Override
    public List<ModerationActionDailyCount> countByDayAndAction(
            java.time.Instant from, java.time.Instant to) {
        return repository.countByDayAndAction(from, to).stream()
                .map(row -> new ModerationActionDailyCount(
                        toLocalDate(row[0]),
                        com.vetconnect.shared.audit.AdminAuditAction.valueOf(row[1].toString()),
                        ((Number) row[2]).longValue()))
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

    /**
     * Builds predicates only for the filters that are present, so absent
     * filters never reach SQL as untyped {@code ? IS NULL} parameters.
     */
    private static Specification<ModerationActionJpaEntity> specification(
            ModerationActionSearchCriteria criteria
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (criteria.actorId() != null) {
                predicates.add(cb.equal(root.get("moderatorId"), criteria.actorId()));
            }
            if (criteria.action() != null) {
                predicates.add(cb.equal(root.get("action"), criteria.action()));
            }
            if (criteria.targetType() != null) {
                predicates.add(cb.equal(root.get("targetType"), criteria.targetType()));
            }
            if (criteria.targetId() != null) {
                predicates.add(cb.equal(root.get("targetId"), criteria.targetId()));
            }
            if (criteria.from() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), criteria.from()));
            }
            if (criteria.to() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), criteria.to()));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private static String propertyOf(ModerationActionSortField sortField) {
        return switch (sortField) {
            case CREATED_AT -> "createdAt";
            case ACTION -> "action";
            case TARGET_TYPE -> "targetType";
        };
    }

    private ModerationActionJpaEntity toEntity(ModerationAction action) {
        return new ModerationActionJpaEntity(
                action.getId(),
                action.getModeratorId(),
                action.getTargetType(),
                action.getTargetId(),
                action.getAction(),
                action.getReason(),
                action.getMetadata(),
                action.getCreatedAt()
        );
    }

    private ModerationAction toDomain(ModerationActionJpaEntity entity) {
        return ModerationAction.rehydrate(
                entity.getId(),
                entity.getModeratorId(),
                entity.getTargetType(),
                entity.getTargetId(),
                entity.getAction(),
                entity.getReason(),
                entity.getMetadata(),
                entity.getCreatedAt()
        );
    }
}
