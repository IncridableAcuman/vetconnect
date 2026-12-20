package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import liquibase.Contexts;
import liquibase.Liquibase;
import liquibase.database.Database;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import liquibase.resource.ClassLoaderResourceAccessor;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Executes the full changelog, then rolls back 008 and every changeSet applied
 * after it, then re-applies them on a disposable PostgreSQL 16 container
 * (never the shared test DB). The rollback count is derived from
 * {@code DATABASECHANGELOG} so adding new migrations does not silently change
 * which changeSets this test rolls back.
 */
@Testcontainers
class ModerationMigrationRollbackTest {

    @Container
    static final PostgreSQLContainer POSTGRES =
            new PostgreSQLContainer("postgres:16-alpine");

    @Test
    void migrationAppliesRollsBackAndReapplies() throws Exception {
        try (Connection connection = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())) {
            Database database = DatabaseFactory.getInstance()
                    .findCorrectDatabaseImplementation(new JdbcConnection(connection));
            Liquibase liquibase = new Liquibase(
                    "db/changelog/db.changelog-master.yaml",
                    new ClassLoaderResourceAccessor(),
                    database);

            liquibase.update(new Contexts());
            assertThat(tableExists(connection, "moderation_actions")).isTrue();
            assertThat(tableExists(connection, "users")).isTrue();

            int changesetsAfter008 = countChangesetsAfter(
                    connection, "008-create-moderation-actions-table");
            liquibase.rollback(changesetsAfter008 + 1, (String) null);
            assertThat(tableExists(connection, "moderation_actions")).isFalse();
            assertThat(functionExists(connection, "prevent_moderation_action_mutation")).isFalse();
            // 009 rolls back cleanly too (no leftover column or throttle table).
            assertThat(tableExists(connection, "login_throttles")).isFalse();
            assertThat(columnExists(connection, "refresh_tokens", "family_expires_at")).isFalse();
            // Earlier migrations are untouched by the rollback.
            assertThat(tableExists(connection, "livestock_listings")).isTrue();
            assertThat(tableExists(connection, "users")).isTrue();

            liquibase.update(new Contexts());
            assertThat(tableExists(connection, "moderation_actions")).isTrue();
            assertThat(functionExists(connection, "prevent_moderation_action_mutation")).isTrue();
            assertThat(tableExists(connection, "login_throttles")).isTrue();
            assertThat(columnExists(connection, "refresh_tokens", "family_expires_at")).isTrue();
        }
    }

    private static int countChangesetsAfter(Connection connection, String changeSetId)
            throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT count(*) FROM databasechangelog WHERE orderexecuted > "
                        + "(SELECT max(orderexecuted) FROM databasechangelog WHERE id = ?)")) {
            statement.setString(1, changeSetId);
            try (var result = statement.executeQuery()) {
                result.next();
                return result.getInt(1);
            }
        }
    }

    private static boolean tableExists(Connection connection, String table) throws Exception {
        try (var statement = connection.prepareStatement("SELECT to_regclass(?)")) {
            statement.setString(1, "public." + table);
            try (var result = statement.executeQuery()) {
                result.next();
                return result.getString(1) != null;
            }
        }
    }

    private static boolean columnExists(Connection connection, String table, String column)
            throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT count(*) FROM information_schema.columns "
                        + "WHERE table_schema = 'public' AND table_name = ? AND column_name = ?")) {
            statement.setString(1, table);
            statement.setString(2, column);
            try (var result = statement.executeQuery()) {
                result.next();
                return result.getInt(1) > 0;
            }
        }
    }

    private static boolean functionExists(Connection connection, String function) throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT count(*) FROM pg_proc WHERE proname = ?")) {
            statement.setString(1, function);
            try (var result = statement.executeQuery()) {
                result.next();
                return result.getInt(1) > 0;
            }
        }
    }
}
