package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.PasswordResetToken;
import com.vetconnect.identity.domain.PasswordResetTokenRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class PasswordResetTokenRepositoryAdapter implements PasswordResetTokenRepository {

    private final SpringDataPasswordResetTokenRepository repository;

    PasswordResetTokenRepositoryAdapter(SpringDataPasswordResetTokenRepository repository) {
        this.repository = repository;
    }

    @Override
    public PasswordResetToken save(PasswordResetToken token) {
        return repository.save(token);
    }

    @Override
    public Optional<UUID> findUserIdByTokenHash(String tokenHash) {
        return repository.findUserIdByTokenHash(tokenHash);
    }

    @Override
    public Optional<PasswordResetToken> findByTokenHashForUpdate(String tokenHash) {
        return repository.findByTokenHashForUpdate(tokenHash);
    }

    @Override
    public int invalidateOutstandingForUser(UUID userId, Instant now) {
        return repository.invalidateOutstandingForUser(userId, now);
    }
}
