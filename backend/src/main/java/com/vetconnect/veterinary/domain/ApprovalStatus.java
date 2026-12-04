package com.vetconnect.veterinary.domain;

/**
 * Moderation state of a veterinary profile.
 *
 * <p>New profiles always start {@link #PENDING}. Only an ADMIN can move a profile
 * to {@link #APPROVED} or {@link #REJECTED}. Public directory visibility requires
 * {@link #APPROVED}. Sensitive owner edits to an {@link #APPROVED} profile return it
 * to {@link #PENDING}. {@link #REJECTED} profiles can be edited and resubmitted
 * (REJECTED -&gt; PENDING).</p>
 */
public enum ApprovalStatus {
    PENDING,
    APPROVED,
    REJECTED
}
