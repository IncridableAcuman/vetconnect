package com.vetconnect.moderation.infrastructure.persistence;

import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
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
