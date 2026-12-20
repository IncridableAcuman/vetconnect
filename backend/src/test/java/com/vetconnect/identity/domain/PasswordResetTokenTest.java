package com.vetconnect.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PasswordResetTokenTest {

    private static final Instant NOW = Instant.parse("2026-12-19T10:00:00Z");

    @Test
    void aFreshTokenIsUsable() {
        PasswordResetToken token = PasswordResetToken.issue(
                UUID.randomUUID(), "hash", NOW.plusSeconds(60), NOW);

        assertThat(token.isUsable(NOW)).isTrue();
        assertThat(token.isConsumed()).isFalse();
    }

    @Test
    void anExpiredTokenIsNotUsable() {
        PasswordResetToken token = PasswordResetToken.issue(
                UUID.randomUUID(), "hash", NOW.minusSeconds(1), NOW.minusSeconds(120));

        assertThat(token.isExpired(NOW)).isTrue();
        assertThat(token.isUsable(NOW)).isFalse();
    }

    @Test
    void consumingIsOneWayAndIdempotent() {
        PasswordResetToken token = PasswordResetToken.issue(
                UUID.randomUUID(), "hash", NOW.plusSeconds(60), NOW);

        token.consume(NOW);
        token.consume(NOW.plusSeconds(5));

        assertThat(token.isConsumed()).isTrue();
        assertThat(token.getConsumedAt()).isEqualTo(NOW);
        assertThat(token.isUsable(NOW)).isFalse();
    }
}
