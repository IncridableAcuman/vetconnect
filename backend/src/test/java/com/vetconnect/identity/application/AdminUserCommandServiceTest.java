package com.vetconnect.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.security.CurrentUserProvider;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Unit tests for the admin role-invariant guards that cannot be reached
 * deterministically through HTTP while other active admins exist in the shared
 * integration database.
 */
@ExtendWith(MockitoExtension.class)
class AdminUserCommandServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AdminAuditPort adminAuditPort;
    @Mock private CurrentUserProvider currentUserProvider;
    @Mock private JdbcTemplate jdbcTemplate;

    private AdminUserCommandService service;
    private Role adminRole;
    private Role userRole;

    @BeforeEach
    void setUp() {
        service = new AdminUserCommandService(
                userRepository, roleRepository, passwordEncoder, adminAuditPort,
                currentUserProvider, jdbcTemplate);
        adminRole = mock(Role.class);
        org.mockito.Mockito.lenient().when(adminRole.getName()).thenReturn(RoleName.ADMIN);
        userRole = mock(Role.class);
        org.mockito.Mockito.lenient().when(userRole.getName()).thenReturn(RoleName.USER);
    }

    @Test
    void lastActiveAdminCannotLoseAdminRole() {
        UUID actor = UUID.randomUUID();
        User admin = User.register("+998901110001", null, "hash", "Last", "Admin");
        admin.assignRole(adminRole);
        UUID target = admin.getId();

        when(currentUserProvider.currentUserId()).thenReturn(actor);
        when(userRepository.findByIdForUpdate(target)).thenReturn(Optional.of(admin));
        when(userRepository.countActiveByRoleNamesExcluding(
                target, List.of(RoleName.ADMIN))).thenReturn(0L);

        assertThatThrownBy(() -> service.updateRoles(target,
                new AdminUserDtos.UpdateRolesRequest(List.of("USER"))))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode", "status")
                .containsExactly("LAST_ACTIVE_ADMIN", org.springframework.http.HttpStatus.CONFLICT);
        verify(userRepository, never()).save(any());
        verify(adminAuditPort, never()).record(any());
    }

    @Test
    void adminCannotRemoveOwnAdminRoleEvenWhenOtherAdminsExist() {
        User admin = User.register("+998901110002", null, "hash", "Self", "Admin");
        admin.assignRole(adminRole);
        UUID actor = admin.getId();

        when(currentUserProvider.currentUserId()).thenReturn(actor);
        when(userRepository.findByIdForUpdate(actor)).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> service.updateRoles(actor,
                new AdminUserDtos.UpdateRolesRequest(List.of("USER"))))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo("CANNOT_REMOVE_OWN_ADMIN_ROLE");
        verify(userRepository, never()).countActiveByRoleNamesExcluding(any(), anyCollection());
        verify(userRepository, never()).save(any());
    }

    @Test
    void unknownRoleIsRejectedBeforeAnyLockOrDatabaseAccess() {
        assertThatThrownBy(() -> AdminUserCommandService.parseRoles(List.of("SUPERUSER")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo("VALIDATION_ERROR");
        assertThatThrownBy(() -> AdminUserCommandService.parseRoles(List.of()))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo("VALIDATION_ERROR");
        assertThat(AdminUserCommandService.parseRoles(List.of(" provider ", "PROVIDER")))
                .containsExactly(RoleName.PROVIDER);
    }

    @Test
    void adminCanRemoveAdminRoleWhenAnotherActiveAdminExists() {
        UUID actor = UUID.randomUUID();
        User admin = User.register("+998901110003", null, "hash", "Other", "Admin");
        admin.assignRole(adminRole);
        UUID target = admin.getId();

        when(currentUserProvider.currentUserId()).thenReturn(actor);
        when(userRepository.findByIdForUpdate(target)).thenReturn(Optional.of(admin));
        when(userRepository.countActiveByRoleNamesExcluding(
                target, List.of(RoleName.ADMIN))).thenReturn(1L);
        when(roleRepository.findByName(RoleName.USER)).thenReturn(Optional.of(userRole));
        when(userRepository.save(admin)).thenReturn(admin);

        AdminUserDtos.AdminUserDetailResponse response = service.updateRoles(target,
                new AdminUserDtos.UpdateRolesRequest(List.of("USER")));

        assertThat(response.roles()).containsExactly("USER");
        assertThat(admin.hasRole(RoleName.ADMIN)).isFalse();
        verify(userRepository).save(admin);
        verify(adminAuditPort).record(any());
        // Lock timeout and advisory lock are both executed inside the transaction.
        verify(jdbcTemplate).execute("SET LOCAL lock_timeout = '5s'");
        verify(jdbcTemplate).execute(any(org.springframework.jdbc.core.ConnectionCallback.class));
    }

    @Test
    void createUserRejectsDuplicatePhone() {
        when(currentUserProvider.currentUserId()).thenReturn(UUID.randomUUID());
        when(userRepository.existsByPhoneNumber("+998901110004")).thenReturn(true);

        assertThatThrownBy(() -> service.createUser(new AdminUserDtos.CreateUserRequest(
                "+998901110004", "Password123", "Dup", "User", null, List.of("USER"))))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo("PHONE_NUMBER_ALREADY_REGISTERED");
        verify(userRepository, never()).save(any());
    }
}
