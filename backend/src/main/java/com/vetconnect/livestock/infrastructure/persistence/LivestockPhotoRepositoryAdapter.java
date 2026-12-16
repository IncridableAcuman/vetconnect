package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import java.util.List;
import java.util.Set;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class LivestockPhotoRepositoryAdapter implements LivestockPhotoRepository {

    private final SpringDataLivestockPhotoRepository repository;

    LivestockPhotoRepositoryAdapter(SpringDataLivestockPhotoRepository repository) {
        this.repository = repository;
    }

    @Override
    public LivestockPhoto save(LivestockPhoto photo) {
        return repository.save(photo);
    }

    @Override
    public Optional<LivestockPhoto> findById(UUID id) {
        return repository.findById(id);
    }

    @Override
    public List<LivestockPhoto> findByListingId(UUID listingId) {
        return repository.findByListingIdOrderByDisplayOrderAscIdAsc(listingId);
    }

    @Override
    public List<LivestockPhoto> findByListingIds(java.util.Collection<UUID> listingIds) {
        if (listingIds == null || listingIds.isEmpty()) {
            return List.of();
        }
        return repository.findByListingIdInOrderByListingIdAscDisplayOrderAscIdAsc(listingIds);
    }

    @Override
    public long countByListingId(UUID listingId) {
        return repository.countByListingId(listingId);
    }

    @Override
    public void delete(LivestockPhoto photo) {
        repository.delete(photo);
    }

    @Override
    public void deleteByListingId(UUID listingId) {
        repository.deleteByListingId(listingId);
    }

    @Override
    public Set<String> findAllStorageKeys() {
        return new java.util.HashSet<>(repository.findAllStorageKeysRaw());
    }
}
