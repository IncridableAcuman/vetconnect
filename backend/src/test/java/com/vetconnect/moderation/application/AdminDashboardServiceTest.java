package com.vetconnect.moderation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.api.IdentityAdminQueryPort;
import com.vetconnect.livestock.api.LivestockModerationPort;
import com.vetconnect.moderation.application.dto.AdminDashboardDtos;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.pharmacy.api.PharmacyModerationPort;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.veterinary.api.VeterinaryModerationPort;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * M06.1 mapping test: every port aggregate must land in the dashboard DTO,
 * including the new {@code users.active}, {@code livestock.approved} and
 * {@code livestock.sold} fields.
 */
@ExtendWith(MockitoExtension.class)
class AdminDashboardServiceTest {

    @Mock
    private IdentityAdminQueryPort identityAdminQueryPort;

    @Mock
    private VeterinaryModerationPort veterinaryModerationPort;

    @Mock
    private PharmacyModerationPort pharmacyModerationPort;

    @Mock
    private LivestockModerationPort livestockModerationPort;

    @Mock
    private ModerationActionRepository moderationActionRepository;

    @InjectMocks
    private AdminDashboardService service;

    @Test
    void mapsAllModuleStatisticsIncludingM06Fields() {
        when(identityAdminQueryPort.countTotalUsers()).thenReturn(27L);
        when(identityAdminQueryPort.countActiveUsers()).thenReturn(24L);
        when(identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.USER))
                .thenReturn(26L);
        when(identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.PROVIDER))
                .thenReturn(11L);
        when(identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.ADMIN))
                .thenReturn(2L);
        when(identityAdminQueryPort.countBlockedUsers()).thenReturn(3L);
        when(identityAdminQueryPort.providerApplicationStats())
                .thenReturn(new IdentityAdminQueryPort.ProviderApplicationStats(14, 4, 9, 1));

        when(veterinaryModerationPort.moderationStats())
                .thenReturn(new VeterinaryModerationPort.ModerationStats(10, 3, 6, 1));
        when(pharmacyModerationPort.moderationStats())
                .thenReturn(new PharmacyModerationPort.ModerationStats(12, 2, 9, 1));
        when(livestockModerationPort.moderationStats())
                .thenReturn(new LivestockModerationPort.ModerationStats(35, 7, 25, 4, 31, 3));
        UUID moderatorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        Instant createdAt = Instant.parse("2026-12-06T10:15:00Z");
        ModerationAction action = ModerationAction.record(
                moderatorId, AdminAuditTargetType.VETERINARIAN_PROFILE, targetId,
                AdminAuditAction.REJECT, "Hujjatlar yetarli emas",
                Map.of("previousStatus", "PENDING", "newStatus", "REJECTED"), createdAt);
        when(moderationActionRepository.findRecent(10)).thenReturn(List.of(action));

        AdminDashboardDtos.AdminDashboardResponse response = service.getDashboard();

        // users.active: distinct USER/PROVIDER ACTIVE (port semantics, see Identity port)
        assertThat(response.users().total()).isEqualTo(27);
        assertThat(response.users().active()).isEqualTo(24);
        assertThat(response.users().blocked()).isEqualTo(3);
        assertThat(response.users().userRole()).isEqualTo(26);
        assertThat(response.users().providerRole()).isEqualTo(11);
        assertThat(response.users().adminRole()).isEqualTo(2);

        assertThat(response.veterinary()).isEqualTo(
                new AdminDashboardDtos.VeterinaryStats(10, 3, 6, 1));
        assertThat(response.pharmacy()).isEqualTo(
                new AdminDashboardDtos.PharmacyStats(12, 2, 9, 1));

        // livestock.approved = moderation APPROVED (25) must not be confused with
        // listing-status ACTIVE (31); sold = listing-status SOLD (4).
        assertThat(response.livestock().total()).isEqualTo(35);
        assertThat(response.livestock().pendingModeration()).isEqualTo(7);
        assertThat(response.livestock().approved()).isEqualTo(25);
        assertThat(response.livestock().sold()).isEqualTo(4);
        assertThat(response.livestock().active()).isEqualTo(31);
        assertThat(response.livestock().rejected()).isEqualTo(3);

        assertThat(response.providerApplications()).isEqualTo(
                new AdminDashboardDtos.ProviderApplicationStats(14, 4, 9, 1));
        assertThat(response.recentActivity().limit()).isEqualTo(10);
        assertThat(response.recentActivity().actions()).hasSize(1);
        var summary = response.recentActivity().actions().getFirst();
        assertThat(summary.id()).isEqualTo(action.getId());
        assertThat(summary.targetType()).isEqualTo(AdminAuditTargetType.VETERINARIAN_PROFILE);
        assertThat(summary.targetId()).isEqualTo(targetId);
        assertThat(summary.actionType()).isEqualTo(AdminAuditAction.REJECT);
        assertThat(summary.reason()).isEqualTo("Hujjatlar yetarli emas");
        assertThat(summary.moderatorId()).isEqualTo(moderatorId);
        assertThat(summary.createdAt()).isEqualTo(createdAt);
    }
}
