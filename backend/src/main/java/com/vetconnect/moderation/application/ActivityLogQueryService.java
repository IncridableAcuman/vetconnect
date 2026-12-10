package com.vetconnect.moderation.application;

import com.vetconnect.identity.api.IdentityActorQueryPort;
import com.vetconnect.moderation.application.dto.ActivityLogDtos;
import com.vetconnect.moderation.domain.AuditMetadata;
import com.vetconnect.moderation.domain.ModerationAction;
import com.vetconnect.moderation.domain.ModerationActionRepository;
import com.vetconnect.moderation.domain.ModerationActionSearchCriteria;
import com.vetconnect.moderation.domain.ModerationActionSortField;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only activity-log query service over the append-only audit trail.
 * Filters, sorting and pagination are executed in the database; actor display
 * names are resolved in one batch via Identity.
 */
@Service
@Transactional(readOnly = true)
public class ActivityLogQueryService {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 100;

    private final ModerationActionRepository moderationActionRepository;
    private final IdentityActorQueryPort identityActorQueryPort;

    public ActivityLogQueryService(
            ModerationActionRepository moderationActionRepository,
            IdentityActorQueryPort identityActorQueryPort
    ) {
        this.moderationActionRepository = moderationActionRepository;
        this.identityActorQueryPort = identityActorQueryPort;
    }

    public PageResponse<ActivityLogDtos.ActivityLogEntryResponse> search(
            UUID actorId,
            AdminAuditAction action,
            AdminAuditTargetType targetType,
            UUID targetId,
            String from,
            String to,
            int page,
            int size,
            String sort
    ) {
        Instant fromTime = parseInstant(from, false);
        Instant toTime = parseInstant(to, true);
        if (fromTime != null && toTime != null && fromTime.isAfter(toTime)) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "The 'from' date must not be after the 'to' date"
            );
        }

        SortSpec sortSpec = parseSort(sort);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_SIZE);

        ModerationActionSearchCriteria criteria = new ModerationActionSearchCriteria(
                actorId, action, targetType, targetId, fromTime, toTime);

        long totalElements = moderationActionRepository.countSearch(criteria);
        List<ModerationAction> rows = totalElements == 0
                ? List.of()
                : moderationActionRepository.search(
                        criteria,
                        sortSpec.field(),
                        sortSpec.ascending(),
                        safePage * safeSize,
                        safeSize);

        Map<UUID, IdentityActorQueryPort.ActorDisplay> actors =
                identityActorQueryPort.findActorDisplays(
                        rows.stream().map(ModerationAction::getModeratorId).distinct().toList());

        List<ActivityLogDtos.ActivityLogEntryResponse> items = rows.stream()
                .map(row -> toResponse(row, actors.get(row.getModeratorId())))
                .toList();

        int totalPages = safeSize == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        return new PageResponse<>(
                items,
                safePage,
                safeSize,
                totalElements,
                totalPages,
                safePage + 1 < totalPages,
                safePage > 0
        );
    }

    private ActivityLogDtos.ActivityLogEntryResponse toResponse(
            ModerationAction row,
            IdentityActorQueryPort.ActorDisplay actor
    ) {
        ActivityLogDtos.ActorView actorView = actor == null
                ? new ActivityLogDtos.ActorView(row.getModeratorId(), "Noma’lum", "")
                : new ActivityLogDtos.ActorView(actor.id(), actor.firstName(), actor.lastName());
        return new ActivityLogDtos.ActivityLogEntryResponse(
                row.getId(),
                row.getModeratorId(),
                actorView,
                row.getAction(),
                row.getTargetType(),
                row.getTargetId(),
                AuditMetadata.sanitizeForRead(row.getMetadata()),
                row.getCreatedAt()
        );
    }

    /**
     * Accepts an ISO-8601 instant or a bare ISO date. A bare date is expanded to
     * the start (from) or end (to) of that UTC day so the range stays inclusive.
     */
    private Instant parseInstant(String raw, boolean endOfDay) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim();
        try {
            if (value.length() == 10) {
                LocalDate date = LocalDate.parse(value);
                return endOfDay
                        ? date.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusNanos(1)
                        : date.atStartOfDay(ZoneOffset.UTC).toInstant();
            }
            return Instant.parse(value);
        } catch (DateTimeParseException ex) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "Invalid date value: " + raw
            );
        }
    }

    private SortSpec parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return new SortSpec(ModerationActionSortField.CREATED_AT, false);
        }
        String[] parts = sort.trim().split(",", 2);
        ModerationActionSortField field = switch (parts[0].trim()) {
            case "createdAt" -> ModerationActionSortField.CREATED_AT;
            case "action" -> ModerationActionSortField.ACTION;
            case "targetType" -> ModerationActionSortField.TARGET_TYPE;
            default -> throw invalidParameter("Unsupported sort field: " + parts[0]);
        };
        boolean ascending = false;
        if (parts.length > 1 && !parts[1].isBlank()) {
            String direction = parts[1].trim().toLowerCase(Locale.ROOT);
            if (!"asc".equals(direction) && !"desc".equals(direction)) {
                throw invalidParameter("Sort direction must be asc or desc");
            }
            ascending = "asc".equals(direction);
        }
        return new SortSpec(field, ascending);
    }

    private BusinessException invalidParameter(String message) {
        return new BusinessException("INVALID_PARAMETER", HttpStatus.BAD_REQUEST, message);
    }

    private record SortSpec(ModerationActionSortField field, boolean ascending) {
    }
}
