package com.vetconnect.moderation.domain;

import com.vetconnect.shared.audit.AdminAuditAction;
import java.time.LocalDate;

/** Audit actions of one type recorded on one UTC calendar day. */
public record ModerationActionDailyCount(LocalDate date, AdminAuditAction action, long count) {
}
