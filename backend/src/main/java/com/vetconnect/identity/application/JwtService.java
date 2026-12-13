package com.vetconnect.identity.application;

import com.vetconnect.shared.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

/**
 * Issues and verifies short-lived JWT access tokens. The signing secret is
 * environment-configured and never logged or hardcoded.
 */
@Service
public class JwtService {

    private static final int MINIMUM_SECRET_BYTES = 32;

    private final SecretKey signingKey;
    private final String issuer;
    private final Duration accessTokenTtl;
    private final Duration refreshTokenTtl;
    private final Duration absoluteRefreshTtl;

    public JwtService(AppProperties appProperties) {
        AppProperties.Security.Jwt jwt = appProperties.security().jwt();
        String secret = jwt.secret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "JWT signing secret is not configured. Set JWT_SIGNING_SECRET.");
        }
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < MINIMUM_SECRET_BYTES) {
            throw new IllegalStateException(
                    "JWT signing secret must be at least 256 bits (32 bytes).");
        }
        this.signingKey = Keys.hmacShaKeyFor(secretBytes);
        this.issuer = jwt.issuer();
        this.accessTokenTtl = jwt.accessTokenTtl();
        this.refreshTokenTtl = jwt.refreshTokenTtl();
        this.absoluteRefreshTtl = jwt.absoluteRefreshTtl();
    }

    public String generateAccessToken(UUID userId, Set<String> roles) {
        Instant issuedAt = Instant.now();
        return Jwts.builder()
                .subject(userId.toString())
                .issuer(issuer)
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(issuedAt))
                .expiration(Date.from(issuedAt.plus(accessTokenTtl)))
                .claim("roles", List.copyOf(roles))
                .signWith(signingKey)
                .compact();
    }

    /**
     * Parses and verifies a token. Throws a {@link JwtException} subclass when the
     * signature, issuer, or expiration is invalid.
     */
    public AccessTokenClaims parseAccessToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .requireIssuer(issuer)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        UUID userId;
        try {
            userId = UUID.fromString(claims.getSubject());
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new io.jsonwebtoken.MalformedJwtException(
                    "Access token subject is not a valid user id", ex);
        }

        Set<String> roles = new LinkedHashSet<>();
        Object rolesClaim = claims.get("roles");
        if (rolesClaim instanceof List<?> list) {
            for (Object role : list) {
                if (role instanceof String value) {
                    roles.add(value);
                }
            }
        }
        return new AccessTokenClaims(userId, roles);
    }

    public long accessTokenTtlSeconds() {
        return accessTokenTtl.toSeconds();
    }

    public Duration refreshTokenTtl() {
        return refreshTokenTtl;
    }

    /**
     * Absolute lifetime of a whole refresh-token family (one login session).
     * Rotation inherits the root token's family expiry and never extends it.
     */
    public Duration absoluteRefreshTtl() {
        return absoluteRefreshTtl;
    }

    public record AccessTokenClaims(UUID userId, Set<String> roles) {
    }
}
