package com.vetconnect.pharmacy.domain;

/**
 * Moderation state of a pharmacy branch.
 *
 * <p>New branches always start {@link #PENDING}. Only an ADMIN can move a branch to
 * {@link #APPROVED} or {@link #REJECTED}. Public directory visibility requires
 * {@link #APPROVED} together with an unblocked owner and no soft delete. Sensitive
 * owner edits to an {@link #APPROVED} branch return it to {@link #PENDING}.
 * {@link #REJECTED} branches can be edited and resubmitted (REJECTED -&gt; PENDING).</p>
 */
public enum ApprovalStatus {
    PENDING,
    APPROVED,
    REJECTED
}
