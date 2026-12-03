package com.vetconnect.identity.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Profile update contract for the authenticated user.
 */
public final class UserDtos {

    private UserDtos() {
    }

    public record UpdateProfileCommand(
            @NotBlank(message = "Ism kiritilishi shart")
            @Size(max = 60, message = "Ism juda uzun")
            String firstName,

            @NotBlank(message = "Familiya kiritilishi shart")
            @Size(max = 60, message = "Familiya juda uzun")
            String lastName,

            @Email(message = "Elektron pochta manzili noto'g'ri")
            @Size(max = 255, message = "Elektron pochta juda uzun")
            String email
    ) {
    }
}
