package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockListing;
import com.vetconnect.livestock.domain.LivestockListingDetails;
import com.vetconnect.livestock.domain.LivestockListingFilter;
import com.vetconnect.livestock.domain.LivestockListingPage;
import com.vetconnect.livestock.domain.LivestockListingRepository;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.livestock.domain.LivestockPhoto;
import com.vetconnect.livestock.domain.LivestockPhotoRepository;
import com.vetconnect.livestock.domain.LivestockSort;
import com.vetconnect.livestock.domain.LivestockType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * PostgreSQL 16 persistence tests for the livestock aggregate and photo
 * metadata: mapping, soft delete, public visibility, owner/admin scoping,
 * filtering/sorting/pagination, cascade and database invariants.
 */
class LivestockPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final Instant NOW = Instant.parse("2026-12-05T10:00:00Z");

    @Autowired
    private LivestockListingRepository listingRepository;

    @Autowired
    private LivestockPhotoRepository photoRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private UUID owner;
    private UUID otherOwner;
    private UUID admin;
    private UUID region;
    private UUID district;
    private UUID otherRegion;
    private UUID otherDistrict;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("delete from livestock_listing_photos");
        jdbcTemplate.update("delete from livestock_listings");

        owner = insertUser();
        otherOwner = insertUser();
        admin = insertUser();

        List<UUID> regions = jdbcTemplate.queryForList(
                "select id from regions order by code limit 2", UUID.class);
        region = regions.get(0);
        otherRegion = regions.size() > 1 ? regions.get(1) : region;
        district = firstDistrict(region);
        otherDistrict = firstDistrict(otherRegion);
    }

    @Test
    void savesAndLoadsFullyMappedAggregate() {
        LivestockListing saved = listingRepository.save(
                LivestockListing.create(owner, details("Qoramol", LivestockType.CATTLE,
                        new BigDecimal("123.45"), region, district)));

        LivestockListing loaded = listingRepository.findById(saved.getId()).orElseThrow();

        assertThat(loaded.getOwnerUserId()).isEqualTo(owner);
        assertThat(loaded.getTitle()).isEqualTo("Qoramol");
        assertThat(loaded.getDescription()).isEqualTo("Tavsif");
        assertThat(loaded.getLivestockType()).isEqualTo(LivestockType.CATTLE);
        assertThat(loaded.getGender()).isEqualTo(LivestockGender.FEMALE);
        assertThat(loaded.getBreed()).isEqualTo("Holstein");
        assertThat(loaded.getAgeInMonths()).isEqualTo(24);
        assertThat(loaded.getWeightKg()).isEqualByComparingTo("120.50");
        assertThat(loaded.getQuantity()).isEqualTo(2);
        assertThat(loaded.getPrice()).isEqualByComparingTo("123.45");
        assertThat(loaded.getCurrency()).isEqualTo("UZS");
        assertThat(loaded.getRegionId()).isEqualTo(region);
        assertThat(loaded.getDistrictId()).isEqualTo(district);
        assertThat(loaded.getAddress()).isEqualTo("12 Navoi street");
        assertThat(loaded.getContactPhone()).isEqualTo("+998901234567");
        assertThat(loaded.getModerationStatus().name()).isEqualTo("PENDING");
        assertThat(loaded.getListingStatus()).isEqualTo(LivestockListingStatus.ACTIVE);
        assertThat(loaded.isOwnerBlocked()).isFalse();
        assertThat(loaded.getDeletedAt()).isNull();
        assertThat(loaded.getCreatedAt()).isNotNull();
        assertThat(loaded.getUpdatedAt()).isNotNull();
    }

    @Test
    void publicQueryRequiresApprovedActiveUnblockedAndNotDeleted() {
        LivestockListing pending = listingRepository.save(
                LivestockListing.create(owner, details("pending", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        LivestockListing approved = approvedListing("approved", LivestockType.CATTLE,
                new BigDecimal("20"), region, district);

        LivestockListing sold = approvedListing("sold", LivestockType.CATTLE,
                new BigDecimal("30"), region, district);
        sold.changeListingStatus(LivestockListingStatus.SOLD);
        listingRepository.save(sold);

        LivestockListing blocked = approvedListing("blocked", LivestockType.CATTLE,
                new BigDecimal("40"), region, district);
        blocked.markOwnerBlocked();
        listingRepository.save(blocked);

        LivestockListing deleted = approvedListing("deleted", LivestockType.CATTLE,
                new BigDecimal("50"), region, district);
        deleted.softDelete(NOW);
        listingRepository.save(deleted);

        LivestockListingPage page = listingRepository.findPublic(
                LivestockListingFilter.none(), 0, 20, LivestockSort.DEFAULT);

        assertThat(page.items()).extracting(LivestockListing::getId)
                .containsExactly(approved.getId())
                .doesNotContain(pending.getId(), sold.getId(), blocked.getId(), deleted.getId());
        assertThat(page.totalElements()).isEqualTo(1);
    }

    @Test
    void publicByIdRequiresApprovedActiveUnblockedAndNotDeleted() {
        LivestockListing pending = listingRepository.save(
                LivestockListing.create(owner, details("pending", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        LivestockListing approved = approvedListing("approved", LivestockType.CATTLE,
                new BigDecimal("20"), region, district);
        LivestockListing sold = approvedListing("sold", LivestockType.CATTLE,
                new BigDecimal("30"), region, district);
        sold.changeListingStatus(LivestockListingStatus.SOLD);
        listingRepository.save(sold);
        LivestockListing blocked = approvedListing("blocked", LivestockType.CATTLE,
                new BigDecimal("40"), region, district);
        blocked.markOwnerBlocked();
        listingRepository.save(blocked);
        LivestockListing deleted = approvedListing("deleted", LivestockType.CATTLE,
                new BigDecimal("50"), region, district);
        deleted.softDelete(NOW);
        listingRepository.save(deleted);

        assertThat(listingRepository.findPublicById(approved.getId()))
                .map(LivestockListing::getId).contains(approved.getId());
        assertThat(listingRepository.findPublicById(pending.getId())).isEmpty();
        assertThat(listingRepository.findPublicById(sold.getId())).isEmpty();
        assertThat(listingRepository.findPublicById(blocked.getId())).isEmpty();
        assertThat(listingRepository.findPublicById(deleted.getId())).isEmpty();
        assertThat(listingRepository.findPublicById(UUID.randomUUID())).isEmpty();
    }

    @Test
    void ownerQueryIsScopedToAuthenticatedOwnerAndExcludesSoftDeleted() {
        LivestockListing mine = listingRepository.save(
                LivestockListing.create(owner, details("mine", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        LivestockListing other = listingRepository.save(
                LivestockListing.create(otherOwner, details("other", LivestockType.SHEEP,
                        new BigDecimal("20"), region, district)));
        LivestockListing deletedMine = listingRepository.save(
                LivestockListing.create(owner, details("deleted", LivestockType.GOAT,
                        new BigDecimal("30"), region, district)));
        deletedMine.softDelete(NOW);
        listingRepository.save(deletedMine);

        assertThat(listingRepository.findActiveByOwner(owner, 0, 20).items())
                .extracting(LivestockListing::getId)
                .containsExactly(mine.getId());
        assertThat(listingRepository.findActiveByOwner(otherOwner, 0, 20).items())
                .extracting(LivestockListing::getId)
                .containsExactly(other.getId());
        assertThat(listingRepository.countActiveByOwner(owner)).isEqualTo(1);
    }

    @Test
    void publicFiltersPaginationAndSortingWork() {
        LivestockListing cattle100 = approvedListing("cattle-100", LivestockType.CATTLE,
                new BigDecimal("100"), region, district);
        LivestockListing sheep200 = approvedListing("sheep-200", LivestockType.SHEEP,
                new BigDecimal("200"), region, district);
        LivestockListing cattle50 = approvedListing("cattle-50", LivestockType.CATTLE,
                new BigDecimal("50"), otherRegion, otherDistrict);

        assertThat(publicIds(new LivestockListingFilter(
                null, LivestockType.CATTLE, null, null, null, null, null, null, null, null)))
                .containsExactlyInAnyOrder(cattle100.getId(), cattle50.getId());

        assertThat(publicIds(new LivestockListingFilter(
                null, null, null, null, null, null, new BigDecimal("75"), null, null, null)))
                .containsExactlyInAnyOrder(cattle100.getId(), sheep200.getId());

        assertThat(publicIds(new LivestockListingFilter(
                null, null, null, null, null, null, null, null, otherRegion, null)))
                .containsExactly(cattle50.getId());

        LivestockListingPage first = listingRepository.findPublic(
                LivestockListingFilter.none(), 0, 2, new LivestockSort("price", true));
        assertThat(first.items()).hasSize(2);
        assertThat(first.items().get(0).getPrice()).isEqualByComparingTo("50");
        assertThat(first.items().get(1).getPrice()).isEqualByComparingTo("100");
        assertThat(first.totalElements()).isEqualTo(3);

        LivestockListingPage second = listingRepository.findPublic(
                LivestockListingFilter.none(), 1, 2, new LivestockSort("price", true));
        assertThat(second.items()).hasSize(1);
        assertThat(second.items().get(0).getPrice()).isEqualByComparingTo("200");
    }

    @Test
    void moderationQueryFiltersStatusAndExcludesDeleted() {
        LivestockListing pending = listingRepository.save(
                LivestockListing.create(owner, details("pending", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        LivestockListing approved = approvedListing("approved", LivestockType.SHEEP,
                new BigDecimal("20"), region, district);
        LivestockListing rejected = listingRepository.save(
                LivestockListing.create(owner, details("rejected", LivestockType.GOAT,
                        new BigDecimal("30"), region, district)));
        rejected.reject(admin, "missing photo", NOW);
        listingRepository.save(rejected);

        LivestockListing deleted = listingRepository.save(
                LivestockListing.create(owner, details("deleted", LivestockType.HORSE,
                        new BigDecimal("40"), region, district)));
        deleted.softDelete(NOW);
        listingRepository.save(deleted);

        assertThat(listingRepository.findForModeration(
                com.vetconnect.livestock.domain.ApprovalStatus.PENDING, 0, 20).items())
                .extracting(LivestockListing::getId)
                .containsExactly(pending.getId());
        assertThat(listingRepository.findForModeration(null, 0, 20).totalElements()).isEqualTo(3);
        assertThat(listingRepository.findForModeration(null, 0, 20).items())
                .extracting(LivestockListing::getId)
                .doesNotContain(deleted.getId())
                .contains(approved.getId(), rejected.getId());
        assertThat(listingRepository.countPendingReview()).isEqualTo(1);
    }

    @Test
    void photoPersistenceKeepsOrderingPrimaryAndStorageKeys() {
        LivestockListing listing = listingRepository.save(
                LivestockListing.create(owner, details("photos", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));

        LivestockPhoto primary = photoRepository.save(photo(listing.getId(), "key-0", 0, true));
        photoRepository.save(photo(listing.getId(), "key-1", 1, false));
        photoRepository.save(photo(listing.getId(), "key-2", 2, false));

        List<LivestockPhoto> loaded = photoRepository.findByListingId(listing.getId());
        assertThat(loaded).extracting(LivestockPhoto::getDisplayOrder).containsExactly(0, 1, 2);
        assertThat(loaded.get(0).isPrimary()).isTrue();
        assertThat(primary.getId()).isEqualTo(loaded.get(0).getId());
        assertThat(photoRepository.countByListingId(listing.getId())).isEqualTo(3);
    }

    @Test
    @Transactional
    void photoRepositoryDeletesAllRowsForListing() {
        LivestockListing listing = listingRepository.save(
                LivestockListing.create(owner, details("delete-photos", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        photoRepository.save(photo(listing.getId(), "delete-key-0", 0, true));
        photoRepository.save(photo(listing.getId(), "delete-key-1", 1, false));

        photoRepository.deleteByListingId(listing.getId());

        assertThat(photoRepository.countByListingId(listing.getId())).isZero();
    }

    @Test
    void databaseCascadeRemovesPhotosWhenListingIsHardDeleted() {
        LivestockListing listing = listingRepository.save(
                LivestockListing.create(owner, details("cascade", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        insertPhotoRow(listing.getId(), "cascade-key", 0, false);

        jdbcTemplate.update("delete from livestock_listings where id = ?", listing.getId());

        assertThat(jdbcTemplate.queryForObject(
                "select count(*) from livestock_listing_photos where listing_id = ?",
                Integer.class, listing.getId())).isZero();
    }

    @Test
    void databaseEnforcesUniqueStorageKeyOrderingAndSinglePrimary() {
        LivestockListing listing = listingRepository.save(
                LivestockListing.create(owner, details("invariants", LivestockType.CATTLE,
                        new BigDecimal("10"), region, district)));
        insertPhotoRow(listing.getId(), "unique-key", 0, false);

        assertThatThrownBy(() -> insertPhotoRow(listing.getId(), "unique-key", 1, false))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertPhotoRow(listing.getId(), "other-key", 0, false))
                .isInstanceOf(DataIntegrityViolationException.class);

        insertPhotoRow(listing.getId(), "primary-key", 1, true);
        assertThatThrownBy(() -> insertPhotoRow(listing.getId(), "primary-key-2", 2, true))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private List<UUID> publicIds(LivestockListingFilter filter) {
        return listingRepository.findPublic(filter, 0, 20, LivestockSort.DEFAULT).items()
                .stream().map(LivestockListing::getId).toList();
    }

    private LivestockListing approvedListing(
            String title,
            LivestockType type,
            BigDecimal price,
            UUID regionId,
            UUID districtId
    ) {
        LivestockListing listing = listingRepository.save(
                LivestockListing.create(owner, details(title, type, price, regionId, districtId)));
        listing.approve(admin, NOW);
        return listingRepository.save(listing);
    }

    private static LivestockListingDetails details(
            String title,
            LivestockType type,
            BigDecimal price,
            UUID regionId,
            UUID districtId
    ) {
        return new LivestockListingDetails(
                title, "Tavsif", type, "Holstein", LivestockGender.FEMALE, 24,
                new BigDecimal("120.50"), 2, price, "UZS", regionId, districtId,
                "12 Navoi street", "+998901234567");
    }

    private static LivestockPhoto photo(UUID listingId, String key, int order, boolean primary) {
        return new LivestockPhoto(
                UUID.randomUUID(), listingId, key, "image/jpeg", 128, order, primary, NOW);
    }

    private void insertPhotoRow(UUID listingId, String key, int order, boolean primary) {
        jdbcTemplate.update(
                """
                insert into livestock_listing_photos
                    (id, listing_id, storage_key, content_type, size_bytes, display_order, is_primary)
                values (?, ?, ?, 'image/jpeg', 128, ?, ?)
                """,
                UUID.randomUUID(), listingId, key, order, primary);
    }

    private UUID insertUser() {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                "insert into users (id, phone_number, password_hash, first_name, last_name) values (?, ?, ?, ?, ?)",
                id, "+99890" + id.toString().substring(0, 7), "hash", "Test", "User");
        return id;
    }

    private UUID firstDistrict(UUID regionId) {
        return jdbcTemplate.queryForObject(
                "select id from districts where region_id = ? order by code limit 1",
                UUID.class, regionId);
    }
}
