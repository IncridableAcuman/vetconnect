package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LivestockListingFilterTest {

    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();

    @Test
    void noneHasNoCriteria() {
        LivestockListingFilter filter = LivestockListingFilter.none();

        assertThat(filter.name()).isNull();
        assertThat(filter.livestockType()).isNull();
        assertThat(filter.breed()).isNull();
        assertThat(filter.gender()).isNull();
        assertThat(filter.minAgeMonths()).isNull();
        assertThat(filter.maxAgeMonths()).isNull();
        assertThat(filter.minPrice()).isNull();
        assertThat(filter.maxPrice()).isNull();
        assertThat(filter.regionId()).isNull();
        assertThat(filter.districtId()).isNull();
    }

    @Test
    void trimsTextAndNormalizesBlankValues() {
        LivestockListingFilter filter = new LivestockListingFilter(
                "  qoramol  ", LivestockType.CATTLE, "  ", null, null, null, null, null, REGION, DISTRICT);

        assertThat(filter.name()).isEqualTo("qoramol");
        assertThat(filter.breed()).isNull();
    }

    @Test
    void acceptsValidRanges() {
        LivestockListingFilter filter = new LivestockListingFilter(
                null, LivestockType.SHEEP, "Karakul", LivestockGender.FEMALE,
                1, 24, BigDecimal.ZERO, new BigDecimal("1000000"), REGION, DISTRICT);

        assertThat(filter.minAgeMonths()).isEqualTo(1);
        assertThat(filter.maxAgeMonths()).isEqualTo(24);
        assertThat(filter.minPrice()).isEqualByComparingTo("0");
        assertThat(filter.maxPrice()).isEqualByComparingTo("1000000");
    }

    @Test
    void rejectsNegativeAgeBounds() {
        assertThatThrownBy(() -> filter(-1, null, null, null)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> filter(null, -1, null, null)).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsInvertedAgeRange() {
        assertThatThrownBy(() -> filter(24, 12, null, null)).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsNegativePriceBounds() {
        assertThatThrownBy(() -> filter(null, null, BigDecimal.valueOf(-1), null))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> filter(null, null, null, BigDecimal.valueOf(-1)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsInvertedPriceRange() {
        assertThatThrownBy(() -> filter(null, null, new BigDecimal("10"), new BigDecimal("5")))
                .isInstanceOf(BusinessException.class);
    }

    private static LivestockListingFilter filter(
            Integer minAge,
            Integer maxAge,
            BigDecimal minPrice,
            BigDecimal maxPrice
    ) {
        return new LivestockListingFilter(
                null, null, null, null, minAge, maxAge, minPrice, maxPrice, null, null);
    }
}
