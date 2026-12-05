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

    public LivestockListingFilter {
        name = blankToNull(name);
        breed = blankToNull(breed);
        if (minAgeMonths != null && minAgeMonths < 0) {
            throw LivestockErrors.invalidDetails("minAgeMonths must not be negative");
        }
        if (maxAgeMonths != null && maxAgeMonths < 0) {
            throw LivestockErrors.invalidDetails("maxAgeMonths must not be negative");
        }
        if (minAgeMonths != null && maxAgeMonths != null && minAgeMonths > maxAgeMonths) {
            throw LivestockErrors.invalidDetails("minAgeMonths must not exceed maxAgeMonths");
        }
        if (minPrice != null && minPrice.signum() < 0) {
            throw LivestockErrors.invalidDetails("minPrice must not be negative");
        }
        if (maxPrice != null && maxPrice.signum() < 0) {
            throw LivestockErrors.invalidDetails("maxPrice must not be negative");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw LivestockErrors.invalidDetails("minPrice must not exceed maxPrice");
        }
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    public static LivestockListingFilter none() {
        return new LivestockListingFilter(
                null, null, null, null, null, null, null, null, null, null);
    }
}
