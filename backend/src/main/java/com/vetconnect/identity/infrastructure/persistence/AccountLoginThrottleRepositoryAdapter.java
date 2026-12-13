package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.AccountLoginThrottle;
import com.vetconnect.identity.domain.AccountLoginThrottleRepository;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Component;

@Component
class AccountLoginThrottleRepositoryAdapter implements AccountLoginThrottleRepository {

    private final SpringDataAccountLoginThrottleRepository repository;

    AccountLoginThrottleRepositoryAdapter(SpringDataAccountLoginThrottleRepository repository) {
        this.repository = repository;
    }

    @Override
    public void insertIfAbsent(String accountKey, Instant now) {
        repository.insertIfAbsent(accountKey, now);
    }

    @Override
    public Optional<AccountLoginThrottle> findByAccountKey(String accountKey) {
        return repository.findById(accountKey);
    }

    @Override
    public Optional<AccountLoginThrottle> findByAccountKeyForUpdate(String accountKey) {
        return repository.findByAccountKeyForUpdate(accountKey);
    }

    @Override
    public AccountLoginThrottle save(AccountLoginThrottle throttle) {
        return repository.save(throttle);
    }

    @Override
    public void deleteByAccountKey(String accountKey) {
        repository.deleteById(accountKey);
    }
}
