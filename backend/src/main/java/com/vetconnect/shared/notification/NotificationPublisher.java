package com.vetconnect.shared.notification;

/**
 * Cross-cutting port used by business modules to request an in-app
 * notification. Implementations must never let a notification failure fail or
 * roll back the originating business operation.
 */
public interface NotificationPublisher {

    /** No-op publisher used by unit tests and non-Spring construction. */
    NotificationPublisher NO_OP = event -> {
    };

    void publish(NotificationEvent event);
}
