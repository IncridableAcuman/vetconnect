package com.vetconnect.moderation.application.dto;

import jakarta.validation.constraints.Size;

public record UnblockUserRequest(
        @Size(max = 2000) String reason
) {}
