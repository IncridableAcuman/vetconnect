package com.vetconnect.identity.api;

import java.util.UUID;

public interface UserModerationPort {

    void blockUser(UUID targetId, UUID actorId, String reason);

    void unblockUser(UUID targetId, UUID actorId, String reason);
}
