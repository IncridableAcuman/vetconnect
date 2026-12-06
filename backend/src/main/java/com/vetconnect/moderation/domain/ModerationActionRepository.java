package com.vetconnect.moderation.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ModerationActionRepository {
    ModerationAction save(ModerationAction action);
    Optional<ModerationAction> findById(UUID id);
    List<ModerationAction> findRecent(int limit);
}
