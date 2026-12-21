package com.vetconnect.livestock.infrastructure.storage;

import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

/**
 * S3-compatible client for livestock photo storage. Activated only when
 * {@code livestock.storage.type=s3}; the default local adapter is unaffected.
 *
 * <p>Credentials and region come from the AWS SDK default provider chain
 * ({@code AWS_ACCESS_KEY_ID}, {@code AWS_SECRET_ACCESS_KEY}, {@code AWS_REGION}),
 * so no secret is ever bound into application configuration. Path-style
 * addressing is required by Neon Object Storage.</p>
 */
@Configuration
@ConditionalOnProperty(prefix = "livestock.storage", name = "type", havingValue = "s3")
class S3StorageConfig {

    @Bean
    S3Client livestockS3Client(
            @Value("${livestock.storage.s3.region:us-east-2}") String region,
            @Value("${livestock.storage.s3.endpoint:}") String endpoint,
            @Value("${livestock.storage.s3.path-style:true}") boolean pathStyle
    ) {
        var builder = S3Client.builder()
                .region(Region.of(region))
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(pathStyle)
                        .build());
        if (endpoint != null && !endpoint.isBlank()) {
            builder.endpointOverride(URI.create(endpoint.trim()));
        }
        return builder.build();
    }
}
