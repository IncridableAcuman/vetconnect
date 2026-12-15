package com.vetconnect.pharmacy.domain;

import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import org.springframework.http.HttpStatus;

/**
 * Error factory for Pharmacy domain and application failures. Messages never leak
 * internal moderation data and do not reveal whether a branch exists to callers who
 * do not own it.
 */
public final class PharmacyErrors {

    private PharmacyErrors() {
    }

    public static ResourceNotFoundException branchNotFound() {
        return new ResourceNotFoundException("Pharmacy branch not found");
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

    public static BusinessException providerCannotReviewOwnBranch() {
        return new BusinessException(
                "FORBIDDEN",
                HttpStatus.FORBIDDEN,
                "A provider cannot review their own pharmacy branch"
        );
    }

    public static BusinessException notBranchOwner() {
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

    public static BusinessException invalidDetails(String message) {
        return new BusinessException(
                "VALIDATION_ERROR",
                HttpStatus.BAD_REQUEST,
                message
        );
    }
}
