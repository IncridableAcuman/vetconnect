package com.vetconnect.shared.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

class ProductionConfigurationGuardTest {

    private static AppProperties properties(List<String> origins, boolean secure, String sameSite) {
        return new AppProperties(
                new AppProperties.Cors(origins),
                new AppProperties.Security(
                        new AppProperties.Security.Jwt("vetconnect", "x".repeat(32),
                                Duration.ofMinutes(15), Duration.ofDays(7), Duration.ofDays(30)),
                        new AppProperties.Security.RefreshCookie(
                                "vetconnect_refresh", "/api/v1/auth", secure, sameSite),
                        null));
    }

    @Test
    void validProductionConfigurationPasses() {
        assertThatCode(() -> ProductionConfigurationGuard.validate(
                properties(List.of("https://vetconnect.uz"), true, "Lax")))
                .doesNotThrowAnyException();
    }

    @Test
    void localhostOriginIsRejected() {
        assertThatThrownBy(() -> ProductionConfigurationGuard.validate(
                properties(List.of("http://localhost:5173"), true, "Lax")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("localhost");
    }

    @Test
    void wildcardOriginIsRejected() {
        assertThatThrownBy(() -> ProductionConfigurationGuard.validate(
                properties(List.of("*"), true, "Lax")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("wildcard");
    }

    @Test
    void emptyOriginsAreRejected() {
        assertThatThrownBy(() -> ProductionConfigurationGuard.validate(
                properties(List.of(), true, "Lax")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CORS");
    }

    @Test
    void insecureCookieIsRejected() {
        assertThatThrownBy(() -> ProductionConfigurationGuard.validate(
                properties(List.of("https://vetconnect.uz"), false, "Lax")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Secure");
    }

    @Test
    void sameSiteNoneIsRejected() {
        assertThatThrownBy(() -> ProductionConfigurationGuard.validate(
                properties(List.of("https://vetconnect.uz"), true, "None")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SameSite");
    }

    @Test
    void defaultProfileFailsClosedToProd() throws Exception {
        var sources = new org.springframework.boot.env.YamlPropertySourceLoader()
                .load("application",
                        new org.springframework.core.io.ClassPathResource("application.yml"));
        assertThat(sources).isNotEmpty();
        assertThat(sources.get(0).getProperty("spring.profiles.active"))
                .isEqualTo("${SPRING_PROFILES_ACTIVE:prod}");
    }
}
