package com.vetconnect.shared.api;

/**
 * Field-level validation or request error detail.
 */
public record ApiErrorDetail(
        String field,
        String message
) {
}
