package com.vetconnect.identity.domain;

import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for {@link User} aggregates owned by the Identity module.
 */
public interface UserRepository {

    User save(User user);

    Optional<User> findById(UUID id);

    Optional<User> findByPhoneNumber(String normalizedPhoneNumber);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByPhoneNumber(String normalizedPhoneNumber);

    boolean existsByEmailIgnoreCase(String email);

    long countAll();

    long countByRoleName(RoleName roleName);

    long countByAccountStatus(AccountStatus status);
}
