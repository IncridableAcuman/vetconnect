package com.vetconnect.identity.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Administrative user directory and lifecycle contracts. Only fields an
 * administrator needs are exposed; credentials, password hashes and reset
 * tokens are never mapped into any response.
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

    /**
     * Admin-controlled account creation. The password is the administrator's
     * chosen initial credential and follows the same policy as registration;
     * it is hashed before persistence and never returned or logged.
     */
    public record CreateUserRequest(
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
            String email,

            @NotNull(message = "Kamida bitta rol tanlanishi shart")
            @Size(min = 1, message = "Kamida bitta rol tanlanishi shart")
            List<String> roles
    ) {
        @Override
        public String toString() {
            return "CreateUserRequest[phoneNumber=" + phoneNumber
                    + ", password=***, firstName=" + firstName
                    + ", lastName=" + lastName + ", email=" + email
                    + ", roles=" + roles + "]";
        }
    }

    /**
     * Replaces the complete role set of a user. Any role name outside the
     * seeded {@code RoleName} enum is rejected by the service layer.
     */
    public record UpdateRolesRequest(
            @NotNull(message = "Rollar ro'yxati kiritilishi shart")
            @Size(min = 1, message = "Kamida bitta rol tanlanishi shart")
            List<String> roles
    ) {
    }

    /**
     * Result of an admin-initiated password reset. Deliberately carries no
     * token value and no delivery details beyond the expiry timestamp.
     */
    public record PasswordResetInitiationResponse(
            UUID userId,
            Instant expiresAt
    ) {
    }
}
