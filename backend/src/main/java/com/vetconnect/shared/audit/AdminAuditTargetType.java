package com.vetconnect.shared.audit;

/**
 * Kind of entity an administrative action was applied to. The target id is a
 * logical reference, never a cross-module foreign key.
 */
public enum AdminAuditTargetType {
    VETERINARIAN_PROFILE,
    PHARMACY_PROFILE,
    LIVESTOCK_LISTING,
    USER,
    PROVIDER_APPLICATION
}
