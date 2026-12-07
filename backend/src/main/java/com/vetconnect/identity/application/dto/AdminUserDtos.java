package com.vetconnect.identity.application.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Administrative user directory contracts. Only fields an administrator needs are
 * exposed; credentials and session data are never mapped.
 */
public final class AdminUserDtos {

    private AdminUserDtos() {
    }

    public record AdminUserSummaryResponse(
            UUID id,
            String firstName,
            String lastName,
            String phoneNumber,
            String email,
            List<String> roles,
            String accountStatus,
            Instant createdAt
    ) {
    }

    public record AdminUserDetailResponse(
            UUID id,
            String firstName,
            String lastName,
            String phoneNumber,
            String email,
            List<String> roles,
            String accountStatus,
            Instant createdAt,
            Instant updatedAt
    ) {
    }
}
