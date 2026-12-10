package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataProviderApplicationRepository
        extends JpaRepository<ProviderApplication, UUID> {

    boolean existsByUserIdAndStatus(UUID userId, ProviderApplicationStatus status);

    java.util.List<ProviderApplication> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Page<ProviderApplication> findByStatus(
            ProviderApplicationStatus status,
            Pageable pageable
    );

    long countByStatus(ProviderApplicationStatus status);

    long count();

    /**
     * Status/query filtered queue. The applicant text match uses a correlated
     * subquery because ProviderApplication stores only the applicant id (no
     * cross-aggregate JPA association).
     */
    @Query("""
            SELECT a FROM ProviderApplication a
            WHERE (:status IS NULL OR a.status = :status)
              AND (:pattern IS NULL OR EXISTS (
                    SELECT 1 FROM User u
                    WHERE u.id = a.userId
                      AND (LOWER(u.firstName) LIKE :pattern ESCAPE '!'
                           OR LOWER(u.lastName) LIKE :pattern ESCAPE '!'
                           OR LOWER(u.phoneNumber) LIKE :pattern ESCAPE '!'
                           OR LOWER(COALESCE(u.email, '')) LIKE :pattern ESCAPE '!')))
            """)
    Page<ProviderApplication> search(
            @Param("status") ProviderApplicationStatus status,
            @Param("pattern") String pattern,
            Pageable pageable);

    @Query("""
            SELECT count(a) FROM ProviderApplication a
            WHERE (:status IS NULL OR a.status = :status)
              AND (:pattern IS NULL OR EXISTS (
                    SELECT 1 FROM User u
                    WHERE u.id = a.userId
                      AND (LOWER(u.firstName) LIKE :pattern ESCAPE '!'
                           OR LOWER(u.lastName) LIKE :pattern ESCAPE '!'
                           OR LOWER(u.phoneNumber) LIKE :pattern ESCAPE '!'
                           OR LOWER(COALESCE(u.email, '')) LIKE :pattern ESCAPE '!')))
            """)
    long countSearch(
            @Param("status") ProviderApplicationStatus status,
            @Param("pattern") String pattern);
}
