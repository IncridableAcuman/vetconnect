package com.vetconnect.identity.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Request contracts for account security workflows. The password rules are
 * identical to registration: 8-72 characters with at least one letter and one
 * digit. Raw passwords are never returned, logged or persisted.
 */
public final class AccountSecurityDtos {

    private AccountSecurityDtos() {
    }

    public record ChangePasswordCommand(
            @NotBlank(message = "Joriy parol kiritilishi shart")
            String currentPassword,

            @NotBlank(message = "Yangi parol kiritilishi shart")
            @Size(min = 8, max = 72, message = "Parol 8 tadan 72 tagacha belgidan iborat bo'lishi kerak")
            @Pattern(
                    regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$",
                    message = "Parolda kamida bitta harf va bitta raqam bo'lishi kerak")
            String newPassword,

            @NotBlank(message = "Parolni tasdiqlash kiritilishi shart")
            String confirmPassword
    ) {
        @Override
        public String toString() {
            return "ChangePasswordCommand[currentPassword=***, newPassword=***, "
                    + "confirmPassword=***]";
        }
    }

    /**
     * The response never differs for a known or unknown address, so this
     * command intentionally carries no "account exists" information.
     */
    public record ForgotPasswordCommand(
            @NotBlank(message = "Elektron pochta kiritilishi shart")
            @Email(message = "Elektron pochta manzili noto'g'ri")
            @Size(max = 255, message = "Elektron pochta juda uzun")
            String email
    ) {
    }

    public record ResetPasswordCommand(
            @NotBlank(message = "Tiklash tokeni kiritilishi shart")
            @Size(max = 200, message = "Tiklash tokeni juda uzun")
            String token,

            @NotBlank(message = "Yangi parol kiritilishi shart")
            @Size(min = 8, max = 72, message = "Parol 8 tadan 72 tagacha belgidan iborat bo'lishi kerak")
            @Pattern(
                    regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$",
                    message = "Parolda kamida bitta harf va bitta raqam bo'lishi kerak")
            String newPassword,

            @NotBlank(message = "Parolni tasdiqlash kiritilishi shart")
            String confirmPassword
    ) {
        @Override
        public String toString() {
            return "ResetPasswordCommand[token=***, newPassword=***, confirmPassword=***]";
        }
    }
}
