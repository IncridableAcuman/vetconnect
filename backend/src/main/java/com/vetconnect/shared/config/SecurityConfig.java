package com.vetconnect.shared.config;

import com.vetconnect.shared.security.RestAccessDeniedHandler;
import com.vetconnect.shared.security.RestAuthenticationEntryPoint;
import com.vetconnect.shared.security.SecurityFilterContributor;
import com.vetconnect.shared.security.SecurityHeaders;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Single stateless security configuration for VetConnect.
 *
 * <p>JWT bearer authentication protects business endpoints. The refresh cookie is
 * scoped to {@code /api/v1/auth}, {@code SameSite=Lax}, and the refresh/logout
 * endpoints additionally require the custom CSRF header checked by an
 * Identity-contributed filter, so Spring CSRF protection is not used for the
 * stateless bearer API.</p>
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ObjectProvider<SecurityFilterContributor> contributors,
            RestAuthenticationEntryPoint authenticationEntryPoint,
            RestAccessDeniedHandler accessDeniedHandler
    ) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/auth/register",
                                "/api/v1/auth/login",
                                "/api/v1/auth/refresh",
                                "/api/v1/auth/logout",
                                "/api/v1/auth/forgot-password",
                                "/api/v1/auth/reset-password").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/health",
                                "/api/v1/locations/**",
                                "/actuator/health",
                                "/actuator/health/**").permitAll()
                        // Internal-only scrape endpoint: the backend publishes no
                        // host port and the TLS proxy does not route /actuator.
                        .requestMatchers(HttpMethod.GET, "/actuator/prometheus").permitAll()
                        // Public veterinary and pharmacy directories: approved records readable by GUEST.
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/veterinarians",
                                "/api/v1/veterinarians/*",
                                "/api/v1/pharmacies",
                                "/api/v1/pharmacies/*",
                                "/api/v1/livestock",
                                "/api/v1/livestock/*",
                                "/api/v1/livestock/*/photos/*").permitAll()
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated());

        List<SecurityFilterContributor> securityFilters = contributors.orderedStream().toList();
        for (SecurityFilterContributor contributor : securityFilters) {
            http.addFilterBefore(contributor.filter(), UsernamePasswordAuthenticationFilter.class);
        }

        return http.build();
    }

    /**
     * No second authentication system. An empty in-memory source suppresses
     * Spring Boot's generated-password fallback; JWT bearer authentication via
     * the contributed filter is the only auth path, and form/basic login are
     * disabled. No users are ever provisioned here.
     */
    @Bean
    public org.springframework.security.core.userdetails.UserDetailsService userDetailsService() {
        return new org.springframework.security.provisioning.InMemoryUserDetailsManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(AppProperties appProperties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(appProperties.cors().allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(
                "Authorization",
                "Content-Type",
                SecurityHeaders.CSRF_PROTECTION_HEADER,
                CorrelationIdContext.HEADER_NAME));
        configuration.setExposedHeaders(List.of(CorrelationIdContext.HEADER_NAME));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
