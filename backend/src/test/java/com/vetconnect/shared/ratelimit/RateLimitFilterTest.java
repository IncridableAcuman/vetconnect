package com.vetconnect.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import tools.jackson.databind.json.JsonMapper;
import com.vetconnect.shared.config.AppProperties;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RateLimitFilterTest {

    private static final RateLimitProperties.Policy ONE =
            new RateLimitProperties.Policy(1, Duration.ofMinutes(1));

    private static RateLimitFilter filter(boolean trustedProxy) {
        RateLimitProperties properties = new RateLimitProperties(
                true, trustedProxy, ONE, ONE, ONE, ONE, null);
        return new RateLimitFilter(
                properties,
                new InMemoryRateLimiter(),
                JsonMapper.builder().findAndAddModules().build(),
                new AppProperties(new AppProperties.Cors(List.of("http://localhost:5173")), null));
    }

    private Result invoke(RateLimitFilter filter, MockHttpServletRequest request) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean passed = new AtomicBoolean(false);
        filter.doFilter(request, response, (req, res) -> passed.set(true));
        return new Result(passed.get(), response);
    }

    private static MockHttpServletRequest login(String remoteAddr) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        request.setRemoteAddr(remoteAddr);
        return request;
    }

    @Test
    void requestBelowLimitPasses() throws Exception {
        Result result = invoke(filter(false), login("10.0.0.1"));

        assertThat(result.passed()).isTrue();
        assertThat(result.response().getStatus()).isEqualTo(200);
    }

    @Test
    void requestExceedingLimitReturns429WithRetryAfterAndJsonError() throws Exception {
        RateLimitFilter filter = filter(false);
        invoke(filter, login("10.0.0.1"));

        Result result = invoke(filter, login("10.0.0.1"));

        assertThat(result.passed()).isFalse();
        assertThat(result.response().getStatus()).isEqualTo(429);
        assertThat(result.response().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
        assertThat(result.response().getContentAsString()).contains("RATE_LIMIT_EXCEEDED");
    }

    @Test
    void independentClientsAreNotAffectedByEachOther() throws Exception {
        RateLimitFilter filter = filter(false);
        invoke(filter, login("10.0.0.1"));

        assertThat(invoke(filter, login("10.0.0.2")).passed()).isTrue();
    }

    @Test
    void spoofedForwardedForIsIgnoredWhenProxyIsNotTrusted() throws Exception {
        RateLimitFilter filter = filter(false);
        MockHttpServletRequest first = login("10.0.0.1");
        first.addHeader("X-Forwarded-For", "1.1.1.1");
        invoke(filter, first);

        MockHttpServletRequest second = login("10.0.0.1");
        second.addHeader("X-Forwarded-For", "2.2.2.2");

        assertThat(invoke(filter, second).passed()).isFalse();
    }

    @Test
    void trustedProxyUsesOnlyTheRightmostForwardedHop() throws Exception {
        RateLimitFilter filter = filter(true);

        MockHttpServletRequest first = login("127.0.0.1");
        first.addHeader("X-Forwarded-For", "attacker-supplied, 203.0.113.7");
        invoke(filter, first);

        // Same real client (right-most hop) is still limited even with a new spoofed prefix.
        MockHttpServletRequest replay = login("127.0.0.1");
        replay.addHeader("X-Forwarded-For", "9.9.9.9, 203.0.113.7");
        assertThat(invoke(filter, replay).passed()).isFalse();

        // A different real client gets its own bucket.
        MockHttpServletRequest other = login("127.0.0.1");
        other.addHeader("X-Forwarded-For", "203.0.113.8");
        assertThat(invoke(filter, other).passed()).isTrue();
    }

    @Test
    void authAndRefreshEndpointsUseSeparatePolicies() throws Exception {
        RateLimitFilter filter = filter(false);
        invoke(filter, login("10.0.0.1"));

        MockHttpServletRequest refresh =
                new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        refresh.setRemoteAddr("10.0.0.1");

        assertThat(invoke(filter, refresh).passed()).isTrue();
    }

    @Test
    void publicSearchIsLimitedButUnlistedPathsAreNot() throws Exception {
        RateLimitFilter filter = filter(false);
        MockHttpServletRequest search =
                new MockHttpServletRequest("GET", "/api/v1/livestock");
        search.setRemoteAddr("10.0.0.1");
        invoke(filter, search);
        assertThat(invoke(filter, search).passed()).isFalse();

        MockHttpServletRequest health =
                new MockHttpServletRequest("GET", "/api/v1/health");
        health.setRemoteAddr("10.0.0.1");
        assertThat(invoke(filter, health).passed()).isTrue();
    }

    @Test
    void rejectionIncludesCorsHeadersForAllowedOrigin() throws Exception {
        RateLimitFilter filter = filter(false);
        MockHttpServletRequest first = login("10.0.0.1");
        first.addHeader(HttpHeaders.ORIGIN, "http://localhost:5173");
        invoke(filter, first);

        MockHttpServletRequest second = login("10.0.0.1");
        second.addHeader(HttpHeaders.ORIGIN, "http://localhost:5173");
        Result result = invoke(filter, second);

        assertThat(result.response().getStatus()).isEqualTo(429);
        assertThat(result.response().getHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .isEqualTo("http://localhost:5173");
    }

    private record Result(boolean passed, MockHttpServletResponse response) {
    }
}
