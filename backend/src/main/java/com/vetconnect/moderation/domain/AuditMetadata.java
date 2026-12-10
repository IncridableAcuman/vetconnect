package com.vetconnect.moderation.domain;

import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * Allowlist validation for audit metadata.
 *
 * <p>Audit metadata is admin-visible and long-lived, so it may only contain the
 * documented non-sensitive keys with simple values. Credentials, tokens,
 * secrets, contact details and free-form personal data are rejected by
 * construction.</p>
 */
public final class AuditMetadata {

    /** Only these keys may be stored. Extend deliberately, never generically. */
    public static final Set<String> ALLOWED_KEYS = Set.of(
            "previousStatus",
            "newStatus",
            "roles",
            "applicationId"
    );

    public static final int MAX_VALUE_LENGTH = 500;

    /** Letters, digits and simple separators used by statuses, UUIDs and role lists. */
    private static final Pattern SAFE_VALUE = Pattern.compile("^[A-Za-z0-9_,.: -]+$");

    private static final Set<String> FORBIDDEN_VALUE_FRAGMENTS = Set.of(
            "password", "passwd", "secret", "token", "bearer", "authorization",
            "cookie", "eyj", "@"
    );

    private AuditMetadata() {
    }

    public static Map<String, String> validate(Map<String, String> raw) {
        if (raw == null || raw.isEmpty()) {
            return Map.of();
        }
        Map<String, String> validated = new TreeMap<>();
        raw.forEach((key, value) -> validated.put(validateKey(key), validateValue(key, value)));
        return Collections.unmodifiableMap(validated);
    }

    /**
     * Read-side defense for legacy rows written before the write allowlist
     * existed. Unsafe keys and values are omitted (never mutated in storage);
     * long values are truncated. This method never throws.
     */
    public static Map<String, String> sanitizeForRead(Map<String, String> raw) {
        if (raw == null || raw.isEmpty()) {
            return Map.of();
        }
        Map<String, String> safe = new TreeMap<>();
        raw.forEach((key, value) -> {
            if (key == null || value == null || !ALLOWED_KEYS.contains(key)) {
                return;
            }
            String trimmed = value.trim();
            if (trimmed.isEmpty()) {
                return;
            }
            if (trimmed.length() > MAX_VALUE_LENGTH) {
                trimmed = trimmed.substring(0, MAX_VALUE_LENGTH);
            }
            String lower = trimmed.toLowerCase(Locale.ROOT);
            for (String fragment : FORBIDDEN_VALUE_FRAGMENTS) {
                if (lower.contains(fragment)) {
                    return;
                }
            }
            safe.put(key, trimmed);
        });
        return Collections.unmodifiableMap(safe);
    }

    private static String validateKey(String key) {
        if (key == null || !ALLOWED_KEYS.contains(key)) {
            throw new IllegalArgumentException("Unsupported audit metadata field: " + key);
        }
        return key;
    }

    private static String validateValue(String key, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Audit metadata value is empty for field: " + key);
        }
        String trimmed = value.trim();
        if (trimmed.length() > MAX_VALUE_LENGTH) {
            throw new IllegalArgumentException(
                    "Audit metadata value is too long for field: " + key);
        }
        if (!SAFE_VALUE.matcher(trimmed).matches()) {
            throw new IllegalArgumentException(
                    "Audit metadata value has an unsupported character for field: " + key);
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        for (String fragment : FORBIDDEN_VALUE_FRAGMENTS) {
            if (lower.contains(fragment)) {
                throw new IllegalArgumentException(
                        "Audit metadata value looks sensitive for field: " + key);
            }
        }
        return trimmed;
    }
}
