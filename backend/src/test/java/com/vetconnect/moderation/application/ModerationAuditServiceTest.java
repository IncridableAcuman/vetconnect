package com.vetconnect.moderation.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ModerationAuditServiceTest {

    @Mock
    private ModerationActionRepository repository;

    @InjectMocks
    private ModerationAuditService service;

    @Test
    void recordsValidEvent() {
        UUID actor = UUID.randomUUID();
        UUID target = UUID.randomUUID();

        service.record(new AdminAuditEvent(
                actor, AdminAuditTargetType.USER, target, AdminAuditAction.BLOCK_USER,
                "spam", Map.of("roles", "USER")));

        ArgumentCaptor<ModerationAction> captor = ArgumentCaptor.forClass(ModerationAction.class);
        verify(repository).save(captor.capture());
        ModerationAction saved = captor.getValue();
        org.assertj.core.api.Assertions.assertThat(saved.getModeratorId()).isEqualTo(actor);
        org.assertj.core.api.Assertions.assertThat(saved.getTargetId()).isEqualTo(target);
        org.assertj.core.api.Assertions.assertThat(saved.getAction()).isEqualTo(AdminAuditAction.BLOCK_USER);
        org.assertj.core.api.Assertions.assertThat(saved.getMetadata()).containsEntry("roles", "USER");
    }

    @Test
    void rejectsSensitiveMetadata() {
        AdminAuditEvent event = new AdminAuditEvent(
                UUID.randomUUID(), AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.APPROVE, null, Map.of("accessToken", "abc"));

        assertThatThrownBy(() -> service.record(event))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo("VALIDATION_ERROR");
        verify(repository, never()).save(any());
    }

    @Test
    void rejectsBlockWithoutReason() {
        AdminAuditEvent event = new AdminAuditEvent(
                UUID.randomUUID(), AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.BLOCK_USER, null, Map.of());

        assertThatThrownBy(() -> service.record(event))
                .isInstanceOf(BusinessException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void rejectsNullEvent() {
        assertThatThrownBy(() -> service.record(null))
                .isInstanceOf(BusinessException.class);
    }
}
