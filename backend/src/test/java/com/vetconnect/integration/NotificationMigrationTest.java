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
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Verifies the notifications migration on a disposable PostgreSQL 16
 * container: schema shape, indexes, foreign-key delete policy, explicit
 * rollback and re-apply.
 */
@Testcontainers
class NotificationMigrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    @Test
    void notificationsMigrationAppliesRollsBackAndReapplies() throws Exception {
        try (Connection connection = DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())) {
            Database database = DatabaseFactory.getInstance()
                    .findCorrectDatabaseImplementation(new JdbcConnection(connection));
            Liquibase liquibase = new Liquibase(
                    "db/changelog/db.changelog-master.yaml",
                    new ClassLoaderResourceAccessor(),
                    database);

            liquibase.update(new Contexts());

            assertThat(columnType(connection, "recipient_user_id")).isEqualTo("uuid");
            assertThat(columnExists(connection, "dedupe_key")).isTrue();
            assertThat(indexes(connection)).contains(
                    "idx_notifications_recipient_created",
                    "idx_notifications_recipient_read_created",
                    "uq_notifications_recipient_dedupe");
            assertThat(foreignKeyDeleteRule(connection)).isEqualTo("c");

            // Last two changesets are 012 (notifications) and 013 (provider lifecycle).
            liquibase.rollback(2, (String) null);
            assertThat(tableExists(connection, "notifications")).isFalse();

            liquibase.update(new Contexts());
            assertThat(tableExists(connection, "notifications")).isTrue();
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

    private static boolean columnExists(Connection connection, String column) throws Exception {
        return columnType(connection, column) != null;
    }

    private static String columnType(Connection connection, String column) throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT data_type FROM information_schema.columns "
                        + "WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = ?")) {
            statement.setString(1, column);
            try (var result = statement.executeQuery()) {
                return result.next() ? result.getString(1) : null;
            }
        }
    }

    private static java.util.List<String> indexes(Connection connection) throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'notifications'");
             var result = statement.executeQuery()) {
            java.util.List<String> names = new java.util.ArrayList<>();
            while (result.next()) {
                names.add(result.getString(1));
            }
            return names;
        }
    }

    /** PostgreSQL confdeltype: c = CASCADE, n = SET NULL, r = RESTRICT. */
    private static String foreignKeyDeleteRule(Connection connection) throws Exception {
        try (var statement = connection.prepareStatement(
                "SELECT confdeltype FROM pg_constraint WHERE conname = 'fk_notifications_user'");
             var result = statement.executeQuery()) {
            return result.next() ? result.getString(1) : null;
        }
    }
}
