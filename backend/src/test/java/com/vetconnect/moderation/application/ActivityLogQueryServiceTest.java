package com.vetconnect.moderation.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.api.IdentityActorQueryPort;
import com.vetconnect.moderation.application.dto.ActivityLogDtos;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Unknown-actor fallback (spec §4I.11). This branch cannot be reached through
 * the real database: moderation_actions.moderator_id has an ON DELETE RESTRICT
 * foreign key, so an audit row's actor can never be deleted while the row
 * exists. It is therefore verified here at the service boundary with the
 * repository/actor ports stubbed; every reachable path is covered E2E by
 * AdminActivityLogIntegrationTest.
 */
class ActivityLogQueryServiceTest {

    @Test
    void unknownActorFallsBackToUnknownDisplayName() {
        UUID moderatorId = UUID.randomUUID();
        ActivityLogQueryService service = serviceReturning(
                row(moderatorId), Map.of());

        PageResponse<ActivityLogDtos.ActivityLogEntryResponse> result =
                service.search(null, null, null, null, null, null, 0, 20, null);

        assertThat(result.items()).hasSize(1);
        ActivityLogDtos.ActorView actor = result.items().getFirst().actor();
        assertThat(actor.id()).isEqualTo(moderatorId);
        assertThat(actor.firstName()).isEqualTo("Noma’lum");
        assertThat(actor.lastName()).isEmpty();
    }

    @Test
    void knownActorDisplayNameIsResolved() {
        UUID moderatorId = UUID.randomUUID();
        ActivityLogQueryService service = serviceReturning(
                row(moderatorId),
                Map.of(moderatorId,
                        new IdentityActorQueryPort.ActorDisplay(moderatorId, "Dilshod", "Rahimov")));

        PageResponse<ActivityLogDtos.ActivityLogEntryResponse> result =
                service.search(null, null, null, null, null, null, 0, 20, null);

        ActivityLogDtos.ActorView actor = result.items().getFirst().actor();
        assertThat(actor.firstName()).isEqualTo("Dilshod");
        assertThat(actor.lastName()).isEqualTo("Rahimov");
    }

    private static ModerationAction row(UUID moderatorId) {
        return ModerationAction.rehydrate(
                UUID.randomUUID(), moderatorId, AdminAuditTargetType.USER,
                UUID.randomUUID(), AdminAuditAction.APPROVE, null,
                Map.of("previousStatus", "PENDING"), Instant.now());
    }

    private static ActivityLogQueryService serviceReturning(
            ModerationAction row, Map<UUID, IdentityActorQueryPort.ActorDisplay> actors) {
        ModerationActionRepository repository = mock(ModerationActionRepository.class);
        IdentityActorQueryPort actorPort = mock(IdentityActorQueryPort.class);
        when(repository.countSearch(any())).thenReturn(1L);
        when(repository.search(any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(List.of(row));
        when(actorPort.findActorDisplays(any())).thenReturn(actors);
        return new ActivityLogQueryService(repository, actorPort);
    }
}
