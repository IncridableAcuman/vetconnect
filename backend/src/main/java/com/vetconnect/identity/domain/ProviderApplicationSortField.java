package com.vetconnect.identity.domain;

/**
 * Whitelisted sortable fields for the administrative provider-application
 * queue. Any other field is rejected before reaching persistence.
 */
public enum ProviderApplicationSortField {
    CREATED_AT,
    REVIEWED_AT,
    STATUS
}
