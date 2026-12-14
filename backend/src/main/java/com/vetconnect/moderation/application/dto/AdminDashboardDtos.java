package com.vetconnect.moderation.application.dto;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Dashboard response DTOs.
 */
public class AdminDashboardDtos {

    public record AdminDashboardResponse(
            UserStats users,
            VeterinaryStats veterinary,
            PharmacyStats pharmacy,
            LivestockStats livestock,
            ProviderApplicationStats providerApplications,
            RecentActivity recentActivity
    ) {}

    public record UserStats(
            long total,
            // M06.1: ACTIVE accounts holding USER or PROVIDER (distinct users;
            // ADMIN-only excluded, blocked excluded). See IdentityAdminQueryPort.
            long active,
            long userRole,
            long providerRole,
            long adminRole,
            long blocked
    ) {}

    public record VeterinaryStats(
            long total,
            long pending,
            long approved,
            long rejected
    ) {}

    public record PharmacyStats(
            long total,
            long pending,
            long approved,
            long rejected
    ) {}

    public record LivestockStats(
            long total,
            long pendingModeration,
            // M06.1: moderation APPROVED only (not listing status).
            long approved,
            // M06.1: listing status SOLD only.
            long sold,
            // Listing status ACTIVE; kept for backward compatibility.
            long active,
            long rejected
    ) {}

    public record ProviderApplicationStats(
            long total,
            long pending,
            long approved,
            long rejected
    ) {}

    public record RecentActivity(
            int limit,
            java.util.List<ModerationActionSummary> actions
    ) {}

    public record ModerationActionSummary(
            UUID id,
            AdminAuditTargetType targetType,
            UUID targetId,
            AdminAuditAction actionType,
            String reason,
            UUID moderatorId,
            Instant createdAt
    ) {}

    /** Effective, inclusive UTC date range of an analytics query. */
    public record DateRange(LocalDate from, LocalDate to, int days) {
    }

    /** One UTC day and its aggregated count. Days without rows are returned as zero. */
    public record DailySeriesPoint(LocalDate date, long count) {
    }

    /** One audit action type and how often it occurred in the range. */
    public record ActionCount(AdminAuditAction action, long count) {
    }

    /** Historical administrative activity inside the range. */
    public record ActivityAnalytics(
            long total,
            List<ActionCount> byAction,
            List<DailySeriesPoint> series
    ) {
    }

    /**
     * Time-series analytics. All values are aggregated in the database and
     * bounded by the requested date range; current-state totals stay on the
     * main dashboard response.
     */
    public record AnalyticsResponse(
            DateRange range,
            List<DailySeriesPoint> userRegistrations,
            List<DailySeriesPoint> providerApplications,
            List<DailySeriesPoint> livestockListings,
            ActivityAnalytics activity
    ) {}
}