package com.vetconnect.identity.application;

import com.vetconnect.identity.api.IdentityActorQueryPort;
import com.vetconnect.identity.domain.UserDisplayName;
import com.vetconnect.identity.domain.UserRepository;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Batch actor display-name lookup backed by a lightweight projection, never by
 * full user aggregates.
 */
@Service
@Transactional(readOnly = true)
public class IdentityActorQueryService implements IdentityActorQueryPort {

    private final UserRepository userRepository;

    public IdentityActorQueryService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public Map<UUID, ActorDisplay> findActorDisplays(Collection<UUID> actorIds) {
        if (actorIds == null || actorIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, ActorDisplay> displays = new LinkedHashMap<>();
        for (UserDisplayName name : userRepository.findDisplayNamesByIds(actorIds)) {
            displays.put(name.id(), new ActorDisplay(name.id(), name.firstName(), name.lastName()));
        }
        return displays;
    }
}
