package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class UserRepositoryAdapter implements UserRepository {

    private final SpringDataUserRepository repository;

    UserRepositoryAdapter(SpringDataUserRepository repository) {
        this.repository = repository;
    }

    @Override
    public User save(User user) {
        return repository.save(user);
    }

    @Override
    public Optional<User> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public Optional<User> findByPhoneNumber(String normalizedPhoneNumber) {
        return repository.findByPhoneNumber(normalizedPhoneNumber);
    }

    @Override
    public Optional<User> findByEmailIgnoreCase(String email) {
        return repository.findByEmailIgnoreCase(email);
    }

    @Override
    public boolean existsByPhoneNumber(String normalizedPhoneNumber) {
        return repository.existsByPhoneNumber(normalizedPhoneNumber);
    }

    @Override
    public boolean existsByEmailIgnoreCase(String email) {
        return repository.existsByEmailIgnoreCase(email);
    }
}
