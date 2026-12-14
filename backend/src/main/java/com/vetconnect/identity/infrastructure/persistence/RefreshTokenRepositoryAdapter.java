package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.RefreshToken;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class RefreshTokenRepositoryAdapter implements RefreshTokenRepository {

    private final SpringDataRefreshTokenRepository repository;

    RefreshTokenRepositoryAdapter(SpringDataRefreshTokenRepository repository) {
        this.repository = repository;
    }

    @Override
    public RefreshToken save(RefreshToken refreshToken) {
        return repository.save(refreshToken);
    }

    @Override
    public Optional<RefreshToken> findByTokenHash(String tokenHash) {
        return repository.findByTokenHash(tokenHash);
    }

    @Override
    public Optional<UUID> findUserIdByTokenHash(String tokenHash) {
        return repository.findUserIdByTokenHash(tokenHash);
    }

    @Override
    public Optional<RefreshToken> findByTokenHashForUpdate(String tokenHash) {
        return repository.findByTokenHashForUpdate(tokenHash);
    }

    @Override
    public int revokeFamily(UUID familyId, Instant now) {
        return repository.revokeFamily(familyId, now);
    }

    @Override
    public int revokeAllForUser(UUID userId, Instant now) {
        return repository.revokeAllForUser(userId, now);
    }

    @Override
    public void lockUser(UUID userId) {
        repository.lockUser(userId);
    }

    @Override
    public int deleteExpiredFamilies(Instant familyExpiredBefore, int limit) {
        return repository.deleteExpiredFamilies(familyExpiredBefore, limit);
    }
}
