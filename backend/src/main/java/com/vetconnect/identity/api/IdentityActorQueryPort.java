package com.vetconnect.identity.api;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/**
 * Read-only Identity contract for resolving the display name of an actor in
 * administrative read models. Only non-sensitive fields are exposed; callers
 * never receive credentials, contact details or full user aggregates.
 */
public interface IdentityActorQueryPort {

    /**
     * Resolves display names for the given actor ids in one batch. Ids that do
     * not resolve are simply absent from the result.
     */
    Map<UUID, ActorDisplay> findActorDisplays(Collection<UUID> actorIds);

    record ActorDisplay(UUID id, String firstName, String lastName) {
    }
}
