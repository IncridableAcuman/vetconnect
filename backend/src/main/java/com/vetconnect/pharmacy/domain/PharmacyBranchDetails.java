package com.vetconnect.pharmacy.domain;

import java.util.UUID;

/**
 * Immutable, already-validated owner-editable content of a pharmacy branch.
 * Contains no moderation fields and no provider identity: ownership always comes
 * from the server-side authenticated principal. Region/district consistency is
 * validated by the application service against the shared location reference data.
 */
public record PharmacyBranchDetails(
        String name,
        String description,
        String phone,
        UUID regionId,
        UUID districtId,
        String address,
        String workingHours
) {

    public static final int MIN_REJECTION_REASON_LENGTH = 3;

    public PharmacyBranchDetails {
        name = requireText(name, "name");
        phone = requireText(phone, "phone");
        address = requireText(address, "address");
        workingHours = requireText(workingHours, "workingHours");
        description = blankToNull(description);
        if (regionId == null) {
            throw PharmacyErrors.invalidLocation("regionId is required");
        }
        if (districtId == null) {
            throw PharmacyErrors.invalidLocation("districtId is required");
        }
    }

    private static String requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw PharmacyErrors.invalidDetails(field + " is required");
        }
        return value.trim();
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
