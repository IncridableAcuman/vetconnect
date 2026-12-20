package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.DailyCount;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.UserSearchCriteria;
import com.vetconnect.identity.domain.UserSortField;
import com.vetconnect.identity.domain.UzbekPhoneNumber;
import com.vetconnect.shared.exception.BusinessException;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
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
    public Optional<User> findByIdForUpdate(UUID id) {
        return repository.findByIdForUpdate(id);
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

    @Override
    public long countAll() {
        return repository.count();
    }

    @Override
    public long countByRoleName(RoleName roleName) {
        return repository.countByRolesName(roleName);
    }

    @Override
    public long countByAccountStatus(AccountStatus status) {
        return repository.countByAccountStatus(status);
    }

    @Override
    public long countByAccountStatusAndRoleNames(
            AccountStatus status, Collection<RoleName> roleNames) {
        return repository.countDistinctByAccountStatusAndRoleNames(status, roleNames);
    }

    @Override
    public long countActiveByRoleNamesExcluding(
            UUID excludedUserId, Collection<RoleName> roleNames) {
        return repository.countActiveByRoleNamesExcluding(
                AccountStatus.ACTIVE, excludedUserId, roleNames);
    }

    @Override
    public long countSearch(UserSearchCriteria criteria) {
        SearchTerm term = SearchTerm.from(criteria.query());
        return repository.countSearch(
                term.textPattern(),
                term.phonePattern(),
                criteria.role(),
                criteria.status());
    }

    @Override
    public List<UUID> searchIds(
            UserSearchCriteria criteria,
            UserSortField sortField,
            boolean ascending,
            int offset,
            int limit) {
        SearchTerm term = SearchTerm.from(criteria.query());
        int page = limit <= 0 ? 0 : offset / limit;
        Sort sort = Sort.by(
                        ascending ? Sort.Direction.ASC : Sort.Direction.DESC,
                        propertyOf(sortField))
                .and(Sort.by(Sort.Direction.ASC, "id"));
        PageRequest pageRequest = PageRequest.of(page, Math.max(limit, 1), sort);
        return repository.searchIds(
                term.textPattern(),
                term.phonePattern(),
                criteria.role(),
                criteria.status(),
                pageRequest);
    }

    @Override
    public List<User> findAllWithRolesByIds(Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findAllWithRolesByIdIn(ids);
    }

    @Override
    public List<com.vetconnect.identity.domain.UserDisplayName> findDisplayNamesByIds(
            Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return repository.findDisplayNamesByIdIn(ids).stream()
                .map(projection -> new com.vetconnect.identity.domain.UserDisplayName(
                        projection.getId(),
                        projection.getFirstName(),
                        projection.getLastName()))
                .toList();
    }

    @Override
    public List<DailyCount> countRegistrationsByDay(
            java.time.Instant from, java.time.Instant to) {
        return repository.countRegistrationsByDay(from, to).stream()
                .map(DailyCountMapper::toDailyCount)
                .toList();
    }

    private static String propertyOf(UserSortField sortField) {
        return switch (sortField) {
            case CREATED_AT -> "createdAt";
            case FIRST_NAME -> "firstName";
            case LAST_NAME -> "lastName";
            case PHONE_NUMBER -> "phoneNumber";
        };
    }

    /**
     * LIKE patterns for a free-text query. The escape character is {@code !}, so
     * user-supplied {@code %}, {@code _} and {@code !} are matched literally and a
     * backslash carries no special meaning either way. Phone-like terms are
     * normalized with {@link UzbekPhoneNumber} so local and international formats
     * match the stored {@code +998...} value.
     */
    private record SearchTerm(String textPattern, String phonePattern) {

        static SearchTerm from(String rawQuery) {
            if (rawQuery == null || rawQuery.isBlank()) {
                return new SearchTerm(null, null);
            }
            String trimmed = rawQuery.trim();
            return new SearchTerm(likePattern(trimmed), normalizedPhonePattern(trimmed));
        }

        private static String likePattern(String value) {
            String escaped = value.toLowerCase(Locale.ROOT)
                    .replace("!", "!!")
                    .replace("%", "!%")
                    .replace("_", "!_");
            return "%" + escaped + "%";
        }

        private static String normalizedPhonePattern(String value) {
            try {
                return "%" + UzbekPhoneNumber.normalize(value) + "%";
            } catch (BusinessException ex) {
                // Not a phone number: fall back to plain text search.
                return null;
            }
        }
    }
}
