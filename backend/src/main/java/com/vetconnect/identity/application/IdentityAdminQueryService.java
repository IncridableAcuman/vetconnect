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
    public long countActiveUsers() {
        // M06.1 definition: ACTIVE accounts holding USER or PROVIDER.
        // ADMIN-only users are excluded; ADMIN+USER counts via USER.
        return userRepository.countByAccountStatusAndRoleNames(
                AccountStatus.ACTIVE,
                java.util.List.of(
                        com.vetconnect.identity.domain.RoleName.USER,
                        com.vetconnect.identity.domain.RoleName.PROVIDER));
    }

    @Override
    public long countTotalProviderApplications() {
        return providerApplicationRepository.countAll();
    }

    @Override
    public long countProviderApplicationsByStatus(ProviderApplicationStatus status) {
        return providerApplicationRepository.countByStatus(status);
    }

    @Override
    public ProviderApplicationStats providerApplicationStats() {
        return new ProviderApplicationStats(
                providerApplicationRepository.countAll(),
                providerApplicationRepository.countByStatus(ProviderApplicationStatus.PENDING),
                providerApplicationRepository.countByStatus(ProviderApplicationStatus.APPROVED),
                providerApplicationRepository.countByStatus(ProviderApplicationStatus.REJECTED));
    }

    @Override
    public java.util.List<DailyCount> countUserRegistrations(
            java.time.Instant from, java.time.Instant to) {
        return userRepository.countRegistrationsByDay(from, to).stream()
                .map(row -> new DailyCount(row.date(), row.count()))
                .toList();
    }

    @Override
    public java.util.List<DailyCount> countProviderApplicationCreations(
            java.time.Instant from, java.time.Instant to) {
        return providerApplicationRepository.countCreationsByDay(from, to).stream()
                .map(row -> new DailyCount(row.date(), row.count()))
                .toList();
    }
}