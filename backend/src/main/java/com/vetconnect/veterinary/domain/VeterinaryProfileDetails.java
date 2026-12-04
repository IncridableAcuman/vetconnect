package com.vetconnect.veterinary.domain;

import java.util.UUID;

/**
 * Immutable, already-validated owner-editable content of a veterinary profile.
 * Contains no moderation fields and no provider identity: ownership always comes
 * from the server-side authenticated principal. Region/district consistency is
 * validated by the application service against the shared location reference data.
 */
public record VeterinaryProfileDetails(
        String firstName,
        String lastName,
        String professionalTitle,
        String specialization,
        int experienceYears,
        String education,
        String description,
        String phone,
        UUID regionId,
        UUID districtId,
        String address
) {

    public static final int MIN_EXPERIENCE_YEARS = 0;
    public static final int MAX_EXPERIENCE_YEARS = 80;
    public static final int MIN_REJECTION_REASON_LENGTH = 3;

    public VeterinaryProfileDetails {
        firstName = requireText(firstName, "firstName");
        lastName = requireText(lastName, "lastName");
        professionalTitle = requireText(professionalTitle, "professionalTitle");
        specialization = requireText(specialization, "specialization");
        phone = requireText(phone, "phone");
        address = requireText(address, "address");
        education = blankToNull(education);
        description = blankToNull(description);
        if (experienceYears < MIN_EXPERIENCE_YEARS || experienceYears > MAX_EXPERIENCE_YEARS) {
            throw VeterinaryErrors.invalidExperience();
        }
        if (regionId == null) {
            throw VeterinaryErrors.invalidLocation("regionId is required");
        }
        if (districtId == null) {
            throw VeterinaryErrors.invalidLocation("districtId is required");
        }
    }

    private static String requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw VeterinaryErrors.invalidDetails(field + " is required");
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
