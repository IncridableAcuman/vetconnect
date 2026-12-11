package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

/**
 * M06.6 photo storage/security E2E (spec §4F): declared MIME is never trusted
 * against the file signature, empty files are rejected, client filenames and
 * traversal segments are discarded in favour of server-generated UUID keys
 * contained in the storage root, guests/other users cannot reach hidden
 * photos while an ADMIN moderator can preview them privately, and a metadata
 * persistence failure removes the stored binary (no orphan files).
 */
class PhotoStorageSecurityE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";
    private static final byte[] PNG_SIGNATURE = new byte[]{
            (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private Environment environment;
    @MockitoSpyBean private LivestockPhotoRepository photoRepository;

    @Test
    void emptyFileIsRejected() {
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);

        ResponseEntity<Map> response = upload(
                owner.accessToken(), listingId, namedResource(new byte[0], "empty.png"), null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(codeOf(response)).isEqualTo("INVALID_PHOTO");
        assertThat(photoCount(listingId)).isZero();
    }

    @Test
    void declaredMimeMismatchIsRejectedDespiteValidPngSignature() {
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);

        // Real PNG signature but declared as JPEG: the declared type is not
        // trusted to override the detected signature.
        ResponseEntity<Map> response = upload(
                owner.accessToken(), listingId,
                namedResource(PNG_SIGNATURE, "photo.png"), MediaType.IMAGE_JPEG);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(codeOf(response)).isEqualTo("UNSUPPORTED_MEDIA_TYPE");
        assertThat(photoCount(listingId)).isZero();
    }

    @Test
    void clientFilenameTraversalIsDiscardedAndStorageKeyIsServerGeneratedUuid() throws IOException {
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);

        ResponseEntity<Map> uploaded = upload(
                owner.accessToken(), listingId,
                namedResource(PNG_SIGNATURE, "../../evil.png"), null);
        assertThat(uploaded.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID photoId = UUID.fromString(String.valueOf(data(uploaded).get("id")));
        assertThat(String.valueOf(data(uploaded).get("url")))
                .doesNotContain("evil")
                .doesNotContain("..");

        String storageKey = jdbcTemplate.queryForObject(
                "SELECT storage_key FROM livestock_listing_photos WHERE id = ?",
                String.class, photoId);
        assertThat(storageKey)
                .matches("livestock/" + listingId
                        + "/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png")
                .doesNotContain("evil")
                .doesNotContain("..");

        Path root = storageRoot();
        Path stored = root.resolve(storageKey).normalize();
        assertThat(stored).startsWith(root);
        assertThat(Files.exists(stored)).isTrue();
    }

    @Test
    void guestUploadIs401OtherUserCannotReadPendingPhotoButAdminModeratorCan() {
        Session owner = registerPlainUser();
        Session other = registerPlainUser();
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        UUID listingId = createListing(owner);
        ResponseEntity<Map> uploaded = upload(
                owner.accessToken(), listingId, namedResource(PNG_SIGNATURE, "cow.png"), null);
        assertThat(uploaded.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID photoId = UUID.fromString(String.valueOf(data(uploaded).get("id")));

        // Guest upload attempt (no credentials at all).
        ResponseEntity<Map> guestUpload = upload(
                null, listingId, namedResource(PNG_SIGNATURE, "cow.png"), null);
        assertThat(guestUpload.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(photoCount(listingId)).isEqualTo(1);

        String photoUrl = "/api/v1/livestock/" + listingId + "/photos/" + photoId;

        // Another authenticated user gets the same 404 as for a missing photo.
        ResponseEntity<byte[]> otherRead = restTemplate.exchange(
                photoUrl, HttpMethod.GET,
                new HttpEntity<>(bearer(other.accessToken())), byte[].class);
        assertThat(otherRead.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // An ADMIN moderator may preview the pending photo, privately cached.
        ResponseEntity<byte[]> adminRead = restTemplate.exchange(
                photoUrl, HttpMethod.GET,
                new HttpEntity<>(bearer(admin.accessToken())), byte[].class);
        assertThat(adminRead.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(adminRead.getHeaders().getContentType().toString()).contains("image/png");
        assertThat(adminRead.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL))
                .contains("private");
        assertThat(adminRead.getHeaders().getFirst("X-Content-Type-Options"))
                .isEqualTo("nosniff");
    }

    @Test
    void binaryIsCleanedUpWhenPhotoMetadataPersistenceFails() throws IOException {
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);
        Path root = storageRoot();
        Set<String> before = snapshotFiles(root);

        doThrow(new IllegalStateException("photo metadata unavailable"))
                .when(photoRepository).save(any(LivestockPhoto.class));

        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/my/livestock/" + listingId + "/photos", HttpMethod.POST,
                multipartEntity(owner.accessToken(),
                        namedResource(PNG_SIGNATURE, "cow.png"), null),
                String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody())
                .contains("INTERNAL_SERVER_ERROR")
                .doesNotContain("stackTrace");
        assertThat(photoCount(listingId)).isZero();
        assertThat(snapshotFiles(root)).isEqualTo(before);

        ResponseEntity<Map> ownerView = restTemplate.exchange(
                "/api/v1/my/livestock/" + listingId, HttpMethod.GET,
                new HttpEntity<>(bearer(owner.accessToken())), Map.class);
        assertThat(ownerView.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((java.util.List<?>) data(ownerView).get("photos")).isEmpty();
    }

    // ------------------------------------------------------------ helpers

    private static String codeOf(ResponseEntity<Map> response) {
        if (response.getBody() == null) {
            return null;
        }
        Object error = response.getBody().get("error");
        return error instanceof Map<?, ?> map ? String.valueOf(map.get("code")) : null;
    }

    private static Map<String, Object> body(Object... entries) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < entries.length; i += 2) {
            map.put((String) entries[i], entries[i + 1]);
        }
        return map;
    }

    private Session registerPlainUser() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Photo", "Owner", null);
        return new Session(userId(registered), phone, accessToken(registered), null);
    }

    private Session registerWithRole(String role, String password) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, password, "Photo", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        return new Session(id, phone,
                accessToken(login(restTemplate, phone, password)), null);
    }

    private UUID createListing(Session owner) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", "Photo security listing " + UUID.randomUUID(),
                        "livestockType", "CATTLE",
                        "breed", "Holstein",
                        "ageInMonths", 20,
                        "quantity", 2,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Photo storage security listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "4 Photo street",
                        "contactPhone", "+998901112233",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private ResponseEntity<Map> upload(
            String token, UUID listingId, ByteArrayResource resource, MediaType partContentType) {
        String url = "/api/v1/my/livestock/" + listingId + "/photos";
        return restTemplate.exchange(
                url, HttpMethod.POST,
                multipartEntity(token, resource, partContentType), Map.class);
    }

    private HttpEntity<MultiValueMap<String, Object>> multipartEntity(
            String token, ByteArrayResource resource, MediaType partContentType) {
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        if (partContentType == null) {
            body.add("file", resource);
        } else {
            HttpHeaders partHeaders = new HttpHeaders();
            partHeaders.setContentType(partContentType);
            body.add("file", new HttpEntity<>(resource, partHeaders));
        }
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        if (token != null) {
            headers.set(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        }
        return new HttpEntity<>(body, headers);
    }

    private static ByteArrayResource namedResource(byte[] content, String filename) {
        return new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
    }

    private long photoCount(UUID listingId) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM livestock_listing_photos WHERE listing_id = ?",
                Long.class, listingId);
        return count == null ? 0L : count;
    }

    private Path storageRoot() {
        String raw = environment.getProperty("livestock.storage-root");
        String resolved = raw == null
                ? System.getProperty("java.io.tmpdir") + "/vetconnect-livestock-photos"
                : environment.resolvePlaceholders(raw);
        return Paths.get(resolved).toAbsolutePath().normalize();
    }

    private static Set<String> snapshotFiles(Path root) throws IOException {
        if (!Files.exists(root)) {
            return Set.of();
        }
        try (var stream = Files.walk(root)) {
            return stream.filter(Files::isRegularFile)
                    .map(p -> root.relativize(p).toString())
                    .collect(Collectors.toSet());
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }
}
