package com.vetconnect.identity.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Authentication request and response contracts for the Identity module.
 */
public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterCommand(
            @NotBlank(message = "Telefon raqami kiritilishi shart")
            @Size(max = 20, message = "Telefon raqami juda uzun")
            String phoneNumber,

            @NotBlank(message = "Parol kiritilishi shart")
            @Size(min = 8, max = 72, message = "Parol 8 tadan 72 tagacha belgidan iborat bo'lishi kerak")
            @Pattern(
                    regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$",
                    message = "Parolda kamida bitta harf va bitta raqam bo'lishi kerak")
            String password,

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
        @Override
        public String toString() {
            return "RegisterCommand[phoneNumber=" + phoneNumber
                    + ", password=***, firstName=" + firstName
                    + ", lastName=" + lastName + ", email=" + email + "]";
        }
    }

    public record LoginCommand(
            @NotBlank(message = "Telefon raqami kiritilishi shart")
            @Size(max = 20, message = "Telefon raqami juda uzun")
            String phoneNumber,

            @NotBlank(message = "Parol kiritilishi shart")
            String password
    ) {
        @Override
        public String toString() {
            return "LoginCommand[phoneNumber=" + phoneNumber + ", password=***]";
        }
    }

    public record AuthResponse(
            String accessToken,
            String tokenType,
            long expiresInSeconds,
            UserProfileResponse user
    ) {
        @Override
        public String toString() {
            return "AuthResponse[accessToken=***, tokenType=" + tokenType
                    + ", expiresInSeconds=" + expiresInSeconds + ", user=" + user + "]";
        }
    }

    public record UserProfileResponse(
            UUID id,
            String phoneNumber,
            String email,
            String firstName,
            String lastName,
            String accountStatus,
            List<String> roles,
            Instant createdAt,
            Instant updatedAt
    ) {
        public UserProfileResponse {
            roles = roles == null ? List.of() : List.copyOf(roles);
        }
    }
}
