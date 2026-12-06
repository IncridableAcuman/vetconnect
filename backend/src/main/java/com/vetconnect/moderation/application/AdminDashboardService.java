package com.vetconnect.moderation.application;

import com.vetconnect.identity.api.IdentityAdminQueryPort;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.moderation.application.dto.AdminDashboardDtos;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.pharmacy.domain.PharmacyBranchRepository;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin dashboard aggregation service.
 * Coordinates read-only queries across modules.
 */
@Service
@Transactional(readOnly = true)
public class AdminDashboardService {

    private static final int RECENT_ACTIVITY_LIMIT = 10;

    private final IdentityAdminQueryPort identityAdminQueryPort;
    private final VeterinaryProfileRepository veterinaryProfileRepository;
    private final PharmacyBranchRepository pharmacyBranchRepository;
    private final com.vetconnect.livestock.domain.LivestockListingRepository livestockListingRepository;
    private final ModerationActionRepository moderationActionRepository;

    public AdminDashboardService(
            IdentityAdminQueryPort identityAdminQueryPort,
            VeterinaryProfileRepository veterinaryProfileRepository,
            PharmacyBranchRepository pharmacyBranchRepository,
            com.vetconnect.livestock.domain.LivestockListingRepository livestockListingRepository,
            ModerationActionRepository moderationActionRepository
    ) {
        this.identityAdminQueryPort = identityAdminQueryPort;
        this.veterinaryProfileRepository = veterinaryProfileRepository;
        this.pharmacyBranchRepository = pharmacyBranchRepository;
        this.livestockListingRepository = livestockListingRepository;
        this.moderationActionRepository = moderationActionRepository;
    }

    public AdminDashboardDtos.AdminDashboardResponse getDashboard() {
        // Users
        AdminDashboardDtos.UserStats userStats = new AdminDashboardDtos.UserStats(
                identityAdminQueryPort.countTotalUsers(),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.USER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.PROVIDER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.ADMIN),
                identityAdminQueryPort.countBlockedUsers()
        );

        // Veterinary
        AdminDashboardDtos.VeterinaryStats veterinaryStats = new AdminDashboardDtos.VeterinaryStats(
                veterinaryProfileRepository.countTotal(),
                veterinaryProfileRepository.countByApprovalStatus(com.vetconnect.veterinary.domain.ApprovalStatus.PENDING),
                veterinaryProfileRepository.countByApprovalStatus(com.vetconnect.veterinary.domain.ApprovalStatus.APPROVED),
                veterinaryProfileRepository.countByApprovalStatus(com.vetconnect.veterinary.domain.ApprovalStatus.REJECTED)
        );

        // Pharmacy
        AdminDashboardDtos.PharmacyStats pharmacyStats = new AdminDashboardDtos.PharmacyStats(
                pharmacyBranchRepository.countTotal(),
                pharmacyBranchRepository.countByApprovalStatus(com.vetconnect.pharmacy.domain.ApprovalStatus.PENDING),
                pharmacyBranchRepository.countByApprovalStatus(com.vetconnect.pharmacy.domain.ApprovalStatus.APPROVED),
                pharmacyBranchRepository.countByApprovalStatus(com.vetconnect.pharmacy.domain.ApprovalStatus.REJECTED)
        );

        // Livestock
        AdminDashboardDtos.LivestockStats livestockStats = new AdminDashboardDtos.LivestockStats(
                livestockListingRepository.countTotal(),
                livestockListingRepository.countByModerationStatus(com.vetconnect.livestock.domain.ApprovalStatus.PENDING),
                livestockListingRepository.countByListingStatus(LivestockListingStatus.ACTIVE),
                livestockListingRepository.countByModerationStatus(com.vetconnect.livestock.domain.ApprovalStatus.REJECTED)
        );

        // Provider Applications
        AdminDashboardDtos.ProviderApplicationStats providerAppStats = new AdminDashboardDtos.ProviderApplicationStats(
                identityAdminQueryPort.countTotalProviderApplications(),
                identityAdminQueryPort.countProviderApplicationsByStatus(ProviderApplicationStatus.PENDING),
                identityAdminQueryPort.countProviderApplicationsByStatus(ProviderApplicationStatus.APPROVED),
                identityAdminQueryPort.countProviderApplicationsByStatus(ProviderApplicationStatus.REJECTED)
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