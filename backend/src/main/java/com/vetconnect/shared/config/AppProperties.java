package com.vetconnect.shared.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Application-level configuration properties bound from environment/YAML configuration.
 */
@ConfigurationProperties(prefix = "vetconnect")
public record AppProperties(Cors cors, Security security) {

    public AppProperties {
        cors = cors == null ? new Cors(List.of()) : cors;
        security = security == null ? new Security(null, null, null) : security;
    }

    public record Cors(List<String> allowedOrigins) {
        public Cors {
            allowedOrigins = allowedOrigins == null ? List.of() : List.copyOf(allowedOrigins);
        }
    }

    public record Security(Jwt jwt, RefreshCookie refreshCookie, AdminBootstrap adminBootstrap) {

        public Security {
            jwt = jwt == null ? new Jwt(null, null, null, null, null) : jwt;
            refreshCookie = refreshCookie == null ? new RefreshCookie(null, null, false, null) : refreshCookie;
            adminBootstrap = adminBootstrap == null
                    ? new AdminBootstrap(false, null, null, null, null, null)
                    : adminBootstrap;
        }

        public record Jwt(
                String issuer,
                String secret,
                Duration accessTokenTtl,
                Duration refreshTokenTtl,
                Duration absoluteRefreshTtl
        ) {
            public Jwt {
                issuer = (issuer == null || issuer.isBlank()) ? "vetconnect" : issuer;
                accessTokenTtl = accessTokenTtl == null ? Duration.ofMinutes(15) : accessTokenTtl;
                refreshTokenTtl = refreshTokenTtl == null ? Duration.ofDays(7) : refreshTokenTtl;
                absoluteRefreshTtl = absoluteRefreshTtl == null ? Duration.ofDays(30) : absoluteRefreshTtl;
            }
        }

        public record RefreshCookie(
                String name,
                String path,
                boolean secure,
                String sameSite
        ) {
            public RefreshCookie {
                name = (name == null || name.isBlank()) ? "vetconnect_refresh" : name;
                path = (path == null || path.isBlank()) ? "/api/v1/auth" : path;
                sameSite = (sameSite == null || sameSite.isBlank()) ? "Lax" : sameSite;
            }
        }

        public record AdminBootstrap(
                boolean enabled,
                String phoneNumber,
                String password,
                String firstName,
                String lastName,
                String email
        ) {
        }
    }
}
