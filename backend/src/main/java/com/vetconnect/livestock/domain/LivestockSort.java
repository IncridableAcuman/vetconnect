package com.vetconnect.livestock.domain;

import java.util.Locale;
import java.util.Set;

/**
 * Whitelisted, stable sorting. A unique `id` tiebreaker is always appended by the
 * persistence adapter so ordering is deterministic across pages.
 */
public record LivestockSort(String field, boolean ascending) {

    private static final Set<String> SORTABLE_FIELDS = Set.of(
            "createdAt",
            "title",
            "price",
            "ageInMonths"
    );

    public static final LivestockSort DEFAULT = new LivestockSort("createdAt", false);

    public LivestockSort {
        if (field == null || !SORTABLE_FIELDS.contains(field)) {
            field = DEFAULT.field();
        }
    }

    /** Parses `sort=field,asc|desc`. Unknown → default. `id` always appended as tiebreaker. */
    public static LivestockSort parse(String sort) {
        if (sort == null || sort.isBlank()) {
            return DEFAULT;
        }
        String[] parts = sort.split(",", 2);
        String field = parts[0].trim();
        if (!SORTABLE_FIELDS.contains(field)) {
            return DEFAULT;
        }
        boolean ascending = parts.length < 2
                || !"desc".equals(parts[1].trim().toLowerCase(Locale.ROOT));
        return new LivestockSort(field, ascending);
    }
}
