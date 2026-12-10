package com.vetconnect.identity.domain;

import java.util.UUID;

/**
 * Minimal, non-sensitive identity projection (display name only) used by
 * administrative read models such as the activity log. Never carries phone,
 * email, credentials or roles.
 */
public record UserDisplayName(UUID id, String firstName, String lastName) {
}
