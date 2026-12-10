package com.vetconnect.moderation.domain;

/**
 * Whitelisted sortable fields for the admin activity log. Any other field is
 * rejected before reaching persistence.
 */
public enum ModerationActionSortField {
    CREATED_AT,
    ACTION,
    TARGET_TYPE
}
