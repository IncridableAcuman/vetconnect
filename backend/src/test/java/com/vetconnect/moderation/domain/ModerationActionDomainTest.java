package com.vetconnect.moderation.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ModerationActionDomainTest {

    private static final UUID ACTOR = UUID.randomUUID();
    private static final UUID TARGET = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void recordCreatesActionWithGeneratedIdAndMetadata() {
        ModerationAction action = ModerationAction.record(
                ACTOR, AdminAuditTargetType.PROVIDER_APPLICATION, TARGET,
                AdminAuditAction.APPROVE, null,
                Map.of("newStatus", "APPROVED", "previousStatus", "PENDING"), NOW);

        assertThat(action.getId()).isNotNull();
        assertThat(action.getModeratorId()).isEqualTo(ACTOR);
        assertThat(action.getTargetType()).isEqualTo(AdminAuditTargetType.PROVIDER_APPLICATION);
        assertThat(action.getTargetId()).isEqualTo(TARGET);
        assertThat(action.getAction()).isEqualTo(AdminAuditAction.APPROVE);
        assertThat(action.getCreatedAt()).isEqualTo(NOW);
        assertThat(action.getMetadata())
                .containsEntry("previousStatus", "PENDING")
                .containsEntry("newStatus", "APPROVED");
    }

    @Test
    void rejectAndBlockRequireMeaningfulReason() {
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.BLOCK_USER, null, Map.of(), NOW))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("reason");

        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.REJECT, "  ", Map.of(), NOW))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.BLOCK_USER, "ab", Map.of(), NOW))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void approveDoesNotRequireReasonAndTrimsOptionalReason() {
        ModerationAction action = ModerationAction.record(
                ACTOR, AdminAuditTargetType.VETERINARIAN_PROFILE, TARGET,
                AdminAuditAction.APPROVE, "  ok  ", Map.of(), NOW);

        assertThat(action.getReason()).isEqualTo("ok");
    }

    @Test
    void reasonLengthIsLimited() {
        String tooLong = "x".repeat(2001);
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.BLOCK_USER, tooLong, Map.of(), NOW))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("2000");
    }

    @Test
    void invalidMetadataIsRejected() {
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.APPROVE, null, Map.of("password", "x"), NOW))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void metadataIsDefensivelyCopied() {
        Map<String, String> mutable = new HashMap<>();
        mutable.put("newStatus", "APPROVED");

        ModerationAction action = ModerationAction.record(
                ACTOR, AdminAuditTargetType.LIVESTOCK_LISTING, TARGET,
                AdminAuditAction.APPROVE, null, mutable, NOW);
        mutable.put("newStatus", "HACKED");

        assertThat(action.getMetadata()).containsEntry("newStatus", "APPROVED");
        assertThatThrownBy(() -> action.getMetadata().put("newStatus", "X"))
                .isInstanceOf(UnsupportedOperationException.class);
    }

    @Test
    void requiredFieldsAreRejected() {
        assertThatThrownBy(() -> ModerationAction.record(
                null, AdminAuditTargetType.USER, TARGET, AdminAuditAction.APPROVE,
                null, Map.of(), NOW))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, null, TARGET, AdminAuditAction.APPROVE, null, Map.of(), NOW))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, null, AdminAuditAction.APPROVE,
                null, Map.of(), NOW))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> ModerationAction.record(
                ACTOR, AdminAuditTargetType.USER, TARGET, null, null, Map.of(), NOW))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void rehydratePreservesPersistedState() {
        UUID id = UUID.randomUUID();
        ModerationAction action = ModerationAction.rehydrate(
                id, ACTOR, AdminAuditTargetType.USER, TARGET,
                AdminAuditAction.UNBLOCK_USER, "restored", Map.of("roles", "USER"), NOW);

        assertThat(action.getId()).isEqualTo(id);
        assertThat(action.getAction()).isEqualTo(AdminAuditAction.UNBLOCK_USER);
        assertThat(action.getReason()).isEqualTo("restored");
        assertThat(action.getMetadata()).containsEntry("roles", "USER");
    }
}
