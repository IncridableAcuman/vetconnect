package com.vetconnect.shared.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Stores notifications for business events after the originating transaction
 * commits. A storage failure is logged without the recipient payload and never
 * propagates to the business operation; the event message never contains
 * credentials or tokens.
 */
@Component
public class NotificationEventListener {

    private static final Logger log = LoggerFactory.getLogger(NotificationEventListener.class);

    private final NotificationService notificationService;

    public NotificationEventListener(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onNotificationEvent(NotificationEvent event) {
        if (event == null) {
            return;
        }
        try {
            notificationService.createNotification(event);
        } catch (RuntimeException ex) {
            // Notification delivery is best-effort. The business operation has
            // already committed and must stay successful.
            log.warn("Notification could not be stored ({}); business operation is unaffected",
                    ex.getClass().getSimpleName());
        }
    }
}
