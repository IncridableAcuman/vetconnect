package com.vetconnect.livestock.domain;

/**
 * Moderation state of a livestock listing.
 *
 * <p>New listings always start {@link #PENDING}. Only an ADMIN can move a listing to
 * {@link #APPROVED} or {@link #REJECTED}. Public visibility requires
 * {@link #APPROVED} together with {@link LivestockListingStatus#ACTIVE}, an
 * unblocked owner, and no soft delete. {@link #REJECTED} listings can be edited
 * and resubmitted (REJECTED -&gt; PENDING). Sensitive edits to an
 * {@link #APPROVED} listing return it to {@link #PENDING}.
 *
 * <p>Independent from {@link LivestockListingStatus}. Mirrors M03/M04 conventions
 * (separate enum per module; no cross-module reuse; no shared-module move).</p>
 */
public enum ApprovalStatus {
    PENDING,
    APPROVED,
    REJECTED
}
