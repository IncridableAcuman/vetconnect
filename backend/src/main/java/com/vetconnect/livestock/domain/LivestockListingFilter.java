package com.vetconnect.livestock.domain;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Public directory + admin moderation filters. Public queries always additionally
 * constrain to approved + active, unblocked, non-deleted listings.
 */
public record LivestockListingFilter(
        String name,
        LivestockType livestockType,
        String breed,
        LivestockGender gender,
        Integer minAgeMonths,
        Integer maxAgeMonths,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        UUID regionId,
        UUID districtId
) {

    public static LivestockListingFilter none() {
        return new LivestockListingFilter(
                null, null, null, null, null, null, null, null, null, null);
    }
}
