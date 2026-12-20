package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.UzbekPhoneNumber;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import com.vetconnect.shared.security.CurrentUserProvider;
import java.sql.PreparedStatement;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Administrative user lifecycle commands: create an account and replace its
 * role set.
 *
 * <p>The acting administrator is always resolved from
 * {@link CurrentUserProvider}; the request never supplies an actor id. Role
 * names are validated against the seeded {@link RoleName} enum on the server,
 * so arbitrary role strings cannot be persisted. Removing the ADMIN role takes
 * the same transaction-scoped advisory lock as block/unblock and re-checks the
 * last-active-admin invariant after locking.</p>
 */
@Service
public class AdminUserCommandService {

    /** Shared advisory lock key for every writer that can change ADMIN capability. */
    public static final long ADMIN_ACCOUNT_LOCK_KEY = 6_207_260_601L;

    private static final String LOCK_TIMEOUT = "5s";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminAuditPort adminAuditPort;
    private final CurrentUserProvider currentUserProvider;
    private final JdbcTemplate jdbcTemplate;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public AdminUserCommandService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            AdminAuditPort adminAuditPort,
            CurrentUserProvider currentUserProvider,
            JdbcTemplate jdbcTemplate
    ) {
        this(userRepository, roleRepository, passwordEncoder, adminAuditPort,
                currentUserProvider, jdbcTemplate, NotificationPublisher.NO_OP);
    }

    @Autowired
    public AdminUserCommandService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            AdminAuditPort adminAuditPort,
            CurrentUserProvider currentUserProvider,
            JdbcTemplate jdbcTemplate,
            NotificationPublisher notificationPublisher
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminAuditPort = adminAuditPort;
        this.currentUserProvider = currentUserProvider;
        this.jdbcTemplate = jdbcTemplate;
        this.notificationPublisher = notificationPublisher;
    }

    @Transactional
    public AdminUserDtos.AdminUserDetailResponse createUser(
            AdminUserDtos.CreateUserRequest request) {
        UUID actorId = currentUserProvider.currentUserId();
        String phoneNumber = UzbekPhoneNumber.of(request.phoneNumber()).value();
        String email = normalizeEmail(request.email());
        List<RoleName> roleNames = parseRoles(request.roles());

        if (userRepository.existsByPhoneNumber(phoneNumber)) {
            throw IdentityErrors.duplicatePhoneNumber();
        }
        if (email != null && userRepository.existsByEmailIgnoreCase(email)) {
            throw IdentityErrors.duplicateEmail();
        }

        List<Role> roles = loadRoles(roleNames);
        User user = User.register(
                phoneNumber,
                email,
                passwordEncoder.encode(request.password()),
                request.firstName().trim(),
                request.lastName().trim()
        );
        roles.forEach(user::assignRole);
        User saved = userRepository.save(user);

        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.USER,
                saved.getId(),
                AdminAuditAction.CREATE_USER,
                null,
                Map.of("roles", joinRoleNames(roleNames))
        ));
        notificationPublisher.publish(new NotificationEvent(
                saved.getId(),
                "ACCOUNT_CREATED",
                "ACCOUNT",
                "Account created",
                "Your VetConnect account was created by an administrator.",
                "USER",
                saved.getId().toString(),
                "/profile",
                "account.created:" + saved.getId()
        ));

        return toDetail(saved);
    }

    @Transactional
    public AdminUserDtos.AdminUserDetailResponse updateRoles(
            UUID targetUserId, AdminUserDtos.UpdateRolesRequest request) {
        UUID actorId = currentUserProvider.currentUserId();
        List<RoleName> newRoleNames = parseRoles(request.roles());

        applyLockTimeout();
        lockAdminAccountWrites();

        User target = userRepository.findByIdForUpdate(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (target.hasRole(RoleName.ADMIN) && !newRoleNames.contains(RoleName.ADMIN)) {
            if (target.getId().equals(actorId)) {
                throw IdentityErrors.cannotRemoveOwnAdminRole();
            }
            long otherActiveAdmins = userRepository.countActiveByRoleNamesExcluding(
                    target.getId(), List.of(RoleName.ADMIN));
            if (otherActiveAdmins == 0) {
                throw IdentityErrors.lastActiveAdmin();
            }
        }

        List<Role> roles = loadRoles(newRoleNames);
        target.replaceRoles(roles);
        User saved = userRepository.save(target);

        String roleSummary = joinRoleNames(newRoleNames);
        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.USER,
                saved.getId(),
                AdminAuditAction.UPDATE_USER_ROLES,
                null,
                Map.of("roles", roleSummary)
        ));
        notificationPublisher.publish(new NotificationEvent(
                saved.getId(),
                "ROLES_UPDATED",
                "ACCOUNT",
                "Account roles updated",
                "Your account roles were updated: " + roleSummary,
                "USER",
                saved.getId().toString(),
                "/profile",
                "account.roles:" + saved.getId() + ":" + roleSummary
        ));

        return toDetail(saved);
    }

    /**
     * Parses and validates submitted role names. Duplicates collapse to one
     * entry and the original order is preserved. Unknown names are rejected.
     */
    static List<RoleName> parseRoles(List<String> rawRoles) {
        if (rawRoles == null || rawRoles.isEmpty()) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "At least one role is required"
            );
        }
        Set<RoleName> normalized = new LinkedHashSet<>();
        for (String raw : rawRoles) {
            if (raw == null || raw.isBlank()) {
                throw IdentityErrors.unknownRole(String.valueOf(raw));
            }
            String candidate = raw.trim().toUpperCase(Locale.ROOT);
            try {
                normalized.add(RoleName.valueOf(candidate));
            } catch (IllegalArgumentException ex) {
                throw IdentityErrors.unknownRole(raw.trim());
            }
        }
        return new ArrayList<>(normalized);
    }

    private List<Role> loadRoles(List<RoleName> roleNames) {
        List<Role> roles = new ArrayList<>();
        for (RoleName roleName : roleNames) {
            roles.add(roleRepository.findByName(roleName)
                    .orElseThrow(IdentityErrors::roleConfigurationMissing));
        }
        return roles;
    }

    private static String joinRoleNames(List<RoleName> roleNames) {
        return roleNames.stream().map(Enum::name).collect(Collectors.joining(","));
    }

    private static AdminUserDtos.AdminUserDetailResponse toDetail(User user) {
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

    private static String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private void applyLockTimeout() {
        jdbcTemplate.execute("SET LOCAL lock_timeout = '" + LOCK_TIMEOUT + "'");
    }

    private void lockAdminAccountWrites() {
        jdbcTemplate.execute((ConnectionCallback<Void>) connection -> {
            try (PreparedStatement statement =
                         connection.prepareStatement("SELECT pg_advisory_xact_lock(?)")) {
                statement.setLong(1, ADMIN_ACCOUNT_LOCK_KEY);
                statement.execute();
            }
            return null;
        });
    }

}
