package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.AccountSecurityService;
import com.vetconnect.identity.application.UserProfileService;
import com.vetconnect.identity.application.dto.AccountSecurityDtos;
import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.identity.application.dto.UserDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Profile endpoints for the authenticated user. Ownership comes exclusively from the
 * security context; no request body or path variable can select another user.
 */
@RestController
@RequestMapping("/api/v1/users/me")
public class UserController {

    private final UserProfileService userProfileService;
    private final AccountSecurityService accountSecurityService;
    private final CurrentUserProvider currentUserProvider;

    public UserController(
            UserProfileService userProfileService,
            AccountSecurityService accountSecurityService,
            CurrentUserProvider currentUserProvider
    ) {
        this.userProfileService = userProfileService;
        this.accountSecurityService = accountSecurityService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<AuthDtos.UserProfileResponse> getProfile() {
        return ApiResponse.ok(
                userProfileService.getProfile(currentUserProvider.currentUserId())
        );
    }

    @PutMapping
    public ApiResponse<AuthDtos.UserProfileResponse> updateProfile(
            @Valid @RequestBody UserDtos.UpdateProfileCommand command
    ) {
        return ApiResponse.ok(
                userProfileService.updateProfile(
                        currentUserProvider.currentUserId(),
                        command
                )
        );
    }

    /**
     * Changes only the authenticated user's password. The account is taken from
     * the security context; no client-supplied identifier is accepted.
     */
    @PutMapping("/password")
    public ResponseEntity<Void> changePassword(
            @Valid @RequestBody AccountSecurityDtos.ChangePasswordCommand command
    ) {
        accountSecurityService.changePassword(
                currentUserProvider.currentUserId(),
                command
        );
        return ResponseEntity.noContent().build();
    }
}
