package com.vetconnect.livestock.domain;

import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import org.springframework.http.HttpStatus;

/**
 * Error factory for Livestock domain and application failures. Messages never leak
 * internal moderation data and do not reveal whether a listing exists to callers
 * who do not own it.
 */
public final class LivestockErrors {

    private LivestockErrors() {
    }

    public static ResourceNotFoundException listingNotFound() {
        return new ResourceNotFoundException("Livestock listing not found");
    }

    public static ResourceNotFoundException photoNotFound() {
        return new ResourceNotFoundException("Livestock photo not found");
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

    public static BusinessException ownerCannotReviewOwnListing() {
        return new BusinessException(
                "FORBIDDEN",
                HttpStatus.FORBIDDEN,
                "An owner cannot review their own livestock listing"
        );
    }

    public static BusinessException notListingOwner() {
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

    public static BusinessException tooManyPhotos() {
        return new BusinessException(
                "TOO_MANY_PHOTOS",
                HttpStatus.UNPROCESSABLE_CONTENT,
                "A listing may have at most " + LivestockPhoto.MAX_PHOTOS_PER_LISTING + " photos"
        );
    }

    public static BusinessException invalidPhoto(String message) {
        return new BusinessException(
                "INVALID_PHOTO",
                HttpStatus.UNPROCESSABLE_CONTENT,
                message
        );
    }

    public static BusinessException photoTooLarge(long maxBytes) {
        return new BusinessException(
                "PAYLOAD_TOO_LARGE",
                HttpStatus.CONTENT_TOO_LARGE,
                "Photo exceeds the maximum size of " + maxBytes + " bytes"
        );
    }

    public static BusinessException unsupportedPhotoType() {
        return new BusinessException(
                "UNSUPPORTED_MEDIA_TYPE",
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "Only JPEG, PNG and WebP images are allowed"
        );
    }
}
