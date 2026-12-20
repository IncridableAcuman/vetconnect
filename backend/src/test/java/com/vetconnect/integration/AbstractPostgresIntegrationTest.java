package com.vetconnect.integration;

import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Base class for integration tests backed by a shared singleton PostgreSQL 16+ container.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(ApiTestClientConfig.class)
@ActiveProfiles("test")
public abstract class AbstractPostgresIntegrationTest {

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine")
            // The suite creates many cached Spring contexts, each with its own
            // Hikari pool. The default 100 server connections are exhausted by
            // the pool sum even though no test leaks a connection. Raising the
            // server limit keeps every context usable without weakening any
            // test (the earlier attempt to cap Hikari broke concurrency tests).
            .withCommand("postgres", "-c", "max_connections=500");

    static {
        POSTGRES.start();
    }
}
