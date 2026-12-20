package com.vetconnect.shared.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class NotificationTest {

    private static final UUID RECIPIENT = UUID.randomUUID();

    @Test
    void createTrimsTextAndStartsUnread() {
        Notification notification = Notification.create(
                RECIPIENT,
                "  ACCOUNT_BLOCKED  ",
                " ACCOUNT ",
                " Account blocked ",
                " Your account was blocked. ",
                " USER ",
                " entity-1 ",
                " /profile ",
                " dedupe-1 "
        );

        assertThat(notification.getRecipientUserId()).isEqualTo(RECIPIENT);
        assertThat(notification.getType()).isEqualTo("ACCOUNT_BLOCKED");
        assertThat(notification.getCategory()).isEqualTo("ACCOUNT");
        assertThat(notification.getTitle()).isEqualTo("Account blocked");
        assertThat(notification.getActionUrl()).isEqualTo("/profile");
        assertThat(notification.getDedupeKey()).isEqualTo("dedupe-1");
        assertThat(notification.isRead()).isFalse();
        assertThat(notification.getReadAt()).isNull();
    }

    @Test
    void createRejectsMissingRequiredFields() {
        assertThatThrownBy(() -> Notification.create(
                null, "TYPE", "CATEGORY", "Title", "Message", null, null, null, null))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> Notification.create(
                RECIPIENT, " ", "CATEGORY", "Title", "Message", null, null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", " ", null, null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void actionUrlMustBeSafeInternalPath() {
        for (String unsafe : new String[]{
                "javascript:alert(1)",
                "https://evil.example/phish",
                "//evil.example/phish",
                "/\\evil.example",
                "data:text/html,<script>alert(1)</script>"
        }) {
            assertThatThrownBy(() -> Notification.create(
                    RECIPIENT, "TYPE", "CATEGORY", "Title", "Message",
                    null, null, unsafe, null))
                    .as("unsafe action url %s", unsafe)
                    .isInstanceOf(IllegalArgumentException.class);
        }

        Notification safe = Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message",
                null, null, "/profile/notifications", null);
        assertThat(safe.getActionUrl()).isEqualTo("/profile/notifications");
    }

    @Test
    void markAsReadIsIdempotentAndKeepsFirstTimestamp() {
        Notification notification = Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, null);
        Instant first = Instant.parse("2026-01-01T00:00:00Z");

        notification.markAsRead(first);
        notification.markAsRead(first.plusSeconds(60));

        assertThat(notification.isRead()).isTrue();
        assertThat(notification.getReadAt()).isEqualTo(first);
    }

    @Test
    void toStringNeverExposesMessageActionUrlOrSecrets() {
        Notification notification = Notification.create(
                RECIPIENT,
                "PASSWORD_RESET",
                "SECURITY",
                "Password reset requested",
                "Sensitive message body with token abc123",
                "USER",
                "entity-1",
                "/profile",
                null
        );

        String rendered = notification.toString();

        assertThat(rendered).contains("PASSWORD_RESET");
        assertThat(rendered).doesNotContain("Sensitive message body");
        assertThat(rendered).doesNotContain("abc123");
        assertThat(rendered).doesNotContain("/profile");
    }
}
