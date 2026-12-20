package com.vetconnect.shared.notification;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.util.UUID;
import org.junit.jupiter.api.Test;

class NotificationEventListenerTest {

    private final NotificationService notificationService = mock(NotificationService.class);
    private final NotificationEventListener listener = new NotificationEventListener(notificationService);

    private final NotificationEvent event = new NotificationEvent(
            UUID.randomUUID(), "TYPE", "CATEGORY", "Title", "Message", null, null, null);

    @Test
    void storesEvent() {
        listener.onNotificationEvent(event);

        verify(notificationService).createNotification(event);
    }

    @Test
    void storageFailureNeverPropagatesToBusinessOperation() {
        doThrow(new RuntimeException("database down"))
                .when(notificationService).createNotification(event);

        assertThatCode(() -> listener.onNotificationEvent(event)).doesNotThrowAnyException();
    }

    @Test
    void nullEventIsIgnored() {
        assertThatCode(() -> listener.onNotificationEvent(null)).doesNotThrowAnyException();
    }
}
