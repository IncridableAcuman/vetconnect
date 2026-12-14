package com.vetconnect.identity.support;

import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.shared.config.AppProperties;
import java.time.Duration;
import java.util.List;

/**
 * Shared fixtures for Identity unit tests.
 */
public final class IdentityTestFixtures {

    public static final String TEST_JWT_SECRET =
            "unit-test-jwt-signing-secret-with-at-least-32-bytes";
    public static final String TEST_ORIGIN = "http://localhost:5173";

    private IdentityTestFixtures() {
    }

    public static AppProperties appProperties() {
        return appProperties(new AppProperties.Security.AdminBootstrap(
                false, null, null, null, null, null));
    }

    public static AppProperties appProperties(
            AppProperties.Security.AdminBootstrap adminBootstrap
    ) {
        return new AppProperties(
                new AppProperties.Cors(List.of(TEST_ORIGIN)),
                new AppProperties.Security(
                        new AppProperties.Security.Jwt(
                                "vetconnect-test",
                                TEST_JWT_SECRET,
                                Duration.ofMinutes(15),
                                Duration.ofDays(7),
                                Duration.ofDays(30)
                        ),
                        new AppProperties.Security.RefreshCookie(
                                "vetconnect_refresh",
                                "/api/v1/auth",
                                false,
                                "Lax"
                        ),
                        adminBootstrap
                )
        );
    }

    public static Role role(RoleName name) {
        Role role = mock(Role.class);
        lenient().when(role.getName()).thenReturn(name);
        return role;
    }
}
