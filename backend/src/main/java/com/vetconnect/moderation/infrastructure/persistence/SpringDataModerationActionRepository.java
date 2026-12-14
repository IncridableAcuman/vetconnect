package com.vetconnect.moderation.infrastructure.persistence;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Spring Data access to audit rows. Only find operations are used by the adapter;
 * there is no update/delete path.
 */
interface SpringDataModerationActionRepository
        extends JpaRepository<ModerationActionJpaEntity, UUID>,
        JpaSpecificationExecutor<ModerationActionJpaEntity> {

    /**
     * Audit rows grouped by UTC day and action type. Each row is
     * {@code [java.sql.Date day, String action, Long count]}.
     */
    @Query(value = """
            SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
                   action_type,
                   count(*) AS total
            FROM moderation_actions
            WHERE created_at >= :from AND created_at < :to
            GROUP BY 1, 2
            ORDER BY 1, 2
            """, nativeQuery = true)
    List<Object[]> countByDayAndAction(@Param("from") Instant from, @Param("to") Instant to);
}
