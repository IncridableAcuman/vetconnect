package com.vetconnect.shared.api;

import java.util.List;

/**
 * Standard paginated response payload used inside {@link ApiResponse}.
 */
public record PageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        boolean hasPrevious
) {
}
