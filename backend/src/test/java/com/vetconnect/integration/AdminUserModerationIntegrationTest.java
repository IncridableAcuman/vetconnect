package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import com.vetconnect.veterinary.domain.VeterinaryProfileDetails;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * M06.2B account moderation integration tests on PostgreSQL 16.
 *
 * <p>Covers the block/unblock transaction boundary, security guards, audit
 * atomicity, token revocation, authentication effects, owner-content
 * suspension/restore and concurrency on a real database.</p>
 */
class AdminUserModerationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PlatformTransactionManager transactionManager;
    @MockitoSpyBean private RefreshTokenRepository refreshTokenRepository;
    @MockitoSpyBean private VeterinaryProfileRepository veterinaryProfileRepository;

    // ---------------------------------------------------------------- block

    @Test
    void blockUserSucceedsRevokesTokensAndWritesOneAudit() {
        Session admin = admin();
        Session user = user();

        ResponseEntity<Map> response = block(user.userId(), admin.accessToken(), "fraudulent behaviour");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> data = IdentityApiTestSupport.data(response);
        assertThat(data.get("userId")).isEqualTo(user.userId().toString());
        assertThat(data.get("action")).isEqualTo("BLOCK");
        assertThat(data.get("accountStatus")).isEqualTo("BLOCKED");
        assertThat(accountStatus(user.userId())).isEqualTo("BLOCKED");
        assertThat(activeRefreshTokens(user.userId())).isZero();
        assertThat(auditCount(user.userId())).isEqualTo(1);

        Map<String, Object> audit = jdbcTemplate.queryForMap(
                "SELECT target_type, action_type, reason, metadata::text AS metadata "
                        + "FROM moderation_actions WHERE target_id = ?", user.userId());
        assertThat(audit.get("target_type")).isEqualTo("USER");
        assertThat(audit.get("action_type")).isEqualTo("BLOCK_USER");
        assertThat(audit.get("reason")).isEqualTo("fraudulent behaviour");
        assertThat((String) audit.get("metadata"))
                .contains("previousStatus").contains("ACTIVE")
                .contains("newStatus").contains("BLOCKED");
    }

    @Test
    void blockProviderSucceeds() {
        Session admin = admin();
        Session provider = provider();

        ResponseEntity<Map> response = block(provider.userId(), admin.accessToken(), "policy violation");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(accountStatus(provider.userId())).isEqualTo("BLOCKED");
        assertThat(auditCount(provider.userId())).isEqualTo(1);
    }

    @Test
    void blockHidesPublicOwnerContentAndUnblockRestoresIt() {
        Session admin = admin();
        UUID ownerId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, password_hash, first_name, last_name,
                                   account_status, created_at, updated_at)
                VALUES (?, ?, ?, 'Content', 'Owner', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                ownerId, IdentityApiTestSupport.randomPhone(),
                "$2a$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456789");

        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1", UUID.class, regionId);

        VeterinaryProfile profile = VeterinaryProfile.create(ownerId, new VeterinaryProfileDetails(
                "Content", "Owner", "Dr. vet. med.", "Cattle", 5,
                "Institute", "Public profile", "+998901112233",
                regionId, districtId, "1 Main street"));
        profile.approve(admin.userId(), Instant.now());
        veterinaryProfileRepository.save(profile);

        assertThat(publicVeterinarian(profile.getId())).isEqualTo(HttpStatus.OK);

        assertThat(block(ownerId, admin.accessToken(), "abuse report").getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(publicVeterinarian(profile.getId())).isEqualTo(HttpStatus.NOT_FOUND);

        assertThat(unblock(ownerId, admin.accessToken(), "appeal accepted").getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(publicVeterinarian(profile.getId())).isEqualTo(HttpStatus.OK);
    }

    // -------------------------------------------------------------- unblock

    @Test
    void unblockBlockedUserWritesOneAudit() {
        Session admin = admin();
        Session user = user();
        block(user.userId(), admin.accessToken(), "temporary hold");

        ResponseEntity<Map> response = unblock(user.userId(), admin.accessToken(), "appeal accepted");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> data = IdentityApiTestSupport.data(response);
        assertThat(data.get("action")).isEqualTo("UNBLOCK");
        assertThat(data.get("accountStatus")).isEqualTo("ACTIVE");
        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(user.userId())).isEqualTo(2); // one block + one unblock

        Map<String, Object> audit = jdbcTemplate.queryForMap(
                "SELECT action_type, metadata::text AS metadata FROM moderation_actions "
                        + "WHERE target_id = ? AND action_type = 'UNBLOCK_USER'", user.userId());
        assertThat((String) audit.get("metadata"))
                .contains("previousStatus").contains("BLOCKED")
                .contains("newStatus").contains("ACTIVE");
    }

    // ------------------------------------------------------------- security

    @Test
    void guestCannotModerate() {
        UUID target = UUID.randomUUID();
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/users/" + target + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "no auth"), IdentityApiTestSupport.jsonHeaders()),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void regularUserCannotModerate() {
        Session user = user();
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/users/" + UUID.randomUUID() + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not allowed"),
                        IdentityApiTestSupport.bearer(user.accessToken())),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void providerCannotModerate() {
        Session provider = provider();
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/users/" + UUID.randomUUID() + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not allowed"),
                        IdentityApiTestSupport.bearer(provider.accessToken())),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void adminCannotBlockThemselves() {
        Session admin = admin();
        ResponseEntity<Map> response = block(admin.userId(), admin.accessToken(), "self block attempt");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(errorCode(response)).isEqualTo("CANNOT_BLOCK_SELF");
        assertThat(accountStatus(admin.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(admin.userId())).isZero();
    }

    @Test
    void adminCannotBlockAnotherAdmin() {
        Session actor = admin();
        Session other = admin();

        ResponseEntity<Map> response = block(other.userId(), actor.accessToken(), "peer block attempt");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(errorCode(response)).isEqualTo("ADMIN_ACCOUNT_PROTECTED");
        assertThat(accountStatus(other.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(other.userId())).isZero();
    }

    @Test
    void unknownUserReturnsNotFound() {
        Session admin = admin();
        ResponseEntity<Map> response = block(UUID.randomUUID(), admin.accessToken(), "unknown target");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void invalidTransitionsReturnConflict() {
        Session admin = admin();
        Session user = user();
        block(user.userId(), admin.accessToken(), "first block");

        assertThat(block(user.userId(), admin.accessToken(), "second block").getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);

        Session active = user();
        assertThat(unblock(active.userId(), admin.accessToken(), null).getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);

        // Repeated operations never multiply audit rows.
        assertThat(auditCount(user.userId())).isEqualTo(1);
        assertThat(auditCount(active.userId())).isZero();
    }

    @Test
    void missingBlockReasonIsRejected() {
        Session admin = admin();
        Session user = user();

        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/users/" + user.userId() + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "  "),
                        IdentityApiTestSupport.bearer(admin.accessToken())),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(user.userId())).isZero();
    }

    // ------------------------------------------------------------ rollback

    @Test
    void tokenRevocationFailureRollsBackEverything() {
        Session admin = admin();
        Session user = user();
        doThrow(new IllegalStateException("token store unavailable"))
                .when(refreshTokenRepository).revokeAllForUser(any(), any());

        block(user.userId(), admin.accessToken(), "will roll back");

        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(user.userId())).isZero();
    }

    @Test
    void ownerSuspensionFailureRollsBackEverything() {
        Session admin = admin();
        Session user = user();
        doThrow(new IllegalStateException("veterinary module unavailable"))
                .when(veterinaryProfileRepository).findActiveByProviderUserId(any());

        block(user.userId(), admin.accessToken(), "will roll back");

        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(activeRefreshTokens(user.userId())).isEqualTo(1);
        assertThat(auditCount(user.userId())).isZero();
    }

    // ------------------------------------------------------ authentication

    @Test
    void blockedUserCannotLoginRefreshOrUseOldAccessToken() {
        Session admin = admin();
        Session user = user();
        block(user.userId(), admin.accessToken(), "security hold");

        assertThat(IdentityApiTestSupport.login(
                restTemplate, user.phoneNumber(), PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);

        assertThat(IdentityApiTestSupport.refresh(
                restTemplate, user.refreshCookie()).getStatusCode().is2xxSuccessful())
                .isFalse();

        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(user.accessToken())),
                Map.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    // --------------------------------------------------------- concurrency

    @Test
    void parallelBlocksProduceOneSuccessAndOneAudit() throws Exception {
        Session admin = admin();
        Session user = user();

        List<ResponseEntity<Map>> responses = runConcurrently(
                () -> block(user.userId(), admin.accessToken(), "race block"));

        List<HttpStatus> statuses = responses.stream()
                .map(r -> HttpStatus.valueOf(r.getStatusCode().value()))
                .toList();
        assertThat(statuses).containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
        assertThat(accountStatus(user.userId())).isEqualTo("BLOCKED");
        assertThat(auditCount(user.userId())).isEqualTo(1);
    }

    @Test
    void parallelUnblocksProduceOneSuccessAndOneAudit() throws Exception {
        Session admin = admin();
        Session user = user();
        block(user.userId(), admin.accessToken(), "before race");
        long auditsBefore = auditCount(user.userId());

        List<ResponseEntity<Map>> responses = runConcurrently(
                () -> unblock(user.userId(), admin.accessToken(), "race unblock"));

        List<HttpStatus> statuses = responses.stream()
                .map(r -> HttpStatus.valueOf(r.getStatusCode().value()))
                .toList();
        assertThat(statuses).containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(user.userId())).isEqualTo(auditsBefore + 1);
    }

    @Test
    void lockTimeoutIsMappedToConflict() throws Exception {
        Session admin = admin();
        Session user = user();

        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        Thread holder = new Thread(() -> new TransactionTemplate(transactionManager)
                .executeWithoutResult(status -> {
                    jdbcTemplate.queryForObject(
                            "SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, user.userId());
                    locked.countDown();
                    try {
                        release.await(20, TimeUnit.SECONDS);
                    } catch (InterruptedException ex) {
                        Thread.currentThread().interrupt();
                    }
                }));
        holder.start();
        assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();
        try {
            ResponseEntity<Map> response = block(user.userId(), admin.accessToken(), "timeout check");
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(errorCode(response)).isEqualTo("CONCURRENT_MODIFICATION");
        } finally {
            release.countDown();
            holder.join(10_000);
        }
        assertThat(accountStatus(user.userId())).isEqualTo("ACTIVE");
        assertThat(auditCount(user.userId())).isZero();
    }

    private List<ResponseEntity<Map>> runConcurrently(
            java.util.concurrent.Callable<ResponseEntity<Map>> action) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return action.call();
                }));
            }
            start.countDown();
            List<ResponseEntity<Map>> responses = new ArrayList<>();
            for (Future<ResponseEntity<Map>> future : futures) {
                responses.add(future.get(20, TimeUnit.SECONDS));
            }
            return responses;
        } finally {
            pool.shutdownNow();
        }
    }

    // ------------------------------------------------------ directory view

    @Test
    void blockedAndUnblockedStatusIsReflectedInTheAdminDirectory() {
        Session admin = admin();
        String phone = IdentityApiTestSupport.randomPhone();
        String email = "directory-" + UUID.randomUUID() + "@example.uz";
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Directory", "Target", email);
        UUID userId = IdentityApiTestSupport.userId(registered);

        block(userId, admin.accessToken(), "directory check");

        Map<String, Object> blockedRow = findInDirectory(admin.accessToken(), email);
        assertThat(blockedRow.get("id")).isEqualTo(userId.toString());
        assertThat(blockedRow.get("accountStatus")).isEqualTo("BLOCKED");

        ResponseEntity<Map> blockedDetail = restTemplate.exchange(
                "/api/v1/admin/users/" + userId,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.accessToken())),
                Map.class);
        assertThat(IdentityApiTestSupport.data(blockedDetail).get("accountStatus"))
                .isEqualTo("BLOCKED");

        unblock(userId, admin.accessToken(), null);

        assertThat(findInDirectory(admin.accessToken(), email).get("accountStatus"))
                .isEqualTo("ACTIVE");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> findInDirectory(String token, String query) {
        // Pass the raw query: TestRestTemplate's URI template handler performs the
        // single required encoding. Pre-encoding would double-encode '%'.
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/users?q={q}&page=0&size=10",
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)),
                Map.class,
                query);
        List<Map<String, Object>> items =
                (List<Map<String, Object>>) IdentityApiTestSupport.data(response).get("items");
        return items.stream()
                .filter(item -> query.equalsIgnoreCase((String) item.get("email")))
                .findFirst()
                .orElseThrow();
    }

    // ------------------------------------------------------------- helpers

    private record Session(UUID userId, String phoneNumber, String accessToken, String refreshCookie) { }

    private Session user() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Regular", "User", null);
        return new Session(
                IdentityApiTestSupport.userId(registered),
                phone,
                IdentityApiTestSupport.accessToken(registered),
                IdentityApiTestSupport.refreshCookie(registered));
    }

    private Session provider() {
        return withRole("PROVIDER", "Provider", "User");
    }

    private Session admin() {
        return withRole("ADMIN", "Moderation", "Admin");
    }

    private Session withRole(String role, String firstName, String lastName) {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, firstName, lastName, null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                userId, role);
        ResponseEntity<Map> login = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        return new Session(
                userId,
                phone,
                IdentityApiTestSupport.accessToken(login),
                IdentityApiTestSupport.refreshCookie(login));
    }

    private ResponseEntity<Map> block(UUID target, String token, String reason) {
        return restTemplate.exchange(
                "/api/v1/admin/users/" + target + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", reason), IdentityApiTestSupport.bearer(token)),
                Map.class);
    }

    private ResponseEntity<Map> unblock(UUID target, String token, String reason) {
        Map<String, Object> body = reason == null ? Map.of() : Map.of("reason", reason);
        return restTemplate.exchange(
                "/api/v1/admin/users/" + target + "/unblock",
                HttpMethod.POST,
                new HttpEntity<>(body, IdentityApiTestSupport.bearer(token)),
                Map.class);
    }

    private HttpStatus publicVeterinarian(UUID profileId) {
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/veterinarians/" + profileId,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.jsonHeaders()),
                Map.class);
        return HttpStatus.valueOf(response.getStatusCode().value());
    }

    @SuppressWarnings("unchecked")
    private String errorCode(ResponseEntity<Map> response) {
        Map<String, Object> error = (Map<String, Object>) response.getBody().get("error");
        return (String) error.get("code");
    }

    private String accountStatus(UUID userId) {
        return jdbcTemplate.queryForObject(
                "SELECT account_status FROM users WHERE id = ?", String.class, userId);
    }

    private int activeRefreshTokens(UUID userId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL",
                Integer.class, userId);
    }

    private int auditCount(UUID targetId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ?",
                Integer.class, targetId);
    }
}
