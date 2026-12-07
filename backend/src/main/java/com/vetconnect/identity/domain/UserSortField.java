package com.vetconnect.identity.domain;

/**
 * Whitelisted sortable user fields for the administrative user list. Any other
 * field is rejected before reaching persistence.
 */
public enum UserSortField {
    CREATED_AT,
    FIRST_NAME,
    LAST_NAME,
    PHONE_NUMBER
}
