package com.vetconnect.moderation.application;

import com.vetconnect.identity.api.IdentityAdminQueryPort;
import com.vetconnect.livestock.api.LivestockModerationPort;
import com.vetconnect.moderation.application.dto.AdminDashboardDtos;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.pharmacy.api.PharmacyModerationPort;
import com.vetconnect.veterinary.api.VeterinaryModerationPort;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin dashboard aggregation service.
 * Coordinates read-only queries across modules exclusively through their
 * {@code api} ports; it never touches another module's domain types,
 * application services or repositories.
 */
@Service
@Transactional(readOnly = true)
public class AdminDashboardService {

    private static final int RECENT_ACTIVITY_LIMIT = 10;

    private final IdentityAdminQueryPort identityAdminQueryPort;
    private final VeterinaryModerationPort veterinaryModerationPort;
    private final PharmacyModerationPort pharmacyModerationPort;
    private final LivestockModerationPort livestockModerationPort;
    private final ModerationActionRepository moderationActionRepository;

    public AdminDashboardService(
            IdentityAdminQueryPort identityAdminQueryPort,
            VeterinaryModerationPort veterinaryModerationPort,
            PharmacyModerationPort pharmacyModerationPort,
            LivestockModerationPort livestockModerationPort,
            ModerationActionRepository moderationActionRepository
    ) {
        this.identityAdminQueryPort = identityAdminQueryPort;
        this.veterinaryModerationPort = veterinaryModerationPort;
        this.pharmacyModerationPort = pharmacyModerationPort;
        this.livestockModerationPort = livestockModerationPort;
        this.moderationActionRepository = moderationActionRepository;
    }

    public AdminDashboardDtos.AdminDashboardResponse getDashboard() {
        // Users
        AdminDashboardDtos.UserStats userStats = new AdminDashboardDtos.UserStats(
                identityAdminQueryPort.countTotalUsers(),
                identityAdminQueryPort.countActiveUsers(),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.USER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.PROVIDER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.ADMIN),
                identityAdminQueryPort.countBlockedUsers()
        );

        // Veterinary
        VeterinaryModerationPort.ModerationStats veterinary = veterinaryModerationPort.moderationStats();
        AdminDashboardDtos.VeterinaryStats veterinaryStats = new AdminDashboardDtos.VeterinaryStats(
                veterinary.total(),
                veterinary.pending(),
                veterinary.approved(),
                veterinary.rejected()
        );

        // Pharmacy
        PharmacyModerationPort.ModerationStats pharmacy = pharmacyModerationPort.moderationStats();
        AdminDashboardDtos.PharmacyStats pharmacyStats = new AdminDashboardDtos.PharmacyStats(
                pharmacy.total(),
                pharmacy.pending(),
                pharmacy.approved(),
                pharmacy.rejected()
        );

        // Livestock
        LivestockModerationPort.ModerationStats livestock = livestockModerationPort.moderationStats();
        AdminDashboardDtos.LivestockStats livestockStats = new AdminDashboardDtos.LivestockStats(
                livestock.total(),
                livestock.pendingReview(),
                livestock.approved(),
                livestock.sold(),
                livestock.active(),
                livestock.rejected()
        );

        // Provider Applications
        IdentityAdminQueryPort.ProviderApplicationStats applications =
                identityAdminQueryPort.providerApplicationStats();
        AdminDashboardDtos.ProviderApplicationStats providerAppStats =
                new AdminDashboardDtos.ProviderApplicationStats(
                        applications.total(),
                        applications.pending(),
                        applications.approved(),
                        applications.rejected()
                );

        // Recent Activity
        List<ModerationAction> recentActions = moderationActionRepository.findRecent(RECENT_ACTIVITY_LIMIT);
        List<AdminDashboardDtos.ModerationActionSummary> actionSummaries = recentActions.stream()
                .map(this::toSummary)
                .toList();
        AdminDashboardDtos.RecentActivity recentActivity = new AdminDashboardDtos.RecentActivity(
                RECENT_ACTIVITY_LIMIT,
                actionSummaries
        );

        return new AdminDashboardDtos.AdminDashboardResponse(
                userStats,
                veterinaryStats,
                pharmacyStats,
                livestockStats,
                providerAppStats,
                recentActivity
        );
    }

    private AdminDashboardDtos.ModerationActionSummary toSummary(ModerationAction action) {
        return new AdminDashboardDtos.ModerationActionSummary(
                action.getId(),
                action.getTargetType(),
                action.getTargetId(),
                action.getAction(),
                action.getReason(),
                action.getModeratorId(),
                action.getCreatedAt()
        );
    }
}
