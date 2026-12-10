package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.ProviderApplicationDtos;
import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
import com.vetconnect.identity.domain.ProviderApplicationSearchCriteria;
import com.vetconnect.identity.domain.ProviderApplicationSortField;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provider application workflow. Approval grants the PROVIDER role in the same
 * transaction that records the review.
 */
@Service
public class ProviderApplicationService {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 50;
    public static final int MAX_QUERY_LENGTH = 100;

    private final ProviderApplicationRepository providerApplicationRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final AdminAuditPort adminAuditPort;

    public ProviderApplicationService(
            ProviderApplicationRepository providerApplicationRepository,
            UserRepository userRepository,
            RoleRepository roleRepository,
            AdminAuditPort adminAuditPort
    ) {
        this.providerApplicationRepository = providerApplicationRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.adminAuditPort = adminAuditPort;
    }

    @Transactional
    public ProviderApplicationDtos.ProviderApplicationResponse submit(
            UUID userId,
            ProviderApplicationDtos.SubmitProviderApplicationCommand command
    ) {
        User user = loadUser(userId);
        if (user.hasRole(RoleName.PROVIDER) || user.hasRole(RoleName.ADMIN)) {
            if (user.hasRole(RoleName.PROVIDER)) {
                throw IdentityErrors.alreadyProvider();
            }
            throw IdentityErrors.userOnlyCapability();
        }
        if (providerApplicationRepository.existsByUserIdAndStatus(
                userId, ProviderApplicationStatus.PENDING)) {
            throw IdentityErrors.providerApplicationPending();
        }

        ProviderApplication application = ProviderApplication.submit(
                userId,
                normalizeNote(command.applicationNote())
        );
        return toResponse(providerApplicationRepository.save(application));
    }

    @Transactional(readOnly = true)
    public List<ProviderApplicationDtos.ProviderApplicationResponse> listMine(UUID userId) {
        return providerApplicationRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    /**
     * Administrative queue with free-text applicant search, optional status
     * filter, whitelisted sorting and server-side pagination.
     */
    @Transactional(readOnly = true)
    public PageResponse<ProviderApplicationDtos.AdminProviderApplicationSummaryResponse> listForReview(
            String query,
            ProviderApplicationStatus status,
            int page,
            int size,
            String sort
    ) {
        String normalizedQuery = normalizeQuery(query);
        SortSpec sortSpec = parseSort(sort);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_SIZE);

        ProviderApplicationSearchCriteria criteria =
                new ProviderApplicationSearchCriteria(normalizedQuery, status);

        long totalElements = providerApplicationRepository.countSearch(criteria);
        List<ProviderApplication> applications = totalElements == 0
                ? List.of()
                : providerApplicationRepository.search(
                        criteria,
                        sortSpec.field(),
                        sortSpec.ascending(),
                        safePage * safeSize,
                        safeSize);

        Map<UUID, User> applicants = loadApplicants(applications);
        List<ProviderApplicationDtos.AdminProviderApplicationSummaryResponse> items =
                applications.stream()
                        .map(application -> toSummary(application, applicants.get(application.getUserId())))
                        .filter(java.util.Objects::nonNull)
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

    /** Administrative detail including non-sensitive applicant information. */
    @Transactional(readOnly = true)
    public ProviderApplicationDtos.AdminProviderApplicationDetailResponse getForReview(
            UUID applicationId
    ) {
        ProviderApplication application = loadApplication(applicationId);
        User applicant = loadUser(application.getUserId());
        return toDetail(application, applicant);
    }

    @Transactional
    public ProviderApplicationDtos.ProviderApplicationResponse approve(
            UUID applicationId,
            UUID reviewerId
    ) {
        ProviderApplication application = loadApplication(applicationId);
        requireNotSelfReview(application, reviewerId);
        application.approve(reviewerId, Instant.now());

        User applicant = loadUser(application.getUserId());
        if (!applicant.hasRole(RoleName.PROVIDER)) {
            Role providerRole = roleRepository.findByName(RoleName.PROVIDER)
                    .orElseThrow(IdentityErrors::roleConfigurationMissing);
            applicant.assignRole(providerRole);
            userRepository.save(applicant);
        }

        ProviderApplication saved = providerApplicationRepository.save(application);
        adminAuditPort.record(new AdminAuditEvent(
                reviewerId,
                AdminAuditTargetType.PROVIDER_APPLICATION,
                saved.getId(),
                AdminAuditAction.APPROVE,
                null,
                Map.of(
                        "previousStatus", "PENDING",
                        "newStatus", saved.getStatus().name()
                )
        ));
        return toResponse(saved);
    }

    @Transactional
    public ProviderApplicationDtos.ProviderApplicationResponse reject(
            UUID applicationId,
            UUID reviewerId,
            String reason
    ) {
        ProviderApplication application = loadApplication(applicationId);
        requireNotSelfReview(application, reviewerId);
        application.reject(reviewerId, reason, Instant.now());
        ProviderApplication saved = providerApplicationRepository.save(application);
        adminAuditPort.record(new AdminAuditEvent(
                reviewerId,
                AdminAuditTargetType.PROVIDER_APPLICATION,
                saved.getId(),
                AdminAuditAction.REJECT,
                saved.getRejectionReason(),
                Map.of(
                        "previousStatus", "PENDING",
                        "newStatus", saved.getStatus().name()
                )
        ));
        return toResponse(saved);
    }

    private static void requireNotSelfReview(ProviderApplication application, UUID reviewerId) {
        if (application.getUserId().equals(reviewerId)) {
            throw IdentityErrors.cannotReviewOwnProviderApplication();
        }
    }

    private ProviderApplication loadApplication(UUID applicationId) {
        return providerApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Provider application not found"));
    }

    private User loadUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Map<UUID, User> loadApplicants(List<ProviderApplication> applications) {
        if (applications.isEmpty()) {
            return Map.of();
        }
        List<UUID> userIds = applications.stream()
                .map(ProviderApplication::getUserId)
                .distinct()
                .toList();
        Map<UUID, User> byId = new LinkedHashMap<>();
        for (User user : userRepository.findAllWithRolesByIds(userIds)) {
            byId.put(user.getId(), user);
        }
        return byId;
    }

    private String normalizeNote(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        return note.trim();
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

    private SortSpec parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return new SortSpec(ProviderApplicationSortField.CREATED_AT, true);
        }
        String[] parts = sort.trim().split(",", 2);
        String field = parts[0].trim();
        ProviderApplicationSortField sortField = switch (field) {
            case "createdAt" -> ProviderApplicationSortField.CREATED_AT;
            case "reviewedAt" -> ProviderApplicationSortField.REVIEWED_AT;
            case "status" -> ProviderApplicationSortField.STATUS;
            default -> throw invalidParameter("Unsupported sort field: " + field);
        };
        boolean ascending = true;
        if (parts.length > 1 && !parts[1].isBlank()) {
            String direction = parts[1].trim().toLowerCase(Locale.ROOT);
            if (!"asc".equals(direction) && !"desc".equals(direction)) {
                throw invalidParameter("Sort direction must be asc or desc");
            }
            ascending = "asc".equals(direction);
        }
        return new SortSpec(sortField, ascending);
    }

