package com.vetconnect.moderation.infrastructure.persistence;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/**
 * Spring Data access to audit rows. Only find operations are used by the adapter;
 * there is no update/delete path.
 */
interface SpringDataModerationActionRepository
        extends JpaRepository<ModerationActionJpaEntity, UUID>,
        JpaSpecificationExecutor<ModerationActionJpaEntity> {
}
