package com.vetconnect.shared.api;

import com.vetconnect.shared.config.CorrelationIdContext;
import java.time.Instant;
import java.util.List;

/**
 * Standard API error envelope shared across all REST endpoints.
 */
public record ApiErrorResponse(
        boolean success,
        ApiError error,
        Instant timestamp,
        String correlationId
) {

    public static ApiErrorResponse of(String code, String message, List<ApiErrorDetail> details) {
        return new ApiErrorResponse(
                false,
                new ApiError(code, message, details == null ? List.of() : List.copyOf(details)),
                Instant.now(),
                CorrelationIdContext.currentId()
        );
    }
}
