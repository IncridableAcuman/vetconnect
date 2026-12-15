package com.vetconnect.veterinary.domain;

import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import org.springframework.http.HttpStatus;

/**
 * Error factory for Veterinary domain and application failures. Messages never leak
 * internal moderation data or reveal whether a profile exists to unauthorized callers.
 */
public final class VeterinaryErrors {

    private VeterinaryErrors() {
    }

    public static ResourceNotFoundException profileNotFound() {
        return new ResourceNotFoundException("Veterinary profile not found");
    }

    public static BusinessException duplicateActiveProfile() {
        return new BusinessException(
                "DUPLICATE_VETERINARY_PROFILE",
                HttpStatus.CONFLICT,
                "An active veterinary profile already exists for this provider"
        );
    }

    public static BusinessException invalidStateTransition(String message) {
        return new BusinessException(
                "INVALID_STATE_TRANSITION",
                HttpStatus.UNPROCESSABLE_CONTENT,
                message
        );
    }

    public static BusinessException rejectionReasonRequired() {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                "A meaningful rejection reason is required"
        );
    }

    public static BusinessException providerCannotSelfApprove() {
        return new BusinessException(
                "FORBIDDEN",
                HttpStatus.FORBIDDEN,
                "A provider cannot review their own veterinary profile"
        );
    }

    public static BusinessException notProfileOwner() {
        return new BusinessException(
                "FORBIDDEN",
                HttpStatus.FORBIDDEN,
                "Resource does not belong to current user"
        );
    }

    public static BusinessException invalidLocation(String message) {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    public static BusinessException invalidExperience() {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                "Experience years must be between 0 and 80"
        );
    }

    public static BusinessException invalidDetails(String message) {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                message
        );
    }
}
