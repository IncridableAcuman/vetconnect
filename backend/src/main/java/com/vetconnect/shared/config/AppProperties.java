package com.vetconnect.shared.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Application-level configuration properties bound from environment/YAML configuration.
 */
@ConfigurationProperties(prefix = "vetconnect")
public record AppProperties(Cors cors) {

    public record Cors(List<String> allowedOrigins) {
        public Cors {
            allowedOrigins = allowedOrigins == null ? List.of() : List.copyOf(allowedOrigins);
        }
    }
}
