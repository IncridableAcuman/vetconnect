package com.vetconnect.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Persisted SHA-256 hash of an opaque refresh token. Raw refresh token values are
 * never stored in the database.
 */
@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "token_hash", nullable = false, unique = true, updatable = false, length = 64)
    private String tokenHash;

    /**
     * Rotation lineage root. Every token rotated from the same login shares this value so
     * replay of any consumed token can revoke the whole family.
     */
    @Column(name = "family_id", nullable = false, updatable = false)
    private UUID familyId;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    /**
     * Absolute end of the whole login family. Rotation never extends it: every
     * descendant inherits the root token's value, and a token is usable only
     * before this instant regardless of its own sliding expiry.
     */
    @Column(name = "family_expires_at", nullable = false, updatable = false)
    private Instant familyExpiresAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Column(name = "replaced_by_token_id")
    private UUID replacedByTokenId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected RefreshToken() {
    }

    private RefreshToken(
            UUID id,
            UUID userId,
            String tokenHash,
            UUID familyId,
            Instant expiresAt,
            Instant familyExpiresAt,
            Instant createdAt
    ) {
        this.id = id;
        this.userId = userId;
        this.tokenHash = tokenHash;
        this.familyId = familyId;
        this.expiresAt = expiresAt;
        this.familyExpiresAt = familyExpiresAt;
        this.createdAt = createdAt;
    }

    public static RefreshToken issue(
            UUID userId,
            String tokenHash,
            UUID familyId,
            Instant expiresAt,
            Instant familyExpiresAt,
            Instant createdAt
    ) {
        return new RefreshToken(
                UUID.randomUUID(), userId, tokenHash, familyId, expiresAt, familyExpiresAt, createdAt);
    }

    /**
     * Convenience for callers that have no separate absolute family deadline
     * (unit fixtures): the family expires with the token itself.
     */
    public static RefreshToken issue(
            UUID userId,
            String tokenHash,
            UUID familyId,
            Instant expiresAt,
            Instant createdAt
    ) {
        return issue(userId, tokenHash, familyId, expiresAt, expiresAt, createdAt);
    }

    public boolean isRevoked() {
        return revokedAt != null;
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }

    public void revoke(Instant now, UUID replacementTokenId) {
        if (revokedAt == null) {
            this.revokedAt = now;
            this.replacedByTokenId = replacementTokenId;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public UUID getFamilyId() {
        return familyId;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getFamilyExpiresAt() {
        return familyExpiresAt;
    }

    public boolean isFamilyExpired(Instant now) {
        return !familyExpiresAt.isAfter(now);
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }

    public UUID getReplacedByTokenId() {
        return replacedByTokenId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
