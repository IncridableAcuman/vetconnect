package com.vetconnect.identity.infrastructure.delivery;

import com.vetconnect.identity.application.PasswordResetDelivery;
import com.vetconnect.identity.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Default delivery when no channel is configured. It never logs the token or
 * the account identifier; operators are warned that reset links are discarded.
 */
public class NoopPasswordResetDelivery implements PasswordResetDelivery {

    private static final Logger log = LoggerFactory.getLogger(NoopPasswordResetDelivery.class);

    @Override
    public void deliver(User user, String rawToken) {
        log.warn("Password reset was requested but no delivery channel is configured; "
                + "the reset link was discarded");
    }
}
