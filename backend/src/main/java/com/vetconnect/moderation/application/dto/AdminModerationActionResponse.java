package com.vetconnect.moderation.application.dto;

import java.util.UUID;

/**
 * Stable response contract for an administrative account moderation action.
 * It deliberately exposes no audit identifiers, reasons, tokens or other
 * sensitive details; block and unblock share the same shape.
 *
 * @param userId        the moderated account
 * @param action        {@code BLOCK} or {@code UNBLOCK}
 * @param accountStatus the resulting account status ({@code BLOCKED} or {@code ACTIVE})
 */
public record AdminModerationActionResponse(
        UUID userId,
        String action,
        String accountStatus
) {
}
