package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Liquibase integration: the additive M03 changeSet applies cleanly on top of
 * M01/M02 and creates the documented constraints and indexes.
 */
class VeterinaryMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void veterinarianProfilesTableExistsWithAuditAndSoftDeleteColumns() {
        Integer columnCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name = 'veterinarian_profiles'
                  AND column_name IN ('id','user_id','first_name','last_name','professional_title',
                                      'specialization','experience_years','education','description','phone',
                                      'region_id','district_id','address','approval_status','rejection_reason',
                                      'reviewed_by','reviewed_at','is_owner_blocked','created_at','updated_at','deleted_at')
                """,
                Integer.class
        );
        assertThat(columnCount).isEqualTo(21);
    }

    @Test
    void approvalStatusCheckConstraintExists() {
        String constraint = jdbcTemplate.queryForObject(
                """
                SELECT pg_get_constraintdef(oid) FROM pg_constraint
                WHERE conname = 'ck_veterinarian_profiles_approval_status'
                """,
                String.class
        );
        assertThat(constraint).contains("PENDING", "APPROVED", "REJECTED");
    }

    @Test
    void experienceValidationCheckConstraintExists() {
        String constraint = jdbcTemplate.queryForObject(
                """
                SELECT pg_get_constraintdef(oid) FROM pg_constraint
                WHERE conname = 'ck_veterinarian_profiles_experience_years'
                """,
                String.class
        );
        assertThat(constraint).contains("experience_years");
    }

    @Test
    void foreignKeysReferenceExistingUsersRegionsAndDistricts() {
        Integer fkCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                WHERE t.relname = 'veterinarian_profiles' AND c.contype = 'f'
                  AND c.conname IN ('fk_veterinarian_profiles_user_id',
                                    'fk_veterinarian_profiles_region_id',
                                    'fk_veterinarian_profiles_district_id',
                                    'fk_veterinarian_profiles_reviewed_by')
                """,
                Integer.class
        );
        assertThat(fkCount).isEqualTo(4);
    }

    @Test
    void uniqueActiveProviderConstraintExists() {
        Integer idxCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes
                WHERE tablename = 'veterinarian_profiles'
                  AND indexname = 'uq_veterinarian_profiles_active_user'
                """,
                Integer.class
        );
        assertThat(idxCount).isEqualTo(1);
    }

    @Test
    void publicDirectoryIndexesExist() {
        Integer idxCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes
                WHERE tablename = 'veterinarian_profiles'
                  AND indexname IN ('idx_vet_public_search','idx_vet_public_experience','idx_vet_public_name',
                                    'idx_vet_moderation_pending','idx_vet_moderation_status','idx_vet_user_id')
                """,
                Integer.class
        );
        assertThat(idxCount).isEqualTo(6);
    }

    @Test
    void m03ChangeSetIsRecordedAndM01M02Unchanged() {
        Integer applied = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM databasechangelog WHERE id = '005-create-veterinarian-profiles-table'",
                Integer.class
        );
        assertThat(applied).isEqualTo(1);

        // Existing M01/M02 changeSets remain applied.
        Integer m02 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM databasechangelog WHERE id LIKE '004-%'",
                Integer.class
        );
        assertThat(m02).isGreaterThanOrEqualTo(1);
    }

    @Test
    void databaseRejectsInvalidApprovalStatusAndExperience() {
        UUID userId = seedUser();
        UUID regionId = jdbcTemplate.queryForObject("SELECT id FROM regions LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject("SELECT id FROM districts LIMIT 1", UUID.class);

        String insert = """
                INSERT INTO veterinarian_profiles
                    (id, user_id, first_name, last_name, professional_title, specialization,
                     experience_years, phone, region_id, district_id, address, approval_status)
                VALUES (?, ?, 'Sardor', 'Rahimov', 'Dr. vet. med.', 'Cattle', ?, '+998901234567', ?, ?, '12 Navoi street', ?)
                """;

        // invalid approval status
        assertThatThrownBy(() -> jdbcTemplate.update(
                insert, UUID.randomUUID(), userId, 5, regionId, districtId, "SUPER_APPROVED"))
                .isInstanceOf(DataIntegrityViolationException.class);

        // negative experience
        assertThatThrownBy(() -> jdbcTemplate.update(
                insert, UUID.randomUUID(), userId, -1, regionId, districtId, "PENDING"))
                .isInstanceOf(DataIntegrityViolationException.class);

        // experience above 80
        assertThatThrownBy(() -> jdbcTemplate.update(
                insert, UUID.randomUUID(), userId, 81, regionId, districtId, "PENDING"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void databaseRejectsDuplicateActiveProviderButAllowsAfterSoftDelete() {
        UUID userId = seedUser();
        UUID regionId = jdbcTemplate.queryForObject("SELECT id FROM regions LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject("SELECT id FROM districts LIMIT 1", UUID.class);
        String insert = """
                INSERT INTO veterinarian_profiles
                    (id, user_id, first_name, last_name, professional_title, specialization,
                     experience_years, phone, region_id, district_id, address, approval_status, deleted_at)
                VALUES (?, ?, 'Sardor', 'Rahimov', 'Dr. vet. med.', 'Cattle', 5, '+998901234567', ?, ?, '12 Navoi street', 'PENDING', ?)
                """;

        UUID first = UUID.randomUUID();
        jdbcTemplate.update(insert, first, userId, regionId, districtId, null);

        // duplicate active profile rejected
        assertThatThrownBy(() -> jdbcTemplate.update(
                insert, UUID.randomUUID(), userId, regionId, districtId, null))
                .isInstanceOf(DataIntegrityViolationException.class);

        // soft-delete frees the constraint
        jdbcTemplate.update(
                "UPDATE veterinarian_profiles SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", first);
        jdbcTemplate.update(insert, UUID.randomUUID(), userId, regionId, districtId, null);
    }

    private UUID seedUser() {
        UUID userId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, password_hash, first_name, last_name, account_status)
                VALUES (?, ?, 'x', 'Test', 'User', 'ACTIVE')
                """,
                userId, "+99890" + (int) (Math.random() * 9_000_000 + 1_000_000)
        );
        return userId;
    }
}
