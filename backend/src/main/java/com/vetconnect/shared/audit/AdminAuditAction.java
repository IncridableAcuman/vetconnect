package com.vetconnect.shared.audit;

/**
 * Kind of administrative action recorded in the immutable audit trail.
 */
public enum AdminAuditAction {
    APPROVE,
    REJECT,
    BLOCK_USER,
    UNBLOCK_USER
}
