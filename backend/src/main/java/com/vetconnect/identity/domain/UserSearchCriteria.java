package com.vetconnect.identity.domain;

/**
 * Optional administrative user filters. A {@code null} field means "not filtered".
 * The raw {@code query} is matched against phone, email and names case-insensitively
 * by the persistence adapter.
 */
public record UserSearchCriteria(
        String query,
        RoleName role,
        AccountStatus status
) {

    public static UserSearchCriteria empty() {
        return new UserSearchCriteria(null, null, null);
    }
}
