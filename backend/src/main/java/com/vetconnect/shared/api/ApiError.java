package com.vetconnect.shared.api;

import java.util.List;

/**
 * Structured error payload inside {@link ApiErrorResponse}.
 */
public record ApiError(
        String code,
        String message,
        List<ApiErrorDetail> details
) {
}
