package com.vetconnect.identity.domain;

import com.vetconnect.identity.domain.exception.IdentityErrors;
import java.util.regex.Pattern;

/**
 * Uzbekistan phone number normalized to the E.164-compatible {@code +998XXXXXXXXX} format.
 */
public final class UzbekPhoneNumber {

    private static final Pattern NORMALIZED = Pattern.compile("^\\+998\\d{9}$");
    private static final int COUNTRY_CODE_DIGITS = 12;

    private final String value;

    private UzbekPhoneNumber(String value) {
        this.value = value;
    }

    /**
     * Normalizes user input before persistence and lookup. Accepts {@code +998...},
     * {@code 998...}, a 9-digit local number, or a legacy {@code 8...} prefix.
     */
    public static UzbekPhoneNumber of(String raw) {
        String normalized = normalize(raw);
        if (!NORMALIZED.matcher(normalized).matches()) {
            throw IdentityErrors.invalidPhoneNumber();
        }
        return new UzbekPhoneNumber(normalized);
    }

    public static String normalize(String raw) {
        if (raw == null) {
            throw IdentityErrors.invalidPhoneNumber();
        }
        String compact = raw.trim()
                .replace(" ", "")
                .replace("-", "")
                .replace("(", "")
                .replace(")", "")
                .replace("\u00A0", "");
        if (compact.isEmpty()) {
            throw IdentityErrors.invalidPhoneNumber();
        }
        if (compact.startsWith("+")) {
            compact = compact.substring(1);
        } else if (compact.startsWith("00")) {
            compact = compact.substring(2);
        }

        String digits = compact.replaceAll("\\D", "");

        if (digits.length() == 9) {
            return "+998" + digits;
        }
        if (digits.length() == COUNTRY_CODE_DIGITS && digits.startsWith("998")) {
            return "+" + digits;
        }
        if (digits.length() == 10 && digits.startsWith("8")) {
            return "+998" + digits.substring(1);
        }
        throw IdentityErrors.invalidPhoneNumber();
    }

    public String value() {
        return value;
    }

    @Override
    public String toString() {
        return value;
    }
}
