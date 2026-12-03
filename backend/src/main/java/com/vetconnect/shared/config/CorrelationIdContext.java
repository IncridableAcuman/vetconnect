package com.vetconnect.shared.config;

import java.util.UUID;
import org.slf4j.MDC;

/**
 * Provides thread-bound correlation ID lookup backed by SLF4J MDC.
 */
public final class CorrelationIdContext {

    public static final String MDC_KEY = "correlationId";
    public static final String HEADER_NAME = "X-Correlation-Id";

    private CorrelationIdContext() {
    }

    public static String currentId() {
        String id = MDC.get(MDC_KEY);
        return (id == null || id.isBlank()) ? UUID.randomUUID().toString() : id;
    }
}
