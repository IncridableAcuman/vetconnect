package com.vetconnect.moderation.domain;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuditMetadataTest {

    @Test
    void allowsKnownFields() {
        Map<String, String> result = AuditMetadata.validate(Map.of("previousStatus", "PENDING", "newStatus", "APPROVED"));
        assertThat(result).containsEntry("previousStatus", "PENDING");
    }

    @Test
    void rejectsUnknownField() {
        assertThatThrownBy(() -> AuditMetadata.validate(Map.of("foo", "bar")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsSensitiveFields() {
        for (String key : new String[]{"password", "accessToken", "refreshToken", "cookie", "secret"}) {
            assertThatThrownBy(() -> AuditMetadata.validate(Map.of(key, "x")))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void rejectsNullAndEmpty() {
        assertThat(AuditMetadata.validate(null)).isEmpty();
        assertThat(AuditMetadata.validate(Map.of())).isEmpty();
    }
}
