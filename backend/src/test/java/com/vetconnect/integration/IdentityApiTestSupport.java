package com.vetconnect.integration;

import com.vetconnect.shared.security.SecurityHeaders;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/**
 * HTTP helpers shared by Identity integration tests.
 */
final class IdentityApiTestSupport {

    static final String ALLOWED_ORIGIN = "http://localhost:5173";
    static final String REFRESH_COOKIE_NAME = "vetconnect_refresh";

    private IdentityApiTestSupport() {
    }

    static String randomPhone() {
        int suffix = ThreadLocalRandom.current().nextInt(1_000_000, 10_000_000);
        return "+99890" + suffix;
    }

    static Map<String, Object> registerBody(
            String phoneNumber,
            String password,
            String firstName,
            String lastName,
            String email
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phoneNumber);
        body.put("password", password);
        body.put("firstName", firstName);
        body.put("lastName", lastName);
        if (email != null) {
            body.put("email", email);
        }
        return body;
    }

    static ResponseEntity<Map> register(
            TestRestTemplate restTemplate,
            String phoneNumber,
            String password,
            String firstName,
            String lastName,
            String email
    ) {
        return restTemplate.exchange(
                "/api/v1/auth/register",
                HttpMethod.POST,
                new HttpEntity<>(
                        registerBody(phoneNumber, password, firstName, lastName, email),
                        jsonHeaders()),
                Map.class
        );
    }

    static ResponseEntity<Map> login(
            TestRestTemplate restTemplate,
            String phoneNumber,
            String password
    ) {
        return restTemplate.exchange(
                "/api/v1/auth/login",
                HttpMethod.POST,
                new HttpEntity<>(
                        Map.of("phoneNumber", phoneNumber, "password", password),
                        jsonHeaders()),
                Map.class
        );
    }

    static HttpHeaders jsonHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));
        return headers;
    }

    static HttpHeaders bearer(String accessToken) {
        HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(accessToken);
        return headers;
    }

    /**
     * Headers for cookie-authenticated refresh/logout: the HttpOnly cookie plus the
     * custom CSRF header and allowed Origin.
     */
    static HttpHeaders refreshRequestHeaders(String refreshCookie) {
        HttpHeaders headers = jsonHeaders();
        headers.set(HttpHeaders.COOKIE, REFRESH_COOKIE_NAME + "=" + refreshCookie);
        headers.set(SecurityHeaders.CSRF_PROTECTION_HEADER,
                SecurityHeaders.CSRF_PROTECTION_VALUE);
        headers.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        return headers;
    }

    static HttpHeaders csrfOnlyHeaders() {
        HttpHeaders headers = jsonHeaders();
        headers.set(SecurityHeaders.CSRF_PROTECTION_HEADER,
                SecurityHeaders.CSRF_PROTECTION_VALUE);
        headers.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        return headers;
    }

    static ResponseEntity<Map> refresh(
            TestRestTemplate restTemplate,
            String refreshCookie
    ) {
        return restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(refreshRequestHeaders(refreshCookie)),
                Map.class
        );
    }

    static ResponseEntity<Map> logout(TestRestTemplate restTemplate, String refreshCookie) {
        HttpHeaders headers = refreshCookie == null
                ? csrfOnlyHeaders()
                : refreshRequestHeaders(refreshCookie);
        return restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(headers),
                Map.class
        );
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> error(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("error");
    }

    static String accessToken(ResponseEntity<Map> response) {
        return (String) data(response).get("accessToken");
    }

    static UUID userId(ResponseEntity<Map> response) {
        @SuppressWarnings("unchecked")
        Map<String, Object> user = (Map<String, Object>) data(response).get("user");
        return UUID.fromString((String) user.get("id"));
    }

    static String refreshCookie(ResponseEntity<Map> response) {
        String setCookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        if (setCookie == null) {
            return null;
        }
        String cookiePair = setCookie.split(";", 2)[0];
        return cookiePair.substring(cookiePair.indexOf('=') + 1);
    }
}
