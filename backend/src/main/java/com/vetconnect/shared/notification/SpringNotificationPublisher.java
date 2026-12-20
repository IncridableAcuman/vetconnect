package com.vetconnect.shared.notification;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * Publishes {@link NotificationEvent}s through Spring's event bus. A
 * transactional listener stores the notification after the business
 * transaction commits, so rolled-back business operations never create a
 * notification and notification errors never affect the caller.
 */
@Component
public class SpringNotificationPublisher implements NotificationPublisher {

    private final ApplicationEventPublisher applicationEventPublisher;

    public SpringNotificationPublisher(ApplicationEventPublisher applicationEventPublisher) {
        this.applicationEventPublisher = applicationEventPublisher;
    }

    @Override
    public void publish(NotificationEvent event) {
        if (event == null) {
            return;
        }
        try {
            applicationEventPublisher.publishEvent(event);
        } catch (RuntimeException ex) {
            // Publishing must never break the business operation.
        }
    }
}