    private BusinessException invalidParameter(String message) {
        return new BusinessException("INVALID_PARAMETER", HttpStatus.BAD_REQUEST, message);
    }

    private ProviderApplicationDtos.ProviderApplicationResponse toResponse(
            ProviderApplication application
    ) {
        return new ProviderApplicationDtos.ProviderApplicationResponse(
                application.getId(),
                application.getUserId(),
                application.getStatus().name(),
                application.getApplicationNote(),
                application.getReviewedBy(),
                application.getReviewedAt(),
                application.getRejectionReason(),
                application.getCreatedAt(),
                application.getUpdatedAt()
        );
    }

    private ProviderApplicationDtos.AdminProviderApplicationSummaryResponse toSummary(
            ProviderApplication application,
            User applicant
    ) {
        if (applicant == null) {
            return null;
        }
        return new ProviderApplicationDtos.AdminProviderApplicationSummaryResponse(
                application.getId(),
                application.getUserId(),
                application.getStatus().name(),
                application.getApplicationNote(),
                application.getReviewedBy(),
                application.getReviewedAt(),
                application.getRejectionReason(),
                application.getCreatedAt(),
                application.getUpdatedAt(),
                toApplicant(applicant)
        );
    }

    private ProviderApplicationDtos.AdminProviderApplicationDetailResponse toDetail(
            ProviderApplication application,
            User applicant
    ) {
        return new ProviderApplicationDtos.AdminProviderApplicationDetailResponse(
                application.getId(),
                application.getUserId(),
                application.getStatus().name(),
                application.getApplicationNote(),
                application.getReviewedBy(),
                application.getReviewedAt(),
                application.getRejectionReason(),
                application.getCreatedAt(),
                application.getUpdatedAt(),
                toApplicant(applicant)
        );
    }

    private ProviderApplicationDtos.ApplicantSummary toApplicant(User user) {
        return new ProviderApplicationDtos.ApplicantSummary(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhoneNumber(),
                user.getEmail(),
                user.getAccountStatus().name(),
                List.copyOf(user.roleNames())
        );
    }

    private record SortSpec(ProviderApplicationSortField field, boolean ascending) {
    }
}
