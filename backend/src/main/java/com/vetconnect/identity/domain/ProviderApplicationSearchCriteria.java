package com.vetconnect.identity.domain;

/**
 * Optional administrative filters for the provider-application queue. A
 * {@code null} field means "not filtered". The raw {@code query} is matched
 * against the applicant's name, phone and email by the persistence adapter.
 */
public record ProviderApplicationSearchCriteria(
        String query,
        ProviderApplicationStatus status
) {

    public static ProviderApplicationSearchCriteria empty() {
        return new ProviderApplicationSearchCriteria(null, null);
    }
}
