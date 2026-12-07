package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.UserSearchCriteria;
import com.vetconnect.identity.domain.UserSortField;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only administrative user directory. Pagination and filtering happen in the
 * database; roles are loaded for the page in one additional query, so the number of
 * SQL statements stays constant regardless of page size.
 */
@Service
@Transactional(readOnly = true)
public class AdminUserQueryService {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 50;
    public static final int MAX_QUERY_LENGTH = 100;

    private final UserRepository userRepository;

    public AdminUserQueryService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public PageResponse<AdminUserDtos.AdminUserSummaryResponse> list(
            String query,
            String role,
            String status,
            int page,
            int size,
            String sort
    ) {
        String normalizedQuery = normalizeQuery(query);
        RoleName roleName = parseRole(role);
        AccountStatus accountStatus = parseStatus(status);
        SortSpec sortSpec = parseSort(sort);

        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_SIZE);

        UserSearchCriteria criteria = new UserSearchCriteria(
                normalizedQuery,
                roleName,
                accountStatus
        );

        long totalElements = userRepository.countSearch(criteria);
        List<UUID> ids = totalElements == 0
                ? List.of()
                : userRepository.searchIds(
                        criteria,
                        sortSpec.field(),
                        sortSpec.ascending(),
                        safePage * safeSize,
                        safeSize);

        Map<UUID, User> usersById = new LinkedHashMap<>();
        for (User user : userRepository.findAllWithRolesByIds(ids)) {
            usersById.put(user.getId(), user);
        }
        List<AdminUserDtos.AdminUserSummaryResponse> items = ids.stream()
                .map(usersById::get)
                .filter(user -> user != null)
                .map(this::toSummary)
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

    public AdminUserDtos.AdminUserDetailResponse get(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return toDetail(user);
    }

    private String normalizeQuery(String query) {
        if (query == null || query.isBlank()) {
            return null;
        }
        String trimmed = query.trim();
        if (trimmed.length() > MAX_QUERY_LENGTH) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "Search query must be at most " + MAX_QUERY_LENGTH + " characters"
            );
        }
        return trimmed;
    }

    private RoleName parseRole(String role) {
        String normalized = normalizeEnumValue(role);
        if (normalized == null) {
            return null;
        }
        try {
            return RoleName.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw invalidParameter("Unknown role filter: " + role);
        }
    }

    private AccountStatus parseStatus(String status) {
        String normalized = normalizeEnumValue(status);
        if (normalized == null) {
            return null;
        }
        try {
            return AccountStatus.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw invalidParameter("Unknown account status filter: " + status);
        }
    }

    private String normalizeEnumValue(String value) {
        if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.trim())) {
            return null;
        }
        return value.trim().toUpperCase(Locale.ROOT);
    }

    private SortSpec parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return new SortSpec(UserSortField.CREATED_AT, false);
        }
        String[] parts = sort.trim().split(",", 2);
        String field = parts[0].trim();
        if (field.isEmpty()) {
            throw invalidParameter("Sort field is required");
        }
        if (parts.length > 1 && !parts[1].isBlank()) {
            String direction = parts[1].trim();
            if (!"asc".equalsIgnoreCase(direction) && !"desc".equalsIgnoreCase(direction)) {
                throw invalidParameter("Sort direction must be asc or desc");
            }
        }
        UserSortField sortField = switch (field) {
            case "createdAt" -> UserSortField.CREATED_AT;
            case "firstName" -> UserSortField.FIRST_NAME;
            case "lastName" -> UserSortField.LAST_NAME;
            case "phoneNumber" -> UserSortField.PHONE_NUMBER;
            default -> throw invalidParameter("Unsupported sort field: " + field);
        };
        boolean ascending = parts.length > 1
                ? "asc".equalsIgnoreCase(parts[1].trim())
                : sortField != UserSortField.CREATED_AT;
        return new SortSpec(sortField, ascending);
    }

    private BusinessException invalidParameter(String message) {
        return new BusinessException("INVALID_PARAMETER", HttpStatus.BAD_REQUEST, message);
    }

    private AdminUserDtos.AdminUserSummaryResponse toSummary(User user) {
        return new AdminUserDtos.AdminUserSummaryResponse(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhoneNumber(),
                user.getEmail(),
                List.copyOf(user.roleNames()),
                user.getAccountStatus().name(),
                user.getCreatedAt()
        );
    }

    private AdminUserDtos.AdminUserDetailResponse toDetail(User user) {
        return new AdminUserDtos.AdminUserDetailResponse(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhoneNumber(),
                user.getEmail(),
                List.copyOf(user.roleNames()),
                user.getAccountStatus().name(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }

    private record SortSpec(UserSortField field, boolean ascending) {
    }
}
