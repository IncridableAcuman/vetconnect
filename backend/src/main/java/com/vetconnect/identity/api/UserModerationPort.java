package com.vetconnect.identity.api;

import java.util.UUID;

/**
 * Contract used by the Moderation module to block or unblock accounts. Implementing
 * this here keeps account state and session revocation inside Identity.
 */
public interface UserModerationPort {

    void blockUser(UUID userId);

    void unblockUser(UUID userId);
}
