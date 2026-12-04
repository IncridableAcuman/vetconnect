package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Liquibase integration: the additive M04 changeSet applies cleanly on top of
 * M01/M02/M03 and creates the documented constraints and indexes. Multiple active
 * branches per provider are allowed (no unique constraint on the owner).
 */
class PharmacyMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void pharmacyBranchesTableExistsWithAuditAndSoftDeleteColumns() {
        Integer columnCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name = 'pharmacy_branches'
                  AND column_name IN ('id','provider_user_id','name','description','phone',
                                      'region_id','district_id','address','working_hours',
                                      'approval_status','rejection_reason','reviewed_by',
                                      'reviewed_at','is_owner_blocked','created_at',
                                      'updated_at','deleted_at')
                """,
                Integer.class
        );
        assertThat(columnCount).isEqualTo(17);
    }

    @Test
    void approvalStatusCheckConstraintExists() {
        String constraint = jdbcTemplate.queryForObject(
                """
                SELECT pg_get_constraintdef(oid) FROM pg_constraint
                WHERE conname = 'ck_pharmacy_branches_approval_status'
                """,
                String.class
        );
        assertThat(constraint).contains("PENDING", "APPROVED", "REJECTED");
    }

    @Test
    void foreignKeysReferenceUsersRegionsAndDistricts() {
        Integer foreignKeyCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE table_name = 'pharmacy_branches'
                  AND constraint_type = 'FOREIGN KEY'
                  AND constraint_name IN (
                    'fk_pharmacy_branches_provider_user_id',
                    'fk_pharmacy_branches_region_id',
                    'fk_pharmacy_branches_district_id',
                    'fk_pharmacy_branches_reviewed_by')
                """,
                Integer.class
        );
        assertThat(foreignKeyCount).isEqualTo(4);
    }

    @Test
    void providerOwnerIndexIsNotUniqueSoMultipleBranchesAreAllowed() {
        Boolean unique = jdbcTemplate.queryForObject(
                """
                SELECT ix.indisunique
                FROM pg_index ix
                JOIN pg_class c ON c.oid = ix.indexrelid
                WHERE c.relname = 'idx_pharmacy_provider_user_id'
                """,
                Boolean.class
        );
        assertThat(unique).isFalse();

        Integer uniqueConstraintsOnOwner = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint con
                JOIN pg_class rel ON rel.oid = con.conrelid
                JOIN pg_class idx ON idx.oid = con.conindid
                WHERE rel.relname = 'pharmacy_branches'
                  AND con.contype = 'u'
                  AND pg_get_indexdef(idx.oid) LIKE '%(provider_user_id)%'
                """,
                Integer.class
        );
        assertThat(uniqueConstraintsOnOwner).isZero();
    }

    @Test
    void expectedIndexesExist() {
        Integer indexCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes
                WHERE tablename = 'pharmacy_branches'
                  AND indexname IN (
                    'idx_pharmacy_public_search',
                    'idx_pharmacy_public_name',
                    'idx_pharmacy_moderation_pending',
                    'idx_pharmacy_moderation_status',
                    'idx_pharmacy_provider_user_id')
                """,
                Integer.class
        );
        assertThat(indexCount).isEqualTo(5);
    }

    @Test
    void approvalStatusDefaultsToPending() {
        String defaultStatus = jdbcTemplate.queryForObject(
                """
                SELECT column_default FROM information_schema.columns
                WHERE table_name = 'pharmacy_branches' AND column_name = 'approval_status'
                """,
                String.class
        );
        assertThat(defaultStatus).contains("PENDING");
    }
}
