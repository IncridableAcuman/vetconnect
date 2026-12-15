package com.vetconnect.integration;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Exposes {@link ApiTestClient} in integration test contexts. The underlying
 * {@link RestTestClient} comes from {@code @AutoConfigureRestTestClient}.
 */
@TestConfiguration(proxyBeanMethods = false)
class ApiTestClientConfig {

    @Bean
    ApiTestClient apiTestClient(RestTestClient restTestClient) {
        return new ApiTestClient(restTestClient);
    }
}
