package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.identity.domain.RefreshToken;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.support.IdentityTestFixtures;
import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String RAW_PASSWORD = "Password123";
    private static final String PHONE = "+998901234567";

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    @Mock
    private LoginThrottlingService loginThrottlingService;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        jwtService = new JwtService(IdentityTestFixtures.appProperties());
        authService = new AuthService(
                userRepository,
                roleRepository,
                refreshTokenRepository,
                passwordEncoder,
                jwtService,
                loginThrottlingService
        );
        lenient().when(refreshTokenRepository.save(any(RefreshToken.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void registrationAssignsUserRoleHashesPasswordAndNormalizesPhoneAndEmail() {
        Role userRole = IdentityTestFixtures.role(RoleName.USER);
        when(userRepository.existsByPhoneNumber(PHONE)).thenReturn(false);
        when(roleRepository.findByName(RoleName.USER)).thenReturn(Optional.of(userRole));

        AuthSession session = authService.register(new AuthDtos.RegisterCommand(
                "+998 90 123 45 67",
                RAW_PASSWORD,
                "Ali",
                "Vali",
                "Ali@Example.COM"
        ));

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        User saved = userCaptor.getValue();

        assertThat(saved.getPhoneNumber()).isEqualTo(PHONE);
        assertThat(saved.getEmail()).isEqualTo("ali@example.com");
        assertThat(saved.getPasswordHash()).isNotEqualTo(RAW_PASSWORD);
        assertThat(passwordEncoder.matches(RAW_PASSWORD, saved.getPasswordHash())).isTrue();
        assertThat(saved.hasRole(RoleName.USER)).isTrue();
        assertThat(saved.isActive()).isTrue();
        assertThat(saved.roleNames()).containsExactly("USER");

        assertThat(jwtService.parseAccessToken(session.accessToken()).userId())
                .isEqualTo(saved.getId());
        assertThat(session.rawRefreshToken()).isNotBlank();
        assertThat(session.user().roles()).containsExactly("USER");
    }

    @Test
    void duplicatePhoneNumberIsRejected() {
        when(userRepository.existsByPhoneNumber(PHONE)).thenReturn(true);

        assertThatThrownBy(() -> authService.register(new AuthDtos.RegisterCommand(
                PHONE, RAW_PASSWORD, "Ali", "Vali", null)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("PHONE_NUMBER_ALREADY_REGISTERED");

        verify(userRepository, never()).save(any());
    }

    @Test
    void duplicateEmailIsRejected() {
        when(userRepository.existsByEmailIgnoreCase("ali@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(new AuthDtos.RegisterCommand(
                PHONE, RAW_PASSWORD, "Ali", "Vali", "ali@example.com")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("EMAIL_ALREADY_REGISTERED");
    }

    @Test
    void loginUnknownPhoneReturnsGenericInvalidCredentials() {
        when(userRepository.findByPhoneNumber(PHONE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(
                new AuthDtos.LoginCommand(PHONE, RAW_PASSWORD)))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> {
                    BusinessException businessException = (BusinessException) ex;
                    assertThat(businessException.getErrorCode())
                            .isEqualTo("INVALID_CREDENTIALS");
                    assertThat(businessException.getMessage())
                            .isEqualTo("Invalid phone number or password");
                });
    }

    @Test
    void loginWrongPasswordIsRejected() {
        User user = activeUser();
        when(userRepository.findByPhoneNumber(PHONE)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(
                new AuthDtos.LoginCommand(PHONE, "WrongPassword1")))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("INVALID_CREDENTIALS");
    }

    @Test
    void loginBlockedAccountIsRejected() {
        User user = activeUser();
        user.changeAccountStatus(com.vetconnect.identity.domain.AccountStatus.BLOCKED);
        when(userRepository.findByPhoneNumber(PHONE)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(
                new AuthDtos.LoginCommand(PHONE, RAW_PASSWORD)))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("ACCOUNT_BLOCKED");
    }

    @Test
    void loginPersistsHashOfRefreshTokenAndIssuesVerifiableAccessToken() {
        User user = activeUser();
        when(userRepository.findByPhoneNumber(PHONE)).thenReturn(Optional.of(user));

        AuthSession session = authService.login(new AuthDtos.LoginCommand(PHONE, RAW_PASSWORD));

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(tokenCaptor.capture());
        RefreshToken persisted = tokenCaptor.getValue();

        assertThat(persisted.getTokenHash())
                .isEqualTo(RefreshTokenGenerator.hash(session.rawRefreshToken()));
        assertThat(persisted.getTokenHash()).isNotEqualTo(session.rawRefreshToken());
        assertThat(persisted.getUserId()).isEqualTo(user.getId());
        assertThat(persisted.isRevoked()).isFalse();
        assertThat(jwtService.parseAccessToken(session.accessToken()).roles())
                .containsExactly("USER");
    }

    @Test
    void refreshRotatesTokenWithinTheSameFamily() {
        String rawRefreshToken = "raw-refresh-token";
        User user = activeUser();
        RefreshToken current = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                Instant.now().plusSeconds(3600),
                Instant.now()
        );
        when(refreshTokenRepository.findUserIdByTokenHash(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(current.getUserId()));
        when(refreshTokenRepository.findByTokenHashForUpdate(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(current));
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));

        AuthSession session = authService.refresh(rawRefreshToken);

        assertThat(session.rawRefreshToken()).isNotEqualTo(rawRefreshToken);
        assertThat(current.isRevoked()).isTrue();
        assertThat(current.getReplacedByTokenId()).isNotNull();

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository, org.mockito.Mockito.times(2))
                .save(tokenCaptor.capture());
        List<RefreshToken> saved = tokenCaptor.getAllValues();
        RefreshToken replacement = saved.stream()
                .filter(token -> !token.getId().equals(current.getId()))
                .findFirst()
                .orElseThrow();

        assertThat(replacement.getFamilyId()).isEqualTo(current.getFamilyId());
        assertThat(replacement.getUserId()).isEqualTo(user.getId());
        assertThat(replacement.getTokenHash())
                .isEqualTo(RefreshTokenGenerator.hash(session.rawRefreshToken()));
        assertThat(current.getReplacedByTokenId()).isEqualTo(replacement.getId());
    }

    @Test
    void reuseOfRevokedTokenRevokesEntireFamily() {
        String rawRefreshToken = "replayed-refresh-token";
        RefreshToken revoked = RefreshToken.issue(
                UUID.randomUUID(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                Instant.now().plusSeconds(3600),
                Instant.now()
        );
        revoked.revoke(Instant.now().minusSeconds(5), UUID.randomUUID());

        when(refreshTokenRepository.findUserIdByTokenHash(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(revoked.getUserId()));
        when(refreshTokenRepository.findByTokenHashForUpdate(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> authService.refresh(rawRefreshToken))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("REFRESH_TOKEN_REUSE_DETECTED");

        verify(refreshTokenRepository).revokeFamily(eq(revoked.getFamilyId()), any(Instant.class));
    }

    @Test
    void expiredRefreshTokenIsRevokedAndRejected() {
        String rawRefreshToken = "expired-refresh-token";
        RefreshToken expired = RefreshToken.issue(
                UUID.randomUUID(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                Instant.now().minusSeconds(60),
                Instant.now().minusSeconds(120)
        );
        when(refreshTokenRepository.findUserIdByTokenHash(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(expired.getUserId()));
        when(refreshTokenRepository.findByTokenHashForUpdate(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh(rawRefreshToken))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("INVALID_REFRESH_TOKEN");

        assertThat(expired.isRevoked()).isTrue();
    }

    @Test
    void refreshForBlockedUserRevokesAllSessions() {
        String rawRefreshToken = "blocked-refresh-token";
        User user = activeUser();
        user.changeAccountStatus(com.vetconnect.identity.domain.AccountStatus.BLOCKED);
        RefreshToken token = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                Instant.now().plusSeconds(3600),
                Instant.now()
        );
        when(refreshTokenRepository.findUserIdByTokenHash(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(token.getUserId()));
        when(refreshTokenRepository.findByTokenHashForUpdate(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(token));
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.refresh(rawRefreshToken))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("ACCOUNT_BLOCKED");

        verify(refreshTokenRepository).revokeAllForUser(eq(user.getId()), any(Instant.class));
    }

    @Test
    void logoutRevokesTheWholePresentedFamily() {
        String rawRefreshToken = "logout-refresh-token";
        RefreshToken token = RefreshToken.issue(
                UUID.randomUUID(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                Instant.now().plusSeconds(3600),
                Instant.now()
        );
        when(refreshTokenRepository.findByTokenHash(
                RefreshTokenGenerator.hash(rawRefreshToken))).thenReturn(Optional.of(token));

        authService.logout(rawRefreshToken);

        verify(refreshTokenRepository).lockUser(token.getUserId());
        verify(refreshTokenRepository).revokeFamily(eq(token.getFamilyId()), any(Instant.class));
    }

    @Test
    void logoutWithoutTokenIsNoop() {
        authService.logout(null);
        authService.logout("   ");

        verify(refreshTokenRepository, never()).findByTokenHash(anyString());
    }

    private User activeUser() {
        User user = User.register(
                PHONE,
                "ali@example.com",
                passwordEncoder.encode(RAW_PASSWORD),
                "Ali",
                "Vali"
        );
        user.assignRole(IdentityTestFixtures.role(RoleName.USER));
        return user;
    }
}
