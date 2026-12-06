package com.vetconnect.livestock.domain;

import java.util.UUID;

/**
 * Aggregated listing stats for an owner dashboard: total listings plus breakdowns
 * by listing status (ACTIVE, SOLD) and moderation status (PENDING, REJECTED).
 */
public record LivestockOwnerStats(
        long total,
        long active,
        long pending,
        long sold,
        long rejected
) {
}
