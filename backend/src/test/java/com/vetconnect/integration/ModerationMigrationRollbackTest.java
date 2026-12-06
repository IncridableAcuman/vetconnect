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
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Executes Liquibase `008` up, then rolls back exactly one changeSet, then
 * re-applies it on a disposable PostgreSQL 16 container (never the shared test DB).
 */
@Testcontainers
class ModerationMigrationRollbackTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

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

            liquibase.rollback(1, (String) null);
            assertThat(tableExists(connection, "moderation_actions")).isFalse();
            assertThat(functionExists(connection, "prevent_moderation_action_mutation")).isFalse();
            // Earlier migrations are untouched by the rollback.
            assertThat(tableExists(connection, "livestock_listings")).isTrue();
            assertThat(tableExists(connection, "users")).isTrue();

            liquibase.update(new Contexts());
            assertThat(tableExists(connection, "moderation_actions")).isTrue();
            assertThat(functionExists(connection, "prevent_moderation_action_mutation")).isTrue();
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
