package com.vetconnect.shared.security;

/**
 * Request headers participating in browser CSRF protection for cookie-authenticated
 * endpoints.
 */
public final class SecurityHeaders {

    /**
     * Custom header required on refresh/logout. Browsers cannot send it on a
     * cross-site form post without a CORS preflight, which the CORS allowlist blocks.
     */
    public static final String CSRF_PROTECTION_HEADER = "X-CSRF-Protection";
    public static final String CSRF_PROTECTION_VALUE = "1";

    private SecurityHeaders() {
    }
}
