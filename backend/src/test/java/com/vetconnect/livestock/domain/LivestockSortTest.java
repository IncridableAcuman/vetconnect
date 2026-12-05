package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class LivestockSortTest {

    @Test
    void defaultIsNewestFirst() {
        assertThat(LivestockSort.DEFAULT.field()).isEqualTo("createdAt");
        assertThat(LivestockSort.DEFAULT.ascending()).isFalse();
    }

    @Test
    void parsesWhitelistedFieldAndDirection() {
        assertThat(LivestockSort.parse("price,asc")).isEqualTo(new LivestockSort("price", true));
        assertThat(LivestockSort.parse("title,desc")).isEqualTo(new LivestockSort("title", false));
        assertThat(LivestockSort.parse("ageInMonths")).isEqualTo(new LivestockSort("ageInMonths", true));
    }

    @Test
    void unknownOrBlankSortFallsBackToDefault() {
        assertThat(LivestockSort.parse(null)).isEqualTo(LivestockSort.DEFAULT);
        assertThat(LivestockSort.parse(" ")).isEqualTo(LivestockSort.DEFAULT);
        assertThat(LivestockSort.parse("unknown,asc")).isEqualTo(LivestockSort.DEFAULT);
    }

    @Test
    void constructorRejectsUnsortableFieldByFallingBack() {
        LivestockSort sort = new LivestockSort("ownerUserId", true);
        assertThat(sort.field()).isEqualTo(LivestockSort.DEFAULT.field());
        assertThat(sort.ascending()).isTrue();
    }
}
