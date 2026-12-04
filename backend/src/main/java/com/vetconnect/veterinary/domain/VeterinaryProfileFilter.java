package com.vetconnect.veterinary.domain;

import java.util.UUID;

/**
 * Public directory filters. All filters are additive; only approved, unblocked,
 * non-deleted profiles are ever returned.
 */
public record VeterinaryProfileFilter(
        String name,
        String specialization,
        UUID regionId,
        UUID districtId,
        Integer minExperienceYears
) {

    public static VeterinaryProfileFilter none() {
        return new VeterinaryProfileFilter(null, null, null, null, null);
    }
}
