package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.FilterRegistration;
import jakarta.servlet.ServletContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Pins the F-1 decision: the JWT and CSRF filters run only inside the Spring
 * Security chain (their servlet auto-registration is disabled), while the
 * rate-limit filter keeps its servlet registration because it must run before
 * the security chain. Existing end-to-end tests prove each filter still runs
 * exactly once.
 */
class FilterRegistrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private ServletContext servletContext;

    @Test
    void jwtAndCsrfFiltersAreNotDoubleRegisteredButRateLimitRemains() {
        assertThat(servletContext.getFilterRegistration("jwtAuthenticationFilter")).isNull();
        assertThat(servletContext.getFilterRegistration("cookieAuthCsrfFilter")).isNull();

        FilterRegistration rateLimit = servletContext.getFilterRegistration("rateLimitFilter");
        assertThat(rateLimit).isNotNull();
        assertThat(rateLimit.getUrlPatternMappings()).contains("/*");

        assertThat(servletContext.getFilterRegistration("springSecurityFilterChain")).isNotNull();
    }
}
