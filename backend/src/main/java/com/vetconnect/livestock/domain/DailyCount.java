package com.vetconnect.livestock.domain;

import java.time.LocalDate;

/** One UTC calendar day and the number of rows created on it. */
public record DailyCount(LocalDate date, long count) {
}
