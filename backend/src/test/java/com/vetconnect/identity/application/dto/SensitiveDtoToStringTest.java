package com.vetconnect.identity.application.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Credentials and bearer tokens must never appear in record toString output. */
class SensitiveDtoToStringTest {

    @Test
    void registerAndLoginCommandsMaskPasswords() {
        AuthDtos.RegisterCommand register = new AuthDtos.RegisterCommand(
                "+998901234567", "SecretPassword1", "Ali", "Valiyev", "ali@example.com");
        AuthDtos.LoginCommand login = new AuthDtos.LoginCommand(
                "+998901234567", "SecretPassword1");

        assertThat(register.toString()).doesNotContain("SecretPassword1").contains("password=***");
        assertThat(login.toString()).doesNotContain("SecretPassword1").contains("password=***");
    }

    @Test
    void authResponseMasksAccessToken() {
        AuthDtos.UserProfileResponse profile = new AuthDtos.UserProfileResponse(
                UUID.randomUUID(), "+998901234567", null, "Ali", "Valiyev",
                "ACTIVE", List.of("USER"), Instant.now(), Instant.now());
        AuthDtos.AuthResponse response =
                new AuthDtos.AuthResponse("header.payload.signature", "Bearer", 900, profile);

        assertThat(response.toString())
                .doesNotContain("header.payload.signature")
                .contains("accessToken=***");
    }

    @Test
    void adminCreateUserRequestMasksPassword() {
        AdminUserDtos.CreateUserRequest request = new AdminUserDtos.CreateUserRequest(
                "+998901234567", "AdminChosen1", "Ali", "Valiyev",
                "ali@example.com", List.of("USER"));

        assertThat(request.toString()).doesNotContain("AdminChosen1").contains("password=***");
    }
}
