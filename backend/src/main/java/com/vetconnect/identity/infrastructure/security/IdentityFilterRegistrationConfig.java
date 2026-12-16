package com.vetconnect.identity.infrastructure.security;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Prevents the JWT and CSRF filters from being registered a second time as plain
 * servlet filters.
 *
 * <p>Both filters are {@code @Component}s and are also contributed to the Spring
 * Security chain through {@link com.vetconnect.shared.security.SecurityFilterContributor}.
 * Without this configuration Spring Boot auto-registers each bean on {@code /*}
 * as well, so every request passes through two copies. {@code OncePerRequestFilter}
 * makes the inner copy a no-op today, but the effective order then depends on
 * servlet registration rather than on the security chain. Disabling the servlet
 * registration keeps a single, chain-defined execution without changing the
 * effective order inside the chain.</p>
 *
 * <p>{@code RateLimitFilter} is intentionally not listed: it is not part of the
 * security chain and its servlet registration (ordered before the chain) is what
 * makes rate limiting run before authentication.</p>
 */
@Configuration
class IdentityFilterRegistrationConfig {

    @Bean
    FilterRegistrationBean<JwtAuthenticationFilter> jwtAuthenticationFilterRegistration(
            JwtAuthenticationFilter filter
    ) {
        return disabled(filter);
    }

    @Bean
    FilterRegistrationBean<CookieAuthCsrfFilter> cookieAuthCsrfFilterRegistration(
            CookieAuthCsrfFilter filter
    ) {
        return disabled(filter);
    }

    private static <T extends jakarta.servlet.Filter> FilterRegistrationBean<T> disabled(T filter) {
        FilterRegistrationBean<T> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }
}
