package com.vetconnect.moderation.application;

import com.vetconnect.identity.api.IdentityAdminQueryPort;
import com.vetconnect.livestock.api.LivestockModerationPort;
import com.vetconnect.moderation.application.dto.AdminDashboardDtos;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionDailyCount;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.pharmacy.api.PharmacyModerationPort;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.veterinary.api.VeterinaryModerationPort;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin dashboard aggregation service.
 * Coordinates read-only queries across modules exclusively through their
 * {@code api} ports; it never touches another module's domain types,
 * application services or repositories.
 */
@Service
@Transactional(readOnly = true)
public class AdminDashboardService {

    private static final int RECENT_ACTIVITY_LIMIT = 10;
    private static final int DEFAULT_ANALYTICS_DAYS = 30;
    private static final int MAX_ANALYTICS_DAYS = 366;

    private final IdentityAdminQueryPort identityAdminQueryPort;
    private final VeterinaryModerationPort veterinaryModerationPort;
    private final PharmacyModerationPort pharmacyModerationPort;
    private final LivestockModerationPort livestockModerationPort;
    private final ModerationActionRepository moderationActionRepository;

    public AdminDashboardService(
            IdentityAdminQueryPort identityAdminQueryPort,
            VeterinaryModerationPort veterinaryModerationPort,
            PharmacyModerationPort pharmacyModerationPort,
            LivestockModerationPort livestockModerationPort,
            ModerationActionRepository moderationActionRepository
    ) {
        this.identityAdminQueryPort = identityAdminQueryPort;
        this.veterinaryModerationPort = veterinaryModerationPort;
        this.pharmacyModerationPort = pharmacyModerationPort;
        this.livestockModerationPort = livestockModerationPort;
        this.moderationActionRepository = moderationActionRepository;
    }

    public AdminDashboardDtos.AdminDashboardResponse getDashboard() {
        // Users
        AdminDashboardDtos.UserStats userStats = new AdminDashboardDtos.UserStats(
                identityAdminQueryPort.countTotalUsers(),
                identityAdminQueryPort.countActiveUsers(),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.USER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.PROVIDER),
                identityAdminQueryPort.countUsersWithRole(IdentityAdminQueryPort.RoleName.ADMIN),
                identityAdminQueryPort.countBlockedUsers()
        );

        // Veterinary
        VeterinaryModerationPort.ModerationStats veterinary = veterinaryModerationPort.moderationStats();
        AdminDashboardDtos.VeterinaryStats veterinaryStats = new AdminDashboardDtos.VeterinaryStats(
                veterinary.total(),
                veterinary.pending(),
                veterinary.approved(),
                veterinary.rejected()
        );

        // Pharmacy
        PharmacyModerationPort.ModerationStats pharmacy = pharmacyModerationPort.moderationStats();
        AdminDashboardDtos.PharmacyStats pharmacyStats = new AdminDashboardDtos.PharmacyStats(
                pharmacy.total(),
                pharmacy.pending(),
                pharmacy.approved(),
                pharmacy.rejected()
        );

        // Livestock
        LivestockModerationPort.ModerationStats livestock = livestockModerationPort.moderationStats();
        AdminDashboardDtos.LivestockStats livestockStats = new AdminDashboardDtos.LivestockStats(
                livestock.total(),
                livestock.pendingReview(),
                livestock.approved(),
                livestock.sold(),
                livestock.active(),
                livestock.rejected()
        );

        // Provider Applications
        IdentityAdminQueryPort.ProviderApplicationStats applications =
                identityAdminQueryPort.providerApplicationStats();
        AdminDashboardDtos.ProviderApplicationStats providerAppStats =
                new AdminDashboardDtos.ProviderApplicationStats(
                        applications.total(),
                        applications.pending(),
                        applications.approved(),
                        applications.rejected()
                );

        // Recent Activity
        List<ModerationAction> recentActions = moderationActionRepository.findRecent(RECENT_ACTIVITY_LIMIT);
        List<AdminDashboardDtos.ModerationActionSummary> actionSummaries = recentActions.stream()
                .map(this::toSummary)
                .toList();
        AdminDashboardDtos.RecentActivity recentActivity = new AdminDashboardDtos.RecentActivity(
                RECENT_ACTIVITY_LIMIT,
                actionSummaries
        );

