package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.data;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.jsonHeaders;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.notification.Notification;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import com.vetconnect.shared.notification.NotificationRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * R4 notification system against the real PostgreSQL-backed application:
 * authentication, recipient ownership, pagination, unread count, mark read /
 * mark all, event integration and failure isolation.
 */
class NotificationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private NotificationPublisher notificationPublisher;

    @Autowired
    private PlatformTransactionManager transactionManager;

    // ---------------- security ----------------

    @Test
    void endpointsRequireAuthentication() {
        assertThat(restTemplate.getForEntity("/api/v1/notifications", Map.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(restTemplate.getForEntity("/api/v1/notifications/unread-count", Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        ResponseEntity<Map> markAll = restTemplate.exchange(
                "/api/v1/notifications/read-all", HttpMethod.POST,
                new HttpEntity<>(jsonHeaders()), Map.class);
        assertThat(markAll.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        ResponseEntity<Map> markOne = restTemplate.exchange(
                "/api/v1/notifications/1/read", HttpMethod.POST,
                new HttpEntity<>(jsonHeaders()), Map.class);
        assertThat(markOne.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // ---------------- ownership, pagination, unread count ----------------

    @Test
    void listAndUnreadCountAreScopedToAuthenticatedRecipientWithPagination() {
        Auth alice = register("USER");
        Auth bob = register("USER");
        for (int i = 0; i < 25; i++) {
            seedNotification(alice.userId, "alice-" + i, false);
        }
        for (int i = 0; i < 3; i++) {
            seedNotification(bob.userId, "bob-" + i, false);
        }

        ResponseEntity<Map> page0 = get(
                "/api/v1/notifications?page=0&size=10", alice.token);
        assertThat(page0.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(page0)).containsEntry("page", 0);
        assertThat(data(page0)).containsEntry("size", 10);
        assertThat(data(page0)).containsEntry("totalElements", 25);
        assertThat(data(page0)).containsEntry("totalPages", 3);
        assertThat(data(page0)).containsEntry("hasNext", true);
        assertThat(data(page0)).containsEntry("hasPrevious", false);
        List<Map<String, Object>> items0 = itemsOf(page0);
        assertThat(items0).hasSize(10);
        assertThat(items0).allSatisfy(item ->
                assertThat((String) item.get("title")).startsWith("alice-"));

        ResponseEntity<Map> page2 = get(
                "/api/v1/notifications?page=2&size=10", alice.token);
        List<Map<String, Object>> items2 = itemsOf(page2);
        assertThat(items2).hasSize(5);
        assertThat(data(page2)).containsEntry("hasNext", false);
        assertThat(data(page2)).containsEntry("hasPrevious", true);
        assertThat(items2).allSatisfy(item ->
                assertThat((String) item.get("title")).startsWith("alice-"));

        assertThat(data(get("/api/v1/notifications/unread-count", alice.token)))
                .containsEntry("unreadCount", 25);
        assertThat(data(get("/api/v1/notifications/unread-count", bob.token)))
                .containsEntry("unreadCount", 3);
    }

    @Test
    void markAsReadEnforcesOwnershipAndIsIdempotent() {
        Auth alice = register("USER");
        Auth bob = register("USER");
        Notification aliceRow = seedNotification(alice.userId, "alice-row", false);
        Notification bobRow = seedNotification(bob.userId, "bob-row", false);

        // Alice cannot mark Bob's notification; existence is not revealed.
        ResponseEntity<Map> cross = post(
                "/api/v1/notifications/" + bobRow.getId() + "/read", alice.token);
        assertThat(cross.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(error(cross)).containsEntry("code", "RESOURCE_NOT_FOUND");
        assertThat(isRead(bobRow.getId())).isFalse();

        // Owner marks own notification as read.
        ResponseEntity<Map> own = post(
                "/api/v1/notifications/" + aliceRow.getId() + "/read", alice.token);
        assertThat(own.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(isRead(aliceRow.getId())).isTrue();
        Timestamp firstReadAt = readAt(aliceRow.getId());
        assertThat(firstReadAt).isNotNull();
        assertThat(data(get("/api/v1/notifications/unread-count", alice.token)))
                .containsEntry("unreadCount", 0);

        // Repeated mark is idempotent and keeps the original read timestamp.
        ResponseEntity<Map> again = post(
                "/api/v1/notifications/" + aliceRow.getId() + "/read", alice.token);
        assertThat(again.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(readAt(aliceRow.getId())).isEqualTo(firstReadAt);
    }

    @Test
    void markAllAsReadOnlyUpdatesCallersUnreadRows() {
        Auth alice = register("USER");
        Auth bob = register("USER");
        seedNotification(alice.userId, "alice-1", false);
        seedNotification(alice.userId, "alice-2", false);
        seedNotification(alice.userId, "alice-already-read", true);
        seedNotification(bob.userId, "bob-1", false);

        ResponseEntity<Map> result = post("/api/v1/notifications/read-all", alice.token);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(result)).containsEntry("updated", 2);

        assertThat(data(get("/api/v1/notifications/unread-count", alice.token)))
                .containsEntry("unreadCount", 0);
        assertThat(data(get("/api/v1/notifications/unread-count", bob.token)))
                .containsEntry("unreadCount", 1);
    }

    // ---------------- event integration ----------------

    @Test
    void passwordChangeEmitsSecurityNotificationWithoutSecrets() {
        Auth user = register("USER");

        org.springframework.http.HttpHeaders userHeaders = jsonHeaders();
        userHeaders.setBearerAuth(user.token);
        ResponseEntity<Map> changed = restTemplate.exchange(
                "/api/v1/users/me/password",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of(
                        "currentPassword", PASSWORD,
                        "newPassword", "NewPassword456",
                        "confirmPassword", "NewPassword456"
                ), userHeaders),
                Map.class);
        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        Map<String, Object> row = latestNotification(user.userId, "PASSWORD_CHANGED");
        assertThat(row).isNotNull();
        assertThat((String) row.get("title")).isEqualTo("Password changed");
        assertThat((String) row.get("message")).doesNotContain(PASSWORD);
        assertThat((String) row.get("message")).doesNotContain("NewPassword456");
        assertThat((String) row.get("title")).doesNotContain("NewPassword456");
        assertThat(data(get("/api/v1/notifications/unread-count", user.token)))
                .containsEntry("unreadCount", 1);
    }

    @Test
    void adminBlockAndUnblockNotifyOnlyTheTargetUser() {
        Auth admin = register("ADMIN");
        Auth target = register("USER");
        Auth bystander = register("USER");

        ResponseEntity<Map> blocked = postBody(
                "/api/v1/admin/users/" + target.userId + "/block",
                Map.of("reason", "Spam listings"),
                admin.token);
        assertThat(blocked.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(latestNotification(target.userId, "ACCOUNT_BLOCKED")).isNotNull();
        assertThat(notificationCount(bystander.userId, "ACCOUNT_BLOCKED")).isZero();

        ResponseEntity<Map> unblocked = postBody(
                "/api/v1/admin/users/" + target.userId + "/unblock",
                Map.of("reason", "Reviewed"),
                admin.token);
        assertThat(unblocked.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(latestNotification(target.userId, "ACCOUNT_UNBLOCKED")).isNotNull();
        assertThat(notificationCount(bystander.userId, "ACCOUNT_UNBLOCKED")).isZero();
    }

    @Test
    void pharmacyApprovalNotifiesTheProvider() {
        Auth admin = register("ADMIN");
        Auth provider = register("PROVIDER");
        String branchId = createBranch(provider, validBranchBody("Notification Dorixona"));

        ResponseEntity<Map> approved = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin.token);
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> row = latestNotification(provider.userId, "PHARMACY_APPROVED");
        assertThat(row).isNotNull();
        assertThat(row.get("related_entity_id")).isEqualTo(branchId);
        assertThat((String) row.get("action_url")).isEqualTo("/provider/pharmacies");
        assertThat(row.get("is_read")).isEqualTo(false);
    }

    @Test
    void duplicateEventsAreIdempotentAndRolledBackTransactionsEmitNothing() {
        Auth user = register("USER");
        NotificationEvent event = new NotificationEvent(
                user.userId,
                "DEDUPE_TEST",
                "ACCOUNT",
                "Dedupe",
                "Only one row should exist",
                "USER",
                user.userId.toString(),
                null,
                "dedupe:" + user.userId);

        notificationPublisher.publish(event);
        notificationPublisher.publish(event);
        assertThat(notificationCount(user.userId, "DEDUPE_TEST")).isEqualTo(1);

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        try {
            template.executeWithoutResult(status -> {
                notificationPublisher.publish(new NotificationEvent(
                        user.userId,
                        "ROLLBACK_TEST",
                        "ACCOUNT",
                        "Rollback",
                        "Must not be stored",
                        "USER",
                        user.userId.toString(),
                        null,
                        null));
                throw new IllegalStateException("force rollback");
            });
        } catch (IllegalStateException expected) {
            // expected rollback
        }
        assertThat(notificationCount(user.userId, "ROLLBACK_TEST")).isZero();
    }

    @Test
    void pharmacyBranchCreationNotifiesTheProviderOnce() {
        Auth provider = register("PROVIDER");
        String branchId = createBranch(provider, validBranchBody("Yangi filial"));

        Map<String, Object> row = latestNotification(provider.userId, "PHARMACY_CREATED");
        assertThat(row).isNotNull();
        assertThat(row.get("related_entity_id")).isEqualTo(branchId);
        assertThat((String) row.get("action_url")).isEqualTo("/provider/pharmacies");
        assertThat(notificationCount(provider.userId, "PHARMACY_CREATED")).isEqualTo(1);
    }

    @Test
    void livestockOwnerActionsNotifyTheOwner() {
        Auth owner = register("USER");
        String listingId = createLivestock(owner, validLivestockBody("Notification qoramol"));

        Map<String, Object> created = latestNotification(owner.userId, "LIVESTOCK_CREATED");
        assertThat(created).isNotNull();
        assertThat(created.get("related_entity_id")).isEqualTo(listingId);

        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(owner.token);
        ResponseEntity<Map> sold = restTemplate.exchange(
                "/api/v1/my/livestock/" + listingId + "/status",
                HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "SOLD"), headers),
                Map.class);
        assertThat(sold.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(latestNotification(owner.userId, "LIVESTOCK_SOLD")).isNotNull();
    }

    // ---------------- helpers ----------------

    private record Auth(UUID userId, String token) {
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

        UUID userId = UUID.fromString(
                (String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");

        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                    userId, role);
            ResponseEntity<Map> login = restTemplate.exchange(
                    "/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD),
                            jsonHeaders()),
                    Map.class);
            token = (String) data(login).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private Notification seedNotification(UUID recipient, String title, boolean read) {
        Notification notification = Notification.create(
                recipient, "SEED", "ACCOUNT", title, "Seeded notification",
                "USER", recipient.toString(), null);
        if (read) {
            notification.markAsRead(Instant.now());
        }
        return notificationRepository.save(notification);
    }

    private boolean isRead(Long id) {
        Boolean value = jdbcTemplate.queryForObject(
                "SELECT is_read FROM notifications WHERE id = ?", Boolean.class, id);
        return Boolean.TRUE.equals(value);
    }

    private Timestamp readAt(Long id) {
        return jdbcTemplate.queryForObject(
                "SELECT read_at FROM notifications WHERE id = ?", Timestamp.class, id);
    }

    private int notificationCount(UUID recipient, String type) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM notifications WHERE recipient_user_id = ? AND type = ?",
                Integer.class, recipient, type);
        return count == null ? 0 : count;
    }

    private Map<String, Object> latestNotification(UUID recipient, String type) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT title, message, related_entity_id, action_url, is_read "
                        + "FROM notifications WHERE recipient_user_id = ? AND type = ? "
                        + "ORDER BY id DESC LIMIT 1",
                recipient, type);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private ResponseEntity<Map> get(String path, String token) {
        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(token);
        return restTemplate.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), Map.class);
    }

    private ResponseEntity<Map> post(String path, String token) {
        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(token);
        return restTemplate.exchange(path, HttpMethod.POST, new HttpEntity<>(headers), Map.class);
    }

    private ResponseEntity<Map> postBody(String path, Object body, String token) {
        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(token);
        return restTemplate.exchange(path, HttpMethod.POST,
                new HttpEntity<>(body, headers), Map.class);
    }

    private String createBranch(Auth provider, Map<String, Object> body) {
        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(provider.token);
        ResponseEntity<Map> res = restTemplate.exchange(
                "/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(body, headers), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(res).get("id");
    }

    private String createLivestock(Auth owner, Map<String, Object> body) {
        org.springframework.http.HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(owner.token);
        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/my/livestock", HttpMethod.POST,
                new HttpEntity<>(body, headers), Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(created).get("id");
    }

    private Map<String, Object> validLivestockBody(String title) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY name_uz LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1",
                UUID.class, regionId);
        Map<String, Object> body = new HashMap<>();
        body.put("title", title);
        body.put("description", "Sog'lom qoramol");
        body.put("livestockType", "CATTLE");
        body.put("breed", "Holstein");
        body.put("gender", "FEMALE");
        body.put("ageInMonths", 24);
        body.put("quantity", 1);
        body.put("price", 1000000);
        body.put("currency", "UZS");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "12 Navoi");
        body.put("contactPhone", "+998901234567");
        return body;
    }

    private Map<String, Object> validBranchBody(String name) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY name_uz LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1",
                UUID.class, regionId);
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("description", "Veterinariya dorixonasi");
        body.put("phone", "+998901234567");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "12 Navoi street");
        body.put("workingHours", "09:00-21:00");
        return body;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> itemsOf(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }
}
