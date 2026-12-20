package com.vetconnect.identity.domain.exception;

import com.vetconnect.shared.exception.BusinessException;
import org.springframework.http.HttpStatus;

/**
 * Error factory for Identity failures. Messages never reveal whether a phone number,
 * email, or account exists unless the caller is already authenticated.
 */
public final class IdentityErrors {

    private IdentityErrors() {
    }

    public static BusinessException invalidPhoneNumber() {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                "Phone number must match the Uzbekistan format +998XXXXXXXXX"
        );
    }

    public static BusinessException invalidCredentials() {
        return new BusinessException(
                "INVALID_CREDENTIALS",
                HttpStatus.UNAUTHORIZED,
                "Invalid phone number or password"
        );
    }

    public static BusinessException accountBlocked() {
        return new BusinessException(
                "ACCOUNT_BLOCKED",
                HttpStatus.FORBIDDEN,
                "Account is blocked"
        );
    }


    public static BusinessException cannotBlockSelf() {
        return new BusinessException(
                "CANNOT_BLOCK_SELF",
                HttpStatus.FORBIDDEN,
                "Admin cannot block themselves"
        );
    }

    public static BusinessException adminAccountProtected() {
        return new BusinessException(
                "ADMIN_ACCOUNT_PROTECTED",
                HttpStatus.FORBIDDEN,
                "Admin account cannot be blocked"
        );
    }

    public static BusinessException cannotRemoveOwnAdminRole() {
        return new BusinessException(
                "CANNOT_REMOVE_OWN_ADMIN_ROLE",
                HttpStatus.CONFLICT,
                "An administrator cannot remove their own ADMIN role"
        );
    }

    public static BusinessException lastActiveAdmin() {
        return new BusinessException(
                "LAST_ACTIVE_ADMIN",
                HttpStatus.CONFLICT,
                "The last active administrator cannot lose the ADMIN role"
        );
    }

    public static BusinessException unknownRole(String role) {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                "Unsupported role: " + role
        );
    }

    public static BusinessException invalidUserStateTransition() {
        return new BusinessException(
                "INVALID_STATE_TRANSITION",
                HttpStatus.CONFLICT,
                "Invalid account status transition"
        );
    }

    public static BusinessException invalidCurrentPassword() {
        return new BusinessException(
                "INVALID_CURRENT_PASSWORD",
                HttpStatus.BAD_REQUEST,
                "Current password is incorrect"
        );
    }

    public static BusinessException passwordConfirmationMismatch() {
        return new BusinessException(
                "PASSWORD_CONFIRMATION_MISMATCH",
                HttpStatus.BAD_REQUEST,
                "New password and confirmation do not match"
        );
    }

    /**
     * One generic error for unknown, expired and already-consumed tokens so the
     * response cannot be used to probe token state.
     */
    public static BusinessException invalidPasswordResetToken() {
        return new BusinessException(
                "INVALID_PASSWORD_RESET_TOKEN",
                HttpStatus.BAD_REQUEST,
                "Password reset link is invalid or has expired"
        );
    }

    public static BusinessException invalidRefreshToken() {
        return new BusinessException(
                "INVALID_REFRESH_TOKEN",
                HttpStatus.UNAUTHORIZED,
                "Refresh token is invalid or expired"
        );
    }

    public static BusinessException refreshTokenReuseDetected() {
        return new BusinessException(
                "REFRESH_TOKEN_REUSE_DETECTED",
                HttpStatus.UNAUTHORIZED,
                "Refresh token reuse detected"
        );
    }

    public static BusinessException duplicatePhoneNumber() {
        return new BusinessException(
                "PHONE_NUMBER_ALREADY_REGISTERED",
                HttpStatus.CONFLICT,
                "Phone number is already registered"
        );
    }

    public static BusinessException duplicateEmail() {
        return new BusinessException(
                "EMAIL_ALREADY_REGISTERED",
                HttpStatus.CONFLICT,
                "Email is already registered"
        );
    }

    public static BusinessException providerApplicationPending() {
        return new BusinessException(
                "PROVIDER_APPLICATION_ALREADY_PENDING",
                HttpStatus.CONFLICT,
                "A pending provider application already exists"
        );
    }

    public static BusinessException alreadyProvider() {
        return new BusinessException(
                "ALREADY_PROVIDER",
                HttpStatus.CONFLICT,
                "Account already has the PROVIDER role"
        );
    }

    public static BusinessException invalidProviderApplicationTransition() {
        return new BusinessException(
                "INVALID_STATE_TRANSITION",
                HttpStatus.CONFLICT,
                "Provider application has already been reviewed"
        );
    }

    public static BusinessException cannotReviewOwnProviderApplication() {
        return new BusinessException(
                "CANNOT_REVIEW_OWN_APPLICATION",
                HttpStatus.FORBIDDEN,
                "An administrator cannot review their own provider application"
        );
    }

    public static BusinessException rejectionReasonRequired() {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                "A rejection reason is required"
        );
    }

    public static BusinessException userOnlyCapability() {
        return new BusinessException(
                "FORBIDDEN",
                HttpStatus.FORBIDDEN,
                "Only USER accounts can submit a provider application"
        );
    }

    public static BusinessException securityMisconfigured(String detail) {
        return new BusinessException(
                "INTERNAL_SERVER_ERROR",
                HttpStatus.INTERNAL_SERVER_ERROR,
                detail
        );
    }

    public static BusinessException roleConfigurationMissing() {
        return securityMisconfigured("Required system role is missing");
    }
}
