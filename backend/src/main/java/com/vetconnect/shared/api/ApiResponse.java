package com.vetconnect.shared.api;

import com.vetconnect.shared.config.CorrelationIdContext;
import java.time.Instant;

/**
 * Standard API success envelope shared across all REST endpoints.
 */
public record ApiResponse<T>(
        boolean success,
        T data,
        Instant timestamp,
        String correlationId
) {

    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, data, Instant.now(), CorrelationIdContext.currentId());
    }
}
