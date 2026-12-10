package com.vetconnect.moderation.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BlockUserRequest(
        @NotBlank @Size(min = 3, max = 2000) String reason
) {}
