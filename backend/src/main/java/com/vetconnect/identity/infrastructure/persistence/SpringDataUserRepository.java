package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.User;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SpringDataUserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByPhoneNumber(String phoneNumber);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByPhoneNumber(String phoneNumber);

    boolean existsByEmailIgnoreCase(String email);

    long count();

    @Query("SELECT count(u) FROM User u JOIN u.roles r WHERE r.name = :roleName")
    long countByRolesName(RoleName roleName);

    @Query("SELECT count(u) FROM User u WHERE u.accountStatus = :status")
    long countByAccountStatus(AccountStatus status);
}
