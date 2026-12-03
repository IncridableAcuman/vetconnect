package com.vetconnect.identity.application;

import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.UzbekPhoneNumber;
import com.vetconnect.shared.config.AppProperties;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the initial ADMIN account from environment configuration. Runs only when
 * explicitly enabled, never overwrites an existing account, and never logs or returns
 * the configured password.
 */
@Component
public class AdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapRunner.class);
    private static final int MINIMUM_PASSWORD_LENGTH = 8;

    private final AppProperties appProperties;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminBootstrapRunner(
            AppProperties appProperties,
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.appProperties = appProperties;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppProperties.Security.AdminBootstrap bootstrap =
                appProperties.security().adminBootstrap();
        if (!bootstrap.enabled()) {
            return;
        }

        String phoneNumber = requireConfigured("ADMIN_BOOTSTRAP_PHONE_NUMBER", bootstrap.phoneNumber());
        String password = requireConfigured("ADMIN_BOOTSTRAP_PASSWORD", bootstrap.password());
        String firstName = requireConfigured("ADMIN_BOOTSTRAP_FIRST_NAME", bootstrap.firstName());
        String lastName = requireConfigured("ADMIN_BOOTSTRAP_LAST_NAME", bootstrap.lastName());
        validatePassword(password);

        String normalizedPhone = UzbekPhoneNumber.of(phoneNumber).value();

        if (userRepository.existsByPhoneNumber(normalizedPhone)) {
            log.info("ADMIN bootstrap skipped: an account already exists for {}", normalizedPhone);
            return;
        }

        Role adminRole = roleRepository.findByName(RoleName.ADMIN)
                .orElseThrow(() -> new IllegalStateException(
                        "ADMIN role is not seeded; cannot provision the initial administrator"));

        User admin = User.register(
                normalizedPhone,
                normalizeEmail(bootstrap.email()),
                passwordEncoder.encode(password),
                firstName.trim(),
                lastName.trim()
        );
        admin.assignRole(adminRole);
        userRepository.save(admin);

        log.info("Initial ADMIN account provisioned for {} (password not logged)", normalizedPhone);
    }

    private String requireConfigured(String name, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(
                    name + " must be configured when ADMIN bootstrap is enabled");
        }
        return value;
    }

    private void validatePassword(String password) {
        boolean strongEnough = password.length() >= MINIMUM_PASSWORD_LENGTH
                && password.chars().anyMatch(Character::isLetter)
                && password.chars().anyMatch(Character::isDigit);
        if (!strongEnough) {
            throw new IllegalStateException(
                    "ADMIN bootstrap password must be at least 8 characters and contain a letter "
                            + "and a digit");
        }
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
