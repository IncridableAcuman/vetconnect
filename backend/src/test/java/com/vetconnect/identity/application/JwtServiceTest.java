package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.identity.support.IdentityTestFixtures;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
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
