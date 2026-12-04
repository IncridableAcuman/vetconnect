package com.vetconnect.livestock.domain;

/**
 * Owner-controlled listing lifecycle, INDEPENDENT of moderation
 * ({@link ApprovalStatus}). A listing is publicly visible only when
 * {@link ApprovalStatus#APPROVED} AND {@link #ACTIVE} AND not deleted AND owner
 * not blocked. {@link #SOLD} and {@link #INACTIVE} hide a listing without
 * deleting it and do not trigger reapproval.
 */
public enum LivestockListingStatus {
    ACTIVE,
    SOLD,
    INACTIVE
}
