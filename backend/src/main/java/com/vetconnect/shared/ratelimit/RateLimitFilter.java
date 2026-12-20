package com.vetconnect.shared.ratelimit;

import tools.jackson.databind.json.JsonMapper;
import com.vetconnect.shared.api.ApiErrorResponse;
import com.vetconnect.shared.config.AppProperties;
import com.vetconnect.shared.config.CorrelationIdContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

/**
 * Application-level abuse protection for authentication, upload and expensive
 * public search endpoints.
 *
 * <p>Client identity comes from the socket peer by default. {@code X-Forwarded-For}
 * is consulted only when {@code vetconnect.rate-limit.trusted-proxy=true}, and then
 * only the right-most hop (the address appended by the trusted proxy) is used, so a
 * client-supplied header cannot choose its own bucket. The backend must not be
 * directly reachable when that flag is enabled.</p>
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {

    static final String HEADER_LIMIT = "X-RateLimit-Limit";
    static final String HEADER_REMAINING = "X-RateLimit-Remaining";

    private static final UrlPathHelper PATH_HELPER = new UrlPathHelper();

    private final RateLimitProperties properties;
    private final InMemoryRateLimiter limiter;
    private final JsonMapper objectMapper;
    private final AppProperties appProperties;

    public RateLimitFilter(
            RateLimitProperties properties,
            InMemoryRateLimiter limiter,
            JsonMapper objectMapper,
            AppProperties appProperties
    ) {
        this.properties = properties;
        this.limiter = limiter;
        this.objectMapper = objectMapper;
        this.appProperties = appProperties;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!properties.enabled()) {
            filterChain.doFilter(request, response);
            return;
        }

        PolicyMatch match = policyFor(request);
        if (match == null) {
            filterChain.doFilter(request, response);
            return;
        }

        InMemoryRateLimiter.Decision decision = limiter.tryAcquire(
                match.name() + "|" + clientKey(request), match.policy());

        response.setHeader(HEADER_LIMIT, Integer.toString(decision.limit()));
        response.setHeader(HEADER_REMAINING, Integer.toString(decision.remaining()));

        if (!decision.allowed()) {
            reject(request, response, decision);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void reject(
            HttpServletRequest request,
            HttpServletResponse response,
            InMemoryRateLimiter.Decision decision
    ) throws IOException {
        response.setStatus(429);
        response.setHeader(HttpHeaders.RETRY_AFTER,
                Long.toString(decision.retryAfterSeconds()));
        applyCorsHeaders(request, response);
        response.setHeader(CorrelationIdContext.HEADER_NAME, CorrelationIdContext.currentId());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(
                response.getOutputStream(),
                ApiErrorResponse.of(
                        "RATE_LIMIT_EXCEEDED",
                        "Too many requests. Retry after " + decision.retryAfterSeconds() + " seconds.",
                        List.of()));
    }

    private void applyCorsHeaders(HttpServletRequest request, HttpServletResponse response) {
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (origin == null || origin.isBlank()) {
            return;
        }
        boolean allowed = appProperties.cors().allowedOrigins().stream()
                .anyMatch(candidate -> stripTrailingSlash(candidate)
                        .equalsIgnoreCase(stripTrailingSlash(origin)));
        if (allowed) {
            response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
            response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true");
            response.addHeader(HttpHeaders.VARY, HttpHeaders.ORIGIN);
        }
    }

    private String clientKey(HttpServletRequest request) {
        if (properties.trustedProxy()) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                String[] hops = forwardedFor.split(",");
                String nearest = hops[hops.length - 1].trim();
                if (!nearest.isEmpty() && nearest.length() <= 64) {
                    return nearest;
                }
            }
        }
        return request.getRemoteAddr();
    }

    private PolicyMatch policyFor(HttpServletRequest request) {
        String path = normalizedPath(request);
        String method = request.getMethod();
        if ("POST".equalsIgnoreCase(method)) {
            if (path.equals("/api/v1/auth/login")
                    || path.equals("/api/v1/auth/register")
                    || path.equals("/api/v1/auth/forgot-password")
                    || path.equals("/api/v1/auth/reset-password")) {
                return new PolicyMatch("auth", properties.auth());
            }
            if (path.equals("/api/v1/auth/refresh")) {
                return new PolicyMatch("refresh", properties.refresh());
            }
            if (path.startsWith("/api/v1/my/livestock/") && path.contains("/photos")) {
                return new PolicyMatch("upload", properties.upload());
            }
        }
        if ("GET".equalsIgnoreCase(method)
                && (path.equals("/api/v1/veterinarians")
                || path.equals("/api/v1/pharmacies")
                || path.equals("/api/v1/livestock")
                || path.startsWith("/api/v1/locations/"))) {
            return new PolicyMatch("public-search", properties.publicSearch());
        }
        return null;
    }

    private static String normalizedPath(HttpServletRequest request) {
        String path = PATH_HELPER.getPathWithinApplication(request);
        if (path == null || path.isEmpty()) {
            return "/";
        }
        while (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path;
    }

    private static String stripTrailingSlash(String value) {
        String trimmed = value == null ? "" : value.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    private record PolicyMatch(String name, RateLimitProperties.Policy policy) {
    }
}
