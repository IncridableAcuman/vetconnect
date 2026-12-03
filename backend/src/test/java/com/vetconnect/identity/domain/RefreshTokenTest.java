package com.vetconnect.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RefreshTokenTest {

    @Test
    void newTokenIsActiveUntilExpiry() {
        Instant now = Instant.now();
        RefreshToken token = RefreshToken.issue(
                UUID.randomUUID(),
                "hash",
                UUID.randomUUID(),
                now.plusSeconds(3600),
                now
        );

        assertThat(token.isRevoked()).isFalse();
        assertThat(token.isExpired(now)).isFalse();
        assertThat(token.isExpired(now.plusSeconds(3601))).isTrue();
        assertThat(token.getReplacedByTokenId()).isNull();
    }

    @Test
    void revokeRecordsReplacementOnce() {
        Instant now = Instant.now();
        RefreshToken token = RefreshToken.issue(
                UUID.randomUUID(), "hash", UUID.randomUUID(), now.plusSeconds(3600), now);
        UUID firstReplacement = UUID.randomUUID();

        token.revoke(now, firstReplacement);
        Instant originalRevokedAt = token.getRevokedAt();
        token.revoke(now.plusSeconds(5), UUID.randomUUID());

        assertThat(token.isRevoked()).isTrue();
        assertThat(token.getReplacedByTokenId()).isEqualTo(firstReplacement);
        assertThat(token.getRevokedAt()).isEqualTo(originalRevokedAt);
    }
}
