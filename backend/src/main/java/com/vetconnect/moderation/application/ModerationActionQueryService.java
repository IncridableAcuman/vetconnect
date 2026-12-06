package com.vetconnect.moderation.application;

import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read side of the audit trail. No HTTP endpoint is exposed in M06.0; the admin
 * activity-log API belongs to M06.5.
 */
@Service
@Transactional(readOnly = true)
public class ModerationActionQueryService {

    private static final int MAX_RECENT = 50;

    private final ModerationActionRepository repository;

    public ModerationActionQueryService(ModerationActionRepository repository) {
        this.repository = repository;
    }

    public ModerationAction findById(UUID id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Moderation action not found"));
    }

    public List<ModerationAction> findRecent(int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), MAX_RECENT);
        return repository.findRecent(safeLimit);
    }
}
