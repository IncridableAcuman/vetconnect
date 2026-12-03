package com.vetconnect.identity.domain;

import java.util.Optional;

/**
 * Persistence port for seeded {@link Role} reference rows.
 */
public interface RoleRepository {

    Optional<Role> findByName(RoleName name);
}
