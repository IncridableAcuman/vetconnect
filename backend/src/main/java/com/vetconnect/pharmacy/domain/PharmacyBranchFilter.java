package com.vetconnect.pharmacy.domain;

import java.util.UUID;

/**
 * Public directory and admin moderation filters. Public queries always additionally
 * constrain to approved, unblocked, non-deleted branches.
 */
public record PharmacyBranchFilter(
        String name,
        UUID regionId,
        UUID districtId
) {

    public static PharmacyBranchFilter none() {
        return new PharmacyBranchFilter(null, null, null);
    }
}
