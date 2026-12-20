package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.AccountSecurityService;
import com.vetconnect.identity.application.AuthService;
import com.vetconnect.identity.application.AuthSession;
import com.vetconnect.identity.application.dto.AccountSecurityDtos;
import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.shared.api.ApiResponse;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Arrays;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public authentication endpoints. Access tokens are returned in the JSON body;
 * refresh tokens travel only in the HttpOnly cookie.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final AccountSecurityService accountSecurityService;
    private final RefreshCookieFactory refreshCookieFactory;

    public AuthController(
            AuthService authService,
            AccountSecurityService accountSecurityService,
            RefreshCookieFactory refreshCookieFactory
    ) {
        this.authService = authService;
        this.accountSecurityService = accountSecurityService;
        this.refreshCookieFactory = refreshCookieFactory;
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthDtos.AuthResponse>> register(
            @Valid @RequestBody AuthDtos.RegisterCommand command
    ) {
        AuthSession session = authService.register(command);
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, refreshCookie(session).toString())
                .body(ApiResponse.ok(toResponse(session)));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthDtos.AuthResponse>> login(
            @Valid @RequestBody AuthDtos.LoginCommand command
    ) {
        AuthSession session = authService.login(command);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(session).toString())
                .body(ApiResponse.ok(toResponse(session)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthDtos.AuthResponse>> refresh(
            HttpServletRequest request
    ) {
        AuthSession session = authService.refresh(readRefreshCookie(request));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie(session).toString())
                .body(ApiResponse.ok(toResponse(session)));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        authService.logout(readRefreshCookie(request));
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, refreshCookieFactory.clear().toString())
                .build();
    }

    /**
     * Always 204, whether or not the address belongs to an account, so the
     * endpoint cannot be used for account enumeration.
     */
    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(
            @Valid @RequestBody AccountSecurityDtos.ForgotPasswordCommand command
    ) {
        accountSecurityService.forgotPassword(command);
        return ResponseEntity.noContent().build();
    }

    /**
     * Consumes a single-use reset token. Unknown, expired and already-used
     * tokens share one generic error response.
     */
    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(
            @Valid @RequestBody AccountSecurityDtos.ResetPasswordCommand command
    ) {
        accountSecurityService.resetPassword(command);
        return ResponseEntity.noContent().build();
    }

    private ResponseCookie refreshCookie(AuthSession session) {
        return refreshCookieFactory.create(
                session.rawRefreshToken(),
                session.refreshTokenExpiresAt()
        );
    }

    private String readRefreshCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        String cookieName = refreshCookieFactory.cookieName();
        return Arrays.stream(cookies)
                .filter(cookie -> cookieName.equals(cookie.getName()))
                .map(Cookie::getValue)
                .findFirst()
                .orElse(null);
    }

    private AuthDtos.AuthResponse toResponse(AuthSession session) {
        return new AuthDtos.AuthResponse(
                session.accessToken(),
                "Bearer",
                session.expiresInSeconds(),
                session.user()
        );
    }
}
