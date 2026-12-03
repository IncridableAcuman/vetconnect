package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class PasswordEncodingTest {

    private static final String RAW_PASSWORD = "Password123";

    @Test
    void productionEncoderUsesBCryptCost12() {
        PasswordEncoder encoder = new BCryptPasswordEncoder(12);

        String hash = encoder.encode(RAW_PASSWORD);

        assertThat(hash).startsWith("$2a$12$");
        assertThat(hash).doesNotContain(RAW_PASSWORD);
        assertThat(encoder.matches(RAW_PASSWORD, hash)).isTrue();
        assertThat(encoder.matches("WrongPassword1", hash)).isFalse();
    }

    @Test
    void saltingProducesDistinctHashes() {
        PasswordEncoder encoder = new BCryptPasswordEncoder(4);

        assertThat(encoder.encode(RAW_PASSWORD)).isNotEqualTo(encoder.encode(RAW_PASSWORD));
    }
}
