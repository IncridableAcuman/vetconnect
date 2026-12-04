package com.vetconnect.veterinary.domain;

import java.util.Locale;
import java.util.Set;

/**
 * Whitelisted, stable sorting for the veterinary directory. A unique `id` tiebreaker
 * is always appended by the persistence adapter so ordering is deterministic across
 * pages.
 */
public record VeterinarySort(String field, boolean ascending) {

    private static final Set<String> SORTABLE_FIELDS = Set.of(
            "createdAt",
            "firstName",
            "lastName",
            "experienceYears"
    );

    public static final VeterinarySort DEFAULT = new VeterinarySort("createdAt", false);

    public VeterinarySort {
        if (field == null || !SORTABLE_FIELDS.contains(field)) {
            field = DEFAULT.field();
        }
    }

    /**
     * Parses `sort=field,asc|desc`. Unknown fields fall back to the stable default
     * ordering; `id` is never client-selectable because it is always appended as a
     * deterministic tiebreaker.
     */
    public static VeterinarySort parse(String sort) {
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
        return new VeterinarySort(field, ascending);
    }
}
