package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Liquibase `007` on PostgreSQL 16: additive `livestock_listings` +
 * `livestock_listing_photos` with CHECKs, FKs, indexes, soft delete, rollback.
 */
class LivestockMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void livestockListingsTableExistsWithRequiredColumns() {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name='livestock_listings' AND column_name IN
                ('id','owner_user_id','title','description','livestock_type','breed','gender','age_in_months',
                 'weight_kg','quantity','price','currency','region_id','district_id','address','contact_phone',
                 'moderation_status','listing_status','rejection_reason','reviewed_by','reviewed_at',
                 'is_owner_blocked','created_at','updated_at','deleted_at')
                """, Integer.class);
        assertThat(count).isEqualTo(25);
    }

    @Test
    void checkConstraintsExist() {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint WHERE conname IN
                ('ck_livestock_listings_type','ck_livestock_listings_gender','ck_livestock_listings_age',
                 'ck_livestock_listings_weight','ck_livestock_listings_quantity','ck_livestock_listings_price',
                 'ck_livestock_listings_currency','ck_livestock_listings_moderation','ck_livestock_listings_listing_status')
                """, Integer.class);
        assertThat(count).isEqualTo(9);
    }

    @Test
    void foreignKeysReferenceUsersRegionsDistricts() {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE table_name='livestock_listings' AND constraint_type='FOREIGN KEY' AND constraint_name IN
                ('fk_livestock_listings_owner_user_id','fk_livestock_listings_region_id',
                 'fk_livestock_listings_district_id','fk_livestock_listings_reviewed_by')
                """, Integer.class);
        assertThat(count).isEqualTo(4);
    }

    @Test
    void searchOwnerModerationIndexesExistAndNoUniqueOwner() {
        Integer indexes = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes WHERE tablename='livestock_listings' AND indexname IN
                ('idx_livestock_public_search','idx_livestock_public_name','idx_livestock_public_price',
                 'idx_livestock_owner_user_id','idx_livestock_moderation_pending','idx_livestock_moderation_status')
                """, Integer.class);
        assertThat(indexes).isEqualTo(6);
        Integer uniqueOwner = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes WHERE tablename='livestock_listings'
                  AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%owner_user_id%'
                """, Integer.class);
        assertThat(uniqueOwner).isZero();
    }

    @Test
    void photosTableExistsWithConstraints() {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_name='livestock_listing_photos'", Integer.class);
        assertThat(count).isGreaterThanOrEqualTo(8);
        Integer checks = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_constraint WHERE conname LIKE 'ck_livestock_listing_photos%'", Integer.class);
        assertThat(checks).isEqualTo(3);
        Integer onePrimary = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname='uq_livestock_listing_photos_one_primary'", Integer.class);
        assertThat(onePrimary).isEqualTo(1);
    }

    @Test
    void photoUniquenessAndPublicTypeIndexAreEnforced() {
        Integer storageKeyUnique = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint
                WHERE conname='uq_livestock_listing_photos_storage_key' AND contype='u'
                """, Integer.class);
        assertThat(storageKeyUnique).isEqualTo(1);

        Integer orderUnique = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint
                WHERE conname='uq_livestock_listing_photos_listing_order'
                  AND contype='u' AND condeferrable AND condeferred
                """, Integer.class);
        assertThat(orderUnique).isEqualTo(1);

        Integer typeIndex = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname='idx_livestock_public_type'",
                Integer.class);
        assertThat(typeIndex).isEqualTo(1);

        // The deferrable unique constraint's index replaces the old non-unique one.
        Integer oldOrderIndex = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname='idx_livestock_listing_photos_listing_order'",
                Integer.class);
        assertThat(oldOrderIndex).isZero();
    }

    @Test
    void moderationDefaultsPendingAndListingActive() {
        String mod = jdbcTemplate.queryForObject(
                "SELECT column_default FROM information_schema.columns WHERE table_name='livestock_listings' AND column_name='moderation_status'", String.class);
        String listing = jdbcTemplate.queryForObject(
                "SELECT column_default FROM information_schema.columns WHERE table_name='livestock_listings' AND column_name='listing_status'", String.class);
        assertThat(mod).contains("PENDING");
        assertThat(listing).contains("ACTIVE");
    }
}
