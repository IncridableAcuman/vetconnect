package com.vetconnect.identity.infrastructure.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vetconnect.identity.api.IdentityQueryPort;
import com.vetconnect.identity.api.IdentityUserSummary;
import com.vetconnect.identity.application.JwtService;
import com.vetconnect.shared.api.ApiErrorResponse;
import com.vetconnect.shared.config.CorrelationIdContext;
import com.vetconnect.shared.security.AuthenticatedUser;
import com.vetconnect.shared.security.SecurityFilterContributor;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Validates the JWT bearer token and resolves the account and roles from the
 * database on every request. This guarantees blocked accounts and role changes take
 * effect immediately, even for still-valid access tokens.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter
        implements SecurityFilterContributor {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final IdentityQueryPort identityQueryPort;
    private final ObjectMapper objectMapper;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            IdentityQueryPort identityQueryPort,
            ObjectMapper objectMapper
    ) {
        this.jwtService = jwtService;
        this.identityQueryPort = identityQueryPort;
        this.objectMapper = objectMapper;
    }

    @Override
    public jakarta.servlet.Filter filter() {
        return this;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authorization == null || !authorization.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authorization.substring(BEARER_PREFIX.length()).trim();

        JwtService.AccessTokenClaims claims;
        try {
            claims = jwtService.parseAccessToken(token);
        } catch (JwtException | IllegalArgumentException ex) {
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "UNAUTHORIZED", "Access token is invalid or expired");
            return;
        }

        Optional<IdentityUserSummary> summary = identityQueryPort.findUserSummary(claims.userId());
        if (summary.isEmpty()) {
            writeError(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "UNAUTHORIZED", "Authentication is required");
            return;
        }

        IdentityUserSummary user = summary.get();
        if (!user.isActive()) {
            writeError(response, HttpServletResponse.SC_FORBIDDEN,
                    "ACCOUNT_BLOCKED", "Account is blocked");
            return;
        }

        Set<String> roles = Set.copyOf(user.roles());
        AuthenticatedUser principal = new AuthenticatedUser(user.id(), roles);
        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(
                        principal,
                        null,
                        roles.stream()
                                .map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                                .toList()
                );
        SecurityContextHolder.getContext().setAuthentication(authentication);

        filterChain.doFilter(request, response);
    }

    private void writeError(
            HttpServletResponse response,
            int status,
            String code,
            String message
    ) throws IOException {
        SecurityContextHolder.clearContext();
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader(CorrelationIdContext.HEADER_NAME, CorrelationIdContext.currentId());
        objectMapper.writeValue(
                response.getOutputStream(),
                ApiErrorResponse.of(code, message, List.of())
        );
    }

}
