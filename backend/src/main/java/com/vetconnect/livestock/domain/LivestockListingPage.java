package com.vetconnect.livestock.domain;

import java.util.List;

/**
 * Page of livestock listings plus total count for pagination metadata.
 */
public record LivestockListingPage(
        List<LivestockListing> items,
        long totalElements
) {

    public LivestockListingPage {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
