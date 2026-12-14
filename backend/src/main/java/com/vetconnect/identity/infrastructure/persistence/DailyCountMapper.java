package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.DailyCount;
import java.sql.Date;
import java.time.LocalDate;

/**
 * Maps the {@code [day, count]} tuples returned by native grouping queries.
 * Kept tolerant of the JDBC driver returning either a SQL date or a string.
 */
final class DailyCountMapper {

    private DailyCountMapper() {
    }

    static DailyCount toDailyCount(Object[] row) {
        return new DailyCount(toLocalDate(row[0]), ((Number) row[1]).longValue());
    }

    private static LocalDate toLocalDate(Object value) {
        if (value instanceof LocalDate localDate) {
            return localDate;
        }
        if (value instanceof Date date) {
            return date.toLocalDate();
        }
        return LocalDate.parse(value.toString());
    }
}
