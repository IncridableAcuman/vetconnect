package com.vetconnect.identity.application;

import com.vetconnect.identity.api.IdentityAdminQueryPort;
import com.vetconnect.identity.api.IdentityAdminQueryPort.RoleName;
import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import com.vetconnect.identity.domain.UserRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Administrative Identity queries for the dashboard.
 */
@Service
@Transactional(readOnly = true)
public class IdentityAdminQueryService implements IdentityAdminQueryPort {

    private final UserRepository userRepository;
    private final ProviderApplicationRepository providerApplicationRepository;

    public IdentityAdminQueryService(
            UserRepository userRepository,
            ProviderApplicationRepository providerApplicationRepository
    ) {
        this.userRepository = userRepository;
        this.providerApplicationRepository = providerApplicationRepository;
    }

    @Override
    public long countTotalUsers() {
        return userRepository.countAll();
    }

    @Override
    public long countUsersWithRole(RoleName role) {
        return switch (role) {
            case USER -> userRepository.countByRoleName(com.vetconnect.identity.domain.RoleName.USER);
            case PROVIDER -> userRepository.countByRoleName(com.vetconnect.identity.domain.RoleName.PROVIDER);
            case ADMIN -> userRepository.countByRoleName(com.vetconnect.identity.domain.RoleName.ADMIN);
        };
    }

    @Override
    public long countBlockedUsers() {
        return userRepository.countByAccountStatus(AccountStatus.BLOCKED);
    }

    @Override
    public long countTotalProviderApplications() {
        return providerApplicationRepository.countAll();
    }

    @Override
    public long countProviderApplicationsByStatus(ProviderApplicationStatus status) {
        return providerApplicationRepository.countByStatus(status);
    }
}