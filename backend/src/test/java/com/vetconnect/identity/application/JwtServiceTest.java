package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.identity.support.IdentityTestFixtures;
import com.vetconnect.shared.config.AppProperties;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Guards that malformed access tokens surface as {@link JwtException} so the security
 * filter can translate them to 401 rather than leaking a 500.
 */
class JwtServiceTest {

    private final JwtService jwtService =
            new JwtService(IdentityTestFixtures.appProperties());

    @Test
    void nonUuidSubjectThrowsJwtExceptionNotBusinessException() {
        String token = Jwts.builder()
                .subject("not-a-uuid")
                .issuer("vetconnect-test")
                .signWith(Keys.hmacShaKeyFor(
                        IdentityTestFixtures.TEST_JWT_SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();

        assertThatThrownBy(() -> jwtService.parseAccessToken(token))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void missingOrShortSigningSecretFailsFastSoProductionNeverStartsInsecurely() {
        assertThatThrownBy(() -> new JwtService(propertiesWithSecret("")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SIGNING_SECRET");

        assertThatThrownBy(() -> new JwtService(propertiesWithSecret("too-short-secret")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("256 bits");
    }

    private static AppProperties propertiesWithSecret(String secret) {
        return new AppProperties(
                new AppProperties.Cors(List.of("https://vetconnect.uz")),
                new AppProperties.Security(
                        new AppProperties.Security.Jwt(
                                "vetconnect-test", secret, Duration.ofMinutes(15), Duration.ofDays(7),
                                null),
                        new AppProperties.Security.RefreshCookie(
                                "vetconnect_refresh", "/api/v1/auth", true, "Lax"),
                        null));
    }

    @Test
    void missingSubjectThrowsJwtExceptionNotBusinessException() {
        String token = Jwts.builder()
                .issuer("vetconnect-test")
                .signWith(Keys.hmacShaKeyFor(
                        IdentityTestFixtures.TEST_JWT_SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();

        assertThatThrownBy(() -> jwtService.parseAccessToken(token))
                .isInstanceOf(JwtException.class);
    }
}
