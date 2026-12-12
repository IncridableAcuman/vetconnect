package com.vetconnect.identity.infrastructure.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetconnect.shared.api.ApiErrorResponse;
import com.vetconnect.shared.config.AppProperties;
import com.vetconnect.shared.security.SecurityFilterContributor;
import com.vetconnect.shared.security.SecurityHeaders;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

/**
 * CSRF defense for the two cookie-authenticated endpoints. Browser requests must
 * carry the custom protection header (which cannot be sent cross-origin without a
 * CORS preflight) and an Origin/Referer matching the configured frontend origins.
 * The refresh cookie is also {@code SameSite=Lax}, so cross-site POSTs never carry
 * credentials.
 */
@Component
public class CookieAuthCsrfFilter extends OncePerRequestFilter
        implements SecurityFilterContributor {

    private static final Set<String> PROTECTED_PATHS = Set.of(
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout"
    );

    /**
     * Servlet-aware path resolution: removes the context path, URL-decodes, strips
     * path parameters ({@code ;jsessionid=...}) and normalizes duplicate slashes.
     * Matching on the raw {@code getRequestURI()} let a request such as
     * {@code /api/v1/auth/refresh;x=1} reach the controller while skipping this filter.
     */
    private static final UrlPathHelper PATH_HELPER = new UrlPathHelper();

    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;

    public CookieAuthCsrfFilter(AppProperties appProperties, ObjectMapper objectMapper) {
        this.appProperties = appProperties;
        this.objectMapper = objectMapper;
    }

    @Override
    public Filter filter() {
        return this;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equalsIgnoreCase(request.getMethod())
                || !PROTECTED_PATHS.contains(normalizedPath(request));
    }

    /**
     * Path used for CSRF matching. Uses the same servlet-aware normalization as
     * Spring MVC instead of the raw request URI, and treats a trailing slash as
     * equivalent so the check cannot be skipped by path cosmetics.
     */
    static String normalizedPath(HttpServletRequest request) {
        String path = PATH_HELPER.getPathWithinApplication(request);
        if (path == null || path.isEmpty()) {
            return "/";
        }
        while (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String protectionHeader = request.getHeader(SecurityHeaders.CSRF_PROTECTION_HEADER);
        String origin = resolveOrigin(request);

        boolean headerValid = SecurityHeaders.CSRF_PROTECTION_VALUE
                .equals(protectionHeader);
        boolean originValid = origin != null
                && appProperties.cors().allowedOrigins().stream()
                        .anyMatch(allowed -> sameOrigin(allowed, origin));

        if (!headerValid || !originValid) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(
                    response.getOutputStream(),
                    ApiErrorResponse.of(
                            "CSRF_VALIDATION_FAILED",
                            "Request origin or protection header is invalid",
                            List.of()
                    )
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    private String resolveOrigin(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            return origin;
        }
        String referer = request.getHeader("Referer");
        if (referer == null || referer.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(referer);
            return uri.getScheme() + "://" + uri.getAuthority();
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private boolean sameOrigin(String allowed, String actual) {
        return stripTrailingSlash(allowed).equalsIgnoreCase(stripTrailingSlash(actual));
    }

    private String stripTrailingSlash(String value) {
        String trimmed = value.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }
}
