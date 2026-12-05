package com.vetconnect.livestock.domain;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Immutable, already-validated owner-editable content of a livestock listing.
 * Contains no moderation fields, no owner identity, no listing status: ownership
 * always comes from the server-side authenticated principal; moderation +
 * listing status are server-controlled. Region/district consistency is validated
 * by the application service against shared location reference data.
 */
public record LivestockListingDetails(
        String title,
        String description,
        LivestockType livestockType,
        String breed,
        LivestockGender gender,
        Integer ageInMonths,
        BigDecimal weightKg,
        int quantity,
        BigDecimal price,
        String currency,
        UUID regionId,
        UUID districtId,
        String address,
        String contactPhone
) {

    public static final int MIN_REJECTION_REASON_LENGTH = 3;
    public static final int MAX_QUANTITY = 10000;
    public static final int MAX_AGE_MONTHS = 600;
    public static final int MAX_TITLE_LENGTH = 160;
    public static final int MAX_BREED_LENGTH = 100;
    public static final int MAX_ADDRESS_LENGTH = 255;
    public static final int MAX_CONTACT_PHONE_LENGTH = 32;
    public static final BigDecimal MAX_PRICE = new BigDecimal("9999999999999.99");
    public static final String CURRENCY_UZS = "UZS";

    public LivestockListingDetails {
        title = requireText(title, "title", MAX_TITLE_LENGTH);
        description = requireText(description, "description", null);
        if (livestockType == null) {
            throw LivestockErrors.invalidDetails("livestockType is required");
        }
        if (gender == null) {
            throw LivestockErrors.invalidDetails("gender is required");
        }
        breed = maxLength(blankToNull(breed), "breed", MAX_BREED_LENGTH);
        if (ageInMonths != null && (ageInMonths < 0 || ageInMonths > MAX_AGE_MONTHS)) {
            throw LivestockErrors.invalidDetails(
                    "ageInMonths must be between 0 and " + MAX_AGE_MONTHS);
        }
        if (weightKg != null && weightKg.signum() < 0) {
            throw LivestockErrors.invalidDetails("weightKg must not be negative");
        }
        if (quantity < 1 || quantity > MAX_QUANTITY) {
            throw LivestockErrors.invalidDetails(
                    "quantity must be between 1 and " + MAX_QUANTITY);
        }
        if (price == null || price.signum() < 0 || price.compareTo(MAX_PRICE) > 0) {
            throw LivestockErrors.invalidDetails("price must be a non-negative amount");
        }
        // Normalize price scale to 2 for monetary precision.
        price = price.setScale(2, java.math.RoundingMode.HALF_UP);
        currency = normalizeCurrency(currency);
        if (regionId == null) {
            throw LivestockErrors.invalidLocation("regionId is required");
        }
        if (districtId == null) {
            throw LivestockErrors.invalidLocation("districtId is required");
        }
        address = maxLength(blankToNull(address), "address", MAX_ADDRESS_LENGTH);
        contactPhone = requireText(contactPhone, "contactPhone", MAX_CONTACT_PHONE_LENGTH);
    }

    private static String requireText(String value, String field, Integer maxLength) {
        if (value == null || value.isBlank()) {
            throw LivestockErrors.invalidDetails(field + " is required");
        }
        String trimmed = value.trim();
        return maxLength == null ? trimmed : maxLength(trimmed, field, maxLength);
    }

    private static String maxLength(String value, String field, int maxLength) {
        if (value != null && value.length() > maxLength) {
            throw LivestockErrors.invalidDetails(
                    field + " must be at most " + maxLength + " characters");
        }
        return value;
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    /** MVP currency is UZS only. */
    private static String normalizeCurrency(String value) {
        String effective = (value == null || value.isBlank()) ? CURRENCY_UZS : value.trim().toUpperCase(java.util.Locale.ROOT);
        if (!CURRENCY_UZS.equals(effective)) {
            throw LivestockErrors.invalidDetails("currency must be " + CURRENCY_UZS);
        }
        return CURRENCY_UZS;
    }
}
