package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

@Component
class ProviderApplicationRepositoryAdapter implements ProviderApplicationRepository {

    private final SpringDataProviderApplicationRepository repository;

    ProviderApplicationRepositoryAdapter(
            SpringDataProviderApplicationRepository repository
    ) {
        this.repository = repository;
    }

    @Override
    public ProviderApplication save(ProviderApplication application) {
        return repository.save(application);
    }

    @Override
    public Optional<ProviderApplication> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public boolean existsByUserIdAndStatus(
            UUID userId,
            ProviderApplicationStatus status
    ) {
        return repository.existsByUserIdAndStatus(userId, status);
    }

    @Override
    public List<ProviderApplication> findByUserIdOrderByCreatedAtDesc(UUID userId) {
        return repository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @Override
    public List<ProviderApplication> findPageByStatus(
            ProviderApplicationStatus status,
            int page,
            int size
    ) {
        PageRequest pageRequest = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Direction.ASC, "createdAt")
        );
        Page<ProviderApplication> result = repository.findByStatus(status, pageRequest);
        return result.getContent();
    }

    @Override
    public long countByStatus(ProviderApplicationStatus status) {
        return repository.countByStatus(status);
    }

    @Override
    public long countAll() {
        return repository.count();
    }
}
