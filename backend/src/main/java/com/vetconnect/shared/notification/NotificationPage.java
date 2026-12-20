package com.vetconnect.shared.notification;

import java.util.List;

/** One page of a recipient's notifications plus the total row count. */
public record NotificationPage(List<Notification> items, long totalElements) {

    public NotificationPage {
        items = items == null ? List.of() : List.copyOf(items);
    }
}
