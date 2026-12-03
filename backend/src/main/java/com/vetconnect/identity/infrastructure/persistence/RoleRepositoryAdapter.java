package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
class RoleRepositoryAdapter implements RoleRepository {

    private final SpringDataRoleRepository repository;

    RoleRepositoryAdapter(SpringDataRoleRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<Role> findByName(RoleName name) {
        return repository.findByName(name);
    }
}
