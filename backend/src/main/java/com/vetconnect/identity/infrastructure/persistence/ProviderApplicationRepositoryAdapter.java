package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.DailyCount;
import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
import com.vetconnect.identity.domain.ProviderApplicationSearchCriteria;
import com.vetconnect.identity.domain.ProviderApplicationSortField;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import java.util.List;
import java.util.Locale;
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

    @Override
    public List<ProviderApplication> search(
            ProviderApplicationSearchCriteria criteria,
            ProviderApplicationSortField sortField,
            boolean ascending,
            int offset,
            int limit
    ) {
        int page = limit <= 0 ? 0 : offset / limit;
        PageRequest pageRequest = PageRequest.of(
                page,
                Math.max(limit, 1),
                Sort.by(ascending ? Sort.Direction.ASC : Sort.Direction.DESC, propertyOf(sortField))
                        .and(Sort.by(Sort.Direction.ASC, "id"))
        );
        return repository.search(criteria.status(), likePattern(criteria.query()), pageRequest)
                .getContent();
    }

    @Override
    public long countSearch(ProviderApplicationSearchCriteria criteria) {
        return repository.countSearch(criteria.status(), likePattern(criteria.query()));
    }

    @Override
    public List<DailyCount> countCreationsByDay(
            java.time.Instant from, java.time.Instant to) {
        return repository.countCreationsByDay(from, to).stream()
                .map(DailyCountMapper::toDailyCount)
                .toList();
    }

    private static String propertyOf(ProviderApplicationSortField sortField) {
        return switch (sortField) {
            case CREATED_AT -> "createdAt";
            case REVIEWED_AT -> "reviewedAt";
            case STATUS -> "status";
        };
    }

    /**
     * Escapes LIKE wildcards so user input is matched literally. The escape
     * character is {@code !}, consistent with the user directory queries.
     */
    private static String likePattern(String rawQuery) {
        if (rawQuery == null || rawQuery.isBlank()) {
            return null;
        }
        String escaped = rawQuery.trim().toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }
}
