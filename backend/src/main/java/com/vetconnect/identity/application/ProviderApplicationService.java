package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.ProviderApplicationDtos;
import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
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
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provider application workflow. Approval grants the PROVIDER role in the same
 * transaction that records the review.
 */
@Service
public class ProviderApplicationService {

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

    @Transactional(readOnly = true)
    public PageResponse<ProviderApplicationDtos.ProviderApplicationResponse> listForReview(
            ProviderApplicationStatus status,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);

        long totalElements = providerApplicationRepository.countByStatus(status);
        List<ProviderApplicationDtos.ProviderApplicationResponse> items =
                providerApplicationRepository
                        .findPageByStatus(status, safePage, safeSize).stream()
                        .map(this::toResponse)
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

    @Transactional
    public ProviderApplicationDtos.ProviderApplicationResponse approve(
            UUID applicationId,
            UUID reviewerId
    ) {
        ProviderApplication application = loadApplication(applicationId);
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

    private ProviderApplication loadApplication(UUID applicationId) {
        return providerApplicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Provider application not found"));
    }

    private User loadUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private String normalizeNote(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        return note.trim();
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
}