        return new AdminDashboardDtos.AdminDashboardResponse(
                userStats,
                veterinaryStats,
                pharmacyStats,
                livestockStats,
                providerAppStats,
                recentActivity
        );
    }

    /**
     * Time-series analytics bounded to an inclusive UTC date range. Defaults
     * to the last 30 days; the maximum span is one year to keep the query and
     * the payload bounded.
     */
    public AdminDashboardDtos.AnalyticsResponse getAnalytics(String fromRaw, String toRaw) {
        LocalDate to = parseDate(toRaw, LocalDate.now(ZoneOffset.UTC));
        LocalDate from = parseDate(
                fromRaw, to.minusDays(DEFAULT_ANALYTICS_DAYS - 1L));
        if (from.isAfter(to)) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "The 'from' date must not be after the 'to' date");
        }
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days > MAX_ANALYTICS_DAYS) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "The analytics range must not exceed " + MAX_ANALYTICS_DAYS + " days");
        }

        Instant start = from.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant end = to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        List<AdminDashboardDtos.DailySeriesPoint> userRegistrations = fill(
                identityAdminQueryPort.countUserRegistrations(start, end).stream()
                        .collect(java.util.stream.Collectors.toMap(
                                IdentityAdminQueryPort.DailyCount::date,
                                IdentityAdminQueryPort.DailyCount::count,
                                Long::sum)),
                from, to);
        List<AdminDashboardDtos.DailySeriesPoint> providerApplications = fill(
                identityAdminQueryPort.countProviderApplicationCreations(start, end).stream()
                        .collect(java.util.stream.Collectors.toMap(
                                IdentityAdminQueryPort.DailyCount::date,
                                IdentityAdminQueryPort.DailyCount::count,
                                Long::sum)),
                from, to);
        List<AdminDashboardDtos.DailySeriesPoint> livestockListings = fill(
                livestockModerationPort.listingCreations(start, end).stream()
                        .collect(java.util.stream.Collectors.toMap(
                                LivestockModerationPort.DailyCount::date,
                                LivestockModerationPort.DailyCount::count,
                                Long::sum)),
                from, to);

        List<ModerationActionDailyCount> actions =
                moderationActionRepository.countByDayAndAction(start, end);
        Map<LocalDate, Long> activityByDay = new TreeMap<>();
        Map<AdminAuditAction, Long> activityByAction = new EnumMap<>(AdminAuditAction.class);
        long activityTotal = 0;
        for (ModerationActionDailyCount row : actions) {
            activityByDay.merge(row.date(), row.count(), Long::sum);
            activityByAction.merge(row.action(), row.count(), Long::sum);
            activityTotal += row.count();
        }
        List<AdminDashboardDtos.ActionCount> actionCounts = activityByAction.entrySet().stream()
                .map(entry -> new AdminDashboardDtos.ActionCount(entry.getKey(), entry.getValue()))
                .sorted((a, b) -> Long.compare(b.count(), a.count()))
                .toList();

        return new AdminDashboardDtos.AnalyticsResponse(
                new AdminDashboardDtos.DateRange(from, to, (int) days),
                userRegistrations,
                providerApplications,
                livestockListings,
                new AdminDashboardDtos.ActivityAnalytics(
                        activityTotal, actionCounts, fill(activityByDay, from, to)));
    }

    /** Expands sparse database rows into a dense, zero-filled day series. */
    private static List<AdminDashboardDtos.DailySeriesPoint> fill(
            Map<LocalDate, Long> counts, LocalDate from, LocalDate to) {
        return from.datesUntil(to.plusDays(1))
                .map(day -> new AdminDashboardDtos.DailySeriesPoint(
                        day, counts.getOrDefault(day, 0L)))
                .toList();
    }

    private static LocalDate parseDate(String raw, LocalDate fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String value = raw.trim();
        try {
            // Accept a bare ISO date or a full ISO instant; normalize to UTC.
            if (value.length() == 10) {
                return LocalDate.parse(value);
            }
            return Instant.parse(value).atZone(ZoneOffset.UTC).toLocalDate();
        } catch (DateTimeParseException ex) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "Invalid date value: " + raw);
        }
    }

    private AdminDashboardDtos.ModerationActionSummary toSummary(ModerationAction action) {
        return new AdminDashboardDtos.ModerationActionSummary(
                action.getId(),
                action.getTargetType(),
                action.getTargetId(),
                action.getAction(),
                action.getReason(),
                action.getModeratorId(),
                action.getCreatedAt()
        );
    }
}
