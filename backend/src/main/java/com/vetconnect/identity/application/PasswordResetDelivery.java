package com.vetconnect.identity.application;

import com.vetconnect.identity.domain.User;

/**
 * Delivery channel for password reset links. Implementations receive the raw
 * token exactly once and must never log it. Production deployments provide a
 * real sender; development uses a restricted file outbox and the default
 * implementation deliberately discards the token.
 */
public interface PasswordResetDelivery {

    void deliver(User user, String rawToken);
}
