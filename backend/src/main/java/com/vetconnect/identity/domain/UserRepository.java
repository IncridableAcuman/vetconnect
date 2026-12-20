package com.vetconnect.identity.domain;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for {@link User} aggregates owned by the Identity module.
 */
public interface UserRepository {

    User save(User user);

    Optional<User> findById(UUID id);

    /**
     * Loads a user under a {@code SELECT ... FOR UPDATE} row lock. Used by
     * account moderation so concurrent block/unblock operations on the same
     * account serialize instead of racing on the status transition.
     */
    Optional<User> findByIdForUpdate(UUID id);

    Optional<User> findByPhoneNumber(String normalizedPhoneNumber);

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByPhoneNumber(String normalizedPhoneNumber);

    boolean existsByEmailIgnoreCase(String email);

    long countAll();

    long countByRoleName(RoleName roleName);

    long countByAccountStatus(AccountStatus status);

    /**
     * Distinct users with the given account status holding at least one of
     * the given roles. A user holding several listed roles counts once.
     */
    long countByAccountStatusAndRoleNames(AccountStatus status, Collection<RoleName> roleNames);

    /**
     * Counts distinct ACTIVE accounts holding at least one of the given roles,
     * excluding one account. Used to enforce the last-active-admin invariant
     * before an ADMIN role is removed from a user.
     */
    long countActiveByRoleNamesExcluding(UUID excludedUserId, Collection<RoleName> roleNames);

    /**
     * Total users matching the optional filters. The query is matched against
     * phone, email and names; wildcard characters are treated literally.
     */
    long countSearch(UserSearchCriteria criteria);

    /**
     * One page of user ids matching the filters, ordered by the whitelisted sort
     * field with the id as a deterministic tiebreaker.
     */
    List<UUID> searchIds(
            UserSearchCriteria criteria,
            UserSortField sortField,
            boolean ascending,
            int offset,
            int limit);

    /**
     * Loads the given users with their roles in a single query, avoiding N+1
     * loads on the shared EAGER role association.
     */
    List<User> findAllWithRolesByIds(Collection<UUID> ids);

    /**
     * Lightweight display-name projection for the given users, used when a
     * caller only needs to label an actor and must not load full aggregates.
     */
    List<UserDisplayName> findDisplayNamesByIds(Collection<UUID> ids);

    /** New registrations grouped by UTC day within {@code [from, to)}. */
    List<DailyCount> countRegistrationsByDay(java.time.Instant from, java.time.Instant to);
}
