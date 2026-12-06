package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Liquibase `008` on PostgreSQL 16: append-only `moderation_actions` with
 * constraints, indexes, trigger and RESTRICT moderator FK.
 */
class ModerationMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void moderationActionsTableExistsWithRequiredColumnsOnly() {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name='moderation_actions' AND column_name IN
                ('id','moderator_id','target_id','target_type','action_type','reason','metadata','created_at')
                """, Integer.class);
        assertThat(count).isEqualTo(8);

        Integer updatedAt = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_name='moderation_actions' AND column_name='updated_at'",
                Integer.class);
        assertThat(updatedAt).isZero();
    }

    @Test
    void metadataIsJsonb() {
        String type = jdbcTemplate.queryForObject(
                "SELECT data_type FROM information_schema.columns WHERE table_name='moderation_actions' AND column_name='metadata'",
                String.class);
        assertThat(type).isEqualTo("jsonb");
    }

    @Test
    void checkConstraintsExist() {
        Integer count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_constraint WHERE conname IN
                ('ck_moderation_actions_target_type','ck_moderation_actions_action_type',
                 'ck_moderation_actions_reason','ck_moderation_actions_metadata')
                """, Integer.class);
        assertThat(count).isEqualTo(4);

        String targetTypeCheck = jdbcTemplate.queryForObject(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname='ck_moderation_actions_target_type'",
                String.class);
        assertThat(targetTypeCheck)
                .contains("PROVIDER_APPLICATION")
                .contains("VETERINARIAN_PROFILE")
                .contains("PHARMACY_PROFILE")
                .contains("LIVESTOCK_LISTING")
                .contains("USER");
    }

    @Test
    void requiredIndexesExist() {
        Integer indexes = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM pg_indexes WHERE tablename='moderation_actions' AND indexname IN
                ('idx_moderation_actions_target','idx_moderation_actions_moderator',
                 'idx_moderation_actions_created_at')
                """, Integer.class);
        assertThat(indexes).isEqualTo(3);
    }

    @Test
    void appendOnlyTriggerAndFunctionExist() {
        Integer trigger = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_trigger WHERE tgname='trg_moderation_actions_append_only' AND NOT tgisinternal",
                Integer.class);
        assertThat(trigger).isEqualTo(1);
        Integer function = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_proc WHERE proname='prevent_moderation_action_mutation'",
                Integer.class);
        assertThat(function).isEqualTo(1);
    }

    @Test
    void moderatorForeignKeyIsRestrictAndTargetHasNoForeignKey() {
        String deleteRule = jdbcTemplate.queryForObject(
                "SELECT confdeltype FROM pg_constraint WHERE conname='fk_moderation_actions_moderator_id'",
                String.class);
        // 'r' = RESTRICT (PostgreSQL stores ON DELETE RESTRICT as 'r').
        assertThat(deleteRule).isEqualTo("r");

        Integer foreignKeys = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_constraint WHERE conrelid='moderation_actions'::regclass AND contype='f'",
                Integer.class);
        assertThat(foreignKeys).isEqualTo(1);
    }
}
