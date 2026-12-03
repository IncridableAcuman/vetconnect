package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.support.IdentityTestFixtures;
import com.vetconnect.shared.config.AppProperties;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapRunnerTest {

    private static final String ADMIN_PHONE = "+998901112233";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
    }

    @Test
    void disabledBootstrapDoesNothing() {
        AdminBootstrapRunner runner = runner(new AppProperties.Security.AdminBootstrap(
                false, ADMIN_PHONE, ADMIN_PASSWORD, "Admin", "User", null));

        runner.run(null);

        verifyNoInteractions(userRepository, roleRepository);
    }

    @Test
    void enabledBootstrapRequiresAllMandatoryConfiguration() {
        AdminBootstrapRunner runner = runner(new AppProperties.Security.AdminBootstrap(
                true, null, ADMIN_PASSWORD, "Admin", "User", null));

        assertThatThrownBy(() -> runner.run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ADMIN_BOOTSTRAP_PHONE_NUMBER");

        verify(userRepository, never()).save(any());
    }

    @Test
    void enabledBootstrapRejectsWeakPassword() {
        AdminBootstrapRunner runner = runner(new AppProperties.Security.AdminBootstrap(
                true, ADMIN_PHONE, "weak", "Admin", "User", null));

        assertThatThrownBy(() -> runner.run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("password");

        verify(userRepository, never()).save(any());
    }

    @Test
    void existingAccountIsNeverOverwritten() {
        when(userRepository.existsByPhoneNumber(ADMIN_PHONE)).thenReturn(true);
        AdminBootstrapRunner runner = runner(new AppProperties.Security.AdminBootstrap(
                true, ADMIN_PHONE, ADMIN_PASSWORD, "Admin", "User", null));

        runner.run(null);

        verify(userRepository, never()).save(any());
        verify(roleRepository, never()).findByName(any());
    }

    @Test
    void newAdministratorIsProvisionedWithHashedPassword() {
        when(userRepository.existsByPhoneNumber(ADMIN_PHONE)).thenReturn(false);
        var adminRole = IdentityTestFixtures.role(RoleName.ADMIN);
        when(roleRepository.findByName(RoleName.ADMIN)).thenReturn(Optional.of(adminRole));
        AdminBootstrapRunner runner = runner(new AppProperties.Security.AdminBootstrap(
                true, "8 90 111 22 33", ADMIN_PASSWORD, "Admin", "User", null));

        runner.run(null);

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        User admin = captor.getValue();

        assertThat(admin.getPhoneNumber()).isEqualTo(ADMIN_PHONE);
        assertThat(admin.hasRole(RoleName.ADMIN)).isTrue();
        assertThat(admin.getPasswordHash()).isNotEqualTo(ADMIN_PASSWORD);
        assertThat(passwordEncoder.matches(ADMIN_PASSWORD, admin.getPasswordHash())).isTrue();
    }

    private AdminBootstrapRunner runner(
            AppProperties.Security.AdminBootstrap adminBootstrap
    ) {
        return new AdminBootstrapRunner(
                IdentityTestFixtures.appProperties(adminBootstrap),
                userRepository,
                roleRepository,
                passwordEncoder
        );
    }
}
