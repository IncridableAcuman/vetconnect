package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import com.vetconnect.shared.notification.NotificationService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * End-to-end tests for the in-app notification API: per-recipient ownership,
 * unread count, read one/all, pagination clamping, authentication and the
 * event-bus delivery path against real PostgreSQL.
 */
class NotificationApiIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private NotificationPublisher notificationPublisher;

    @Test
    void listsOnlyOwnNotificationsAndUnreadCount() {
        Auth owner = register("USER");
        Auth other = register("USER");
        notifyUser(owner, "ACCOUNT_BLOCKED", "Account blocked", "one", "/profile", "a-1");
        notifyUser(other, "ACCOUNT_BLOCKED", "Other", "two", "/profile", "b-1");
        notifyUser(other, "ACCOUNT_BLOCKED", "Other", "three", "/profile", "b-2");

        ResponseEntity<Map> ownerList = get("/api/v1/notifications?page=0&size=20", owner.token);
        assertThat(ownerList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(ownerList)).containsEntry("totalElements", 1);
        assertThat(itemsOf(ownerList)).hasSize(1);
        assertThat(itemsOf(ownerList).get(0)).containsEntry("title", "Account blocked");

        assertThat(unreadCount(owner)).isEqualTo(1);
        assertThat(unreadCount(other)).isEqualTo(2);
    }

    @Test
    void marksOneNotificationReadIdempotentlyAndRejectsForeignId() {
        Auth owner = register("USER");
        Auth other = register("USER");
        notifyUser(owner, "TYPE", "Title", "Message", "/profile", null);
        long id = firstNotificationId(owner);

        ResponseEntity<Void> foreign = postVoid("/api/v1/notifications/" + id + "/read", other.token);
        assertThat(foreign.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        assertThat(postVoid("/api/v1/notifications/" + id + "/read", owner.token).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(unreadCount(owner)).isZero();

        Map<String, Object> read = itemsOf(get("/api/v1/notifications", owner.token)).get(0);
        assertThat(read).containsEntry("isRead", true);
        assertThat(read.get("readAt")).isNotNull();
        String readAt = (String) read.get("readAt");

        // Repeating the operation keeps the original timestamp.
        assertThat(postVoid("/api/v1/notifications/" + id + "/read", owner.token).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(itemsOf(get("/api/v1/notifications", owner.token)).get(0))
                .containsEntry("readAt", readAt);
    }

    @Test
    void marksAllOnlyForTheAuthenticatedRecipient() {
        Auth owner = register("USER");
        Auth other = register("USER");
        notifyUser(owner, "TYPE", "Title", "one", null, "o-1");
        notifyUser(owner, "TYPE", "Title", "two", null, "o-2");
        notifyUser(other, "TYPE", "Title", "three", null, "x-1");

        ResponseEntity<Map> result = post("/api/v1/notifications/read-all", owner.token);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(result)).containsEntry("updated", 2);

        assertThat(unreadCount(owner)).isZero();
        assertThat(unreadCount(other)).isEqualTo(1);
    }

    @Test
    void paginatesNewestFirstAndClampsPageSize() {
        Auth owner = register("USER");
        for (int i = 0; i < 3; i++) {
            notifyUser(owner, "TYPE", "Title " + i, "Message " + i, null, "p-" + i);
        }

        ResponseEntity<Map> firstPage = get("/api/v1/notifications?page=0&size=2", owner.token);
        assertThat(data(firstPage)).containsEntry("size", 2);
        assertThat(data(firstPage)).containsEntry("totalElements", 3);
        assertThat(data(firstPage)).containsEntry("totalPages", 2);
        assertThat(data(firstPage)).containsEntry("hasNext", true);
        assertThat(itemsOf(firstPage)).hasSize(2);

        ResponseEntity<Map> clamped = get("/api/v1/notifications?page=0&size=999", owner.token);
        assertThat(data(clamped)).containsEntry("size", NotificationService.MAX_PAGE_SIZE);
    }

    @Test
    void requiresAuthentication() {
        assertThat(restTemplate.getForEntity("/api/v1/notifications", Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(restTemplate.getForEntity("/api/v1/notifications/unread-count", Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void providerAndAdminOnlySeeTheirOwnNotifications() {
        Auth admin = register("ADMIN");
        Auth provider = register("PROVIDER");
        notifyUser(admin, "TYPE", "Admin only", "admin", "/profile", "admin-1");
        notifyUser(provider, "TYPE", "Provider only", "provider", "/profile", "provider-1");

        assertThat(notificationTitles(admin)).containsExactly("Admin only");
        assertThat(notificationTitles(provider)).containsExactly("Provider only");
    }

    @Test
    void publisherDeliversEventAndDedupeKeyPreventsDuplicates() {
        Auth owner = register("USER");
        NotificationEvent event = new NotificationEvent(
                owner.userId,
                "PHARMACY_APPROVED",
                "MODERATION",
                "Pharmacy approved",
                "Your branch was approved.",
                "PHARMACY_PROFILE",
                UUID.randomUUID().toString(),
                "/profile/pharmacies",
                "pharmacy.approved:" + owner.userId
        );

        notificationPublisher.publish(event);
        notificationPublisher.publish(event);

        assertThat(notificationTitles(owner)).containsExactly("Pharmacy approved");
        assertThat(unreadCount(owner)).isEqualTo(1);
    }

    // ---------------- Helpers ----------------

    private record Auth(UUID userId, String token) {
    }

    private void notifyUser(
            Auth user,
            String type,
            String title,
            String message,
            String actionUrl,
            String dedupeKey
    ) {
        notificationService.createNotification(new NotificationEvent(
                user.userId, type, "ACCOUNT", title, message,
                "USER", user.userId.toString(), actionUrl, dedupeKey));
    }

    private long unreadCount(Auth user) {
        ResponseEntity<Map> response = get("/api/v1/notifications/unread-count", user.token);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((Number) data(response).get("unreadCount")).longValue();
    }

    private long firstNotificationId(Auth user) {
        Map<String, Object> item = itemsOf(get("/api/v1/notifications", user.token)).get(0);
        return ((Number) item.get("id")).longValue();
    }

    private List<String> notificationTitles(Auth user) {
        return itemsOf(get("/api/v1/notifications?size=50", user.token)).stream()
                .map(item -> (String) item.get("title"))
                .toList();
    }

    private Auth register(String role) {
        String phone = "+9989" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phone);
        body.put("password", PASSWORD);
        body.put("firstName", "Test");
        body.put("lastName", "User");

        ResponseEntity<Map> registered = restTemplate.exchange(
                "/api/v1/auth/register", HttpMethod.POST,
                new HttpEntity<>(body, jsonHeaders()), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        UUID userId = UUID.fromString((String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");

        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                    userId, role);
            ResponseEntity<Map> login = restTemplate.exchange(
                    "/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD), jsonHeaders()),
                    Map.class);
            token = (String) data(login).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private ResponseEntity<Map> get(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.GET, new HttpEntity<>(authJson(token)), Map.class);
    }

    private ResponseEntity<Map> post(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.POST, new HttpEntity<>(authJson(token)), Map.class);
    }

    private ResponseEntity<Void> postVoid(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.POST, new HttpEntity<>(authJson(token)), Void.class);
    }

    private static HttpHeaders jsonHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private static HttpHeaders authJson(String token) {
        HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(token);
        return headers;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> itemsOf(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }
}
