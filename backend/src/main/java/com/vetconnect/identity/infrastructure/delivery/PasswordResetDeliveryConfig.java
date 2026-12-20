package com.vetconnect.identity.infrastructure.delivery;

import com.vetconnect.identity.application.PasswordResetDelivery;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Selects the password reset delivery channel.
 *
 * <p>{@code delivery=file} is a development/test outbox and is rejected in the
 * production profile (no bean is created, so the context fails closed). Any
 * other value falls back to a no-op that discards tokens. A production sender
 * can be added as another conditional bean without touching the service.</p>
 */
@Configuration
public class PasswordResetDeliveryConfig {

    @Bean
    @Profile("!prod")
    @ConditionalOnProperty(
            name = "vetconnect.security.password-reset.delivery",
            havingValue = "file")
    PasswordResetDelivery filePasswordResetDelivery(
            @Value("${vetconnect.security.password-reset.dev-outbox:${java.io.tmpdir}/vetconnect-password-reset-outbox}")
            String outboxDirectory,
            @Value("${vetconnect.security.password-reset.frontend-base-url:http://localhost:5173}")
            String frontendBaseUrl
    ) {
        return new FilePasswordResetDelivery(Path.of(outboxDirectory), frontendBaseUrl);
    }

    @Bean
    @ConditionalOnProperty(
            name = "vetconnect.security.password-reset.delivery",
            havingValue = "none",
            matchIfMissing = true)
    PasswordResetDelivery noopPasswordResetDelivery() {
        return new NoopPasswordResetDelivery();
    }
}
