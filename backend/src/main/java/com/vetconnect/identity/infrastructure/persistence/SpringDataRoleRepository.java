package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataRoleRepository extends JpaRepository<Role, UUID> {

    Optional<Role> findByName(RoleName name);
}
