package com.vetconnect.veterinary.domain;

import java.util.List;

/**
 * Page of veterinary profiles plus the total count for pagination metadata.
 */
public record VeterinaryProfilePage(
        List<VeterinaryProfile> items,
        long totalElements
) {

    public VeterinaryProfilePage {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
