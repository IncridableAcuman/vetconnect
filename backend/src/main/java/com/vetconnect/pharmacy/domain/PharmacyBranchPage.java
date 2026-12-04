package com.vetconnect.pharmacy.domain;

import java.util.List;

/**
 * Page of pharmacy branches plus the total count for pagination metadata.
 */
public record PharmacyBranchPage(
        List<PharmacyBranch> items,
        long totalElements
) {

    public PharmacyBranchPage {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
