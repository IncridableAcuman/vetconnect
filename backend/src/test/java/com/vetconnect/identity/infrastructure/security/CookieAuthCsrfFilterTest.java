package com.vetconnect.identity.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetconnect.shared.config.AppProperties;
import com.vetconnect.shared.security.SecurityHeaders;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/**
 * Behavioural tests for the cookie-auth CSRF filter. Requests go through the real
 * {@code doFilter} chain so path normalization, not just a helper, is verified.
 */
class CookieAuthCsrfFilterTest {

    private static final String ALLOWED_ORIGIN = "http://localhost:5173";

    private final CookieAuthCsrfFilter filter = new CookieAuthCsrfFilter(
            new AppProperties(new AppProperties.Cors(List.of(ALLOWED_ORIGIN)), null),
            new ObjectMapper().findAndRegisterModules());

    private Result invoke(MockHttpServletRequest request) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean passed = new AtomicBoolean(false);
        filter.doFilter(request, response, (req, res) -> passed.set(true));
        return new Result(passed.get(), response);
    }

    private static MockHttpServletRequest post(String uri) {
        return new MockHttpServletRequest("POST", uri);
    }

    private static void validProtection(MockHttpServletRequest request) {
        request.addHeader(SecurityHeaders.CSRF_PROTECTION_HEADER,
                SecurityHeaders.CSRF_PROTECTION_VALUE);
        request.addHeader(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
    }

    @Test
    void normalRefreshWithValidProtectionPasses() throws Exception {
        MockHttpServletRequest request = post("/api/v1/auth/refresh");
        validProtection(request);

        Result result = invoke(request);

        assertThat(result.passed()).isTrue();
        assertThat(result.response().getStatus()).isEqualTo(200);
    }

    @Test
    void normalLogoutWithValidProtectionPasses() throws Exception {
        MockHttpServletRequest request = post("/api/v1/auth/logout");
        validProtection(request);

        assertThat(invoke(request).passed()).isTrue();
    }

    @Test
    void pathParameterCannotBypassProtection() throws Exception {
        Result result = invoke(post("/api/v1/auth/refresh;x=1"));

        assertRejected(result);
    }

    @Test
    void encodedPathCannotBypassProtection() throws Exception {
        Result result = invoke(post("/api/v1/auth/%72efresh"));

        assertRejected(result);
    }

    @Test
    void contextPathIsStrippedBeforeMatching() throws Exception {
        MockHttpServletRequest request = post("/ctx/api/v1/auth/refresh");
        request.setContextPath("/ctx");

        assertRejected(invoke(request));
    }

    @Test
    void trailingSlashIsTreatedAsProtected() throws Exception {
        assertRejected(invoke(post("/api/v1/auth/refresh/")));
    }

    @Test
    void missingProtectionHeaderIsRejected() throws Exception {
        MockHttpServletRequest request = post("/api/v1/auth/refresh");
        request.addHeader(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);

        Result result = invoke(request);

        assertRejected(result);
        assertThat(result.response().getContentAsString()).contains("CSRF_VALIDATION_FAILED");
    }

    @Test
    void invalidProtectionHeaderValueIsRejected() throws Exception {
        MockHttpServletRequest request = post("/api/v1/auth/refresh");
        request.addHeader(SecurityHeaders.CSRF_PROTECTION_HEADER, "0");
        request.addHeader(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);

        assertRejected(invoke(request));
    }

    @Test
    void foreignOriginIsRejected() throws Exception {
        MockHttpServletRequest request = post("/api/v1/auth/refresh");
        request.addHeader(SecurityHeaders.CSRF_PROTECTION_HEADER,
                SecurityHeaders.CSRF_PROTECTION_VALUE);
        request.addHeader(HttpHeaders.ORIGIN, "https://evil.example");

        assertRejected(invoke(request));
    }

    @Test
    void unprotectedEndpointIsNotFiltered() throws Exception {
        assertThat(invoke(post("/api/v1/auth/login")).passed()).isTrue();
    }

    private static void assertRejected(Result result) {
        assertThat(result.passed()).isFalse();
        assertThat(result.response().getStatus()).isEqualTo(403);
    }

    private record Result(boolean passed, MockHttpServletResponse response) {
    }
}
