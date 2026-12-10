package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.User;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataUserRepository extends JpaRepository<User, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") UUID id);

    Optional<User> findByPhoneNumber(String phoneNumber);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByPhoneNumber(String phoneNumber);

    boolean existsByEmailIgnoreCase(String email);

    long count();

    @Query("SELECT count(u) FROM User u JOIN u.roles r WHERE r.name = :roleName")
    long countByRolesName(RoleName roleName);

    @Query("SELECT count(u) FROM User u WHERE u.accountStatus = :status")
    long countByAccountStatus(AccountStatus status);

    @Query("SELECT count(distinct u) FROM User u JOIN u.roles r "
            + "WHERE u.accountStatus = :status AND r.name IN :roleNames")
    long countDistinctByAccountStatusAndRoleNames(
            @Param("status") AccountStatus status,
            @Param("roleNames") Collection<RoleName> roleNames);

    @Query("""
            SELECT count(u) FROM User u
            WHERE (:textPattern IS NULL
                   OR LOWER(u.firstName) LIKE :textPattern ESCAPE '!'
                   OR LOWER(u.lastName) LIKE :textPattern ESCAPE '!'
                   OR LOWER(COALESCE(u.email, '')) LIKE :textPattern ESCAPE '!'
                   OR LOWER(u.phoneNumber) LIKE :textPattern ESCAPE '!'
                   OR (:phonePattern IS NOT NULL
                       AND u.phoneNumber LIKE :phonePattern ESCAPE '!'))
              AND (:roleName IS NULL
                   OR EXISTS (SELECT 1 FROM u.roles r WHERE r.name = :roleName))
              AND (:status IS NULL OR u.accountStatus = :status)
            """)
    long countSearch(
            @Param("textPattern") String textPattern,
            @Param("phonePattern") String phonePattern,
            @Param("roleName") RoleName roleName,
            @Param("status") AccountStatus status);

    @Query("""
            SELECT u.id FROM User u
            WHERE (:textPattern IS NULL
                   OR LOWER(u.firstName) LIKE :textPattern ESCAPE '!'
                   OR LOWER(u.lastName) LIKE :textPattern ESCAPE '!'
                   OR LOWER(COALESCE(u.email, '')) LIKE :textPattern ESCAPE '!'
                   OR LOWER(u.phoneNumber) LIKE :textPattern ESCAPE '!'
                   OR (:phonePattern IS NOT NULL
                       AND u.phoneNumber LIKE :phonePattern ESCAPE '!'))
              AND (:roleName IS NULL
                   OR EXISTS (SELECT 1 FROM u.roles r WHERE r.name = :roleName))
              AND (:status IS NULL OR u.accountStatus = :status)
            """)
    List<UUID> searchIds(
            @Param("textPattern") String textPattern,
            @Param("phonePattern") String phonePattern,
            @Param("roleName") RoleName roleName,
            @Param("status") AccountStatus status,
            Pageable pageable);

    @Query("SELECT DISTINCT u FROM User u WHERE u.id IN :ids")
    @EntityGraph(attributePaths = "roles")
    List<User> findAllWithRolesByIdIn(@Param("ids") Collection<UUID> ids);

    @Query("""
            SELECT u.id AS id, u.firstName AS firstName, u.lastName AS lastName
            FROM User u WHERE u.id IN :ids
            """)
    List<UserDisplayNameProjection> findDisplayNamesByIdIn(@Param("ids") Collection<UUID> ids);

    interface UserDisplayNameProjection {
        UUID getId();

        String getFirstName();

        String getLastName();
    }
}
