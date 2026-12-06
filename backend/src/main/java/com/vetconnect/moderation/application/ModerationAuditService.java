package com.vetconnect.moderation.application;

import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Append-only audit recorder. Implements the shared {@link AdminAuditPort} so any
 * business module can record an admin action without depending on Moderation.
 *
 * <p>{@link Propagation#MANDATORY} enforces that the audit row is written in the
 * same transaction as the moderated operation: if the operation rolls back, the
 * audit row rolls back with it, and an audit call outside a transaction fails
 * instead of silently committing on its own.</p>
 */
@Service
public class ModerationAuditService implements AdminAuditPort {

    private final ModerationActionRepository repository;

    public ModerationAuditService(ModerationActionRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(AdminAuditEvent event) {
        if (event == null) {
            throw new BusinessException(
                    "VALIDATION_ERROR", HttpStatus.BAD_REQUEST, "Audit event is required");
        }
        try {
            ModerationAction action = ModerationAction.record(
                    event.actorId(),
                    event.targetType(),
                    event.targetId(),
                    event.action(),
                    event.reason(),
                    event.metadata(),
                    Instant.now()
            );
            repository.save(action);
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    "VALIDATION_ERROR", HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }
}
