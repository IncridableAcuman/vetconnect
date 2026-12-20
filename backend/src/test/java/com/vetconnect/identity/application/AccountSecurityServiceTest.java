package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.application.dto.AccountSecurityDtos;
import com.vetconnect.identity.domain.PasswordResetToken;
import com.vetconnect.identity.domain.PasswordResetTokenRepository;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AccountSecurityServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    @Mock
    private PasswordResetTokenRepository passwordResetTokenRepository;

    @Mock
    private PasswordResetDelivery passwordResetDelivery;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);

    private AccountSecurityService service;

    @BeforeEach
    void setUp() {
        service = new AccountSecurityService(
                userRepository,
                refreshTokenRepository,
                passwordResetTokenRepository,
                passwordEncoder,
                passwordResetDelivery,
                Duration.ofMinutes(30));
    }

    @Test
    void forgotPasswordStaysUniformWhenDeliveryFails() {
        User user = User.register(
                "+998901234567",
                "user@example.com",
                passwordEncoder.encode("Password123"),
                "Ali",
                "Valiyev");
        when(userRepository.findByEmailIgnoreCase("user@example.com"))
                .thenReturn(Optional.of(user));
        doThrow(new IllegalStateException("smtp down for token super-secret"))
                .when(passwordResetDelivery).deliver(any(), anyString());

        assertThatCode(() -> service.forgotPassword(
                new AccountSecurityDtos.ForgotPasswordCommand("user@example.com")))
                .doesNotThrowAnyException();

        verify(refreshTokenRepository).lockUser(user.getId());
        verify(passwordResetTokenRepository).save(any(PasswordResetToken.class));
    }

    @Test
    void forgotPasswordForAnUnknownAccountNeitherPersistsNorDelivers() {
        when(userRepository.findByEmailIgnoreCase("ghost@example.com"))
                .thenReturn(Optional.empty());

        service.forgotPassword(
                new AccountSecurityDtos.ForgotPasswordCommand("ghost@example.com"));

        verify(passwordResetTokenRepository, never()).save(any());
        verify(passwordResetDelivery, never()).deliver(any(), anyString());
        verify(refreshTokenRepository, never()).lockUser(any());
    }

    @Test
    void credentialCommandsNeverExposeSecretsInToString() {
        String password = "SuperSecret123";
        String token = "raw-reset-token-value";

        String change = new AccountSecurityDtos.ChangePasswordCommand(
                "OldSecret123", password, password).toString();
        String reset = new AccountSecurityDtos.ResetPasswordCommand(
                token, password, password).toString();

        assertThat(change).doesNotContain(password).doesNotContain("OldSecret123");
        assertThat(reset).doesNotContain(password).doesNotContain(token);
    }
}
