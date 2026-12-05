package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LivestockListingDetailsTest {

    private static final UUID REGION = UUID.randomUUID();
    private static final UUID DISTRICT = UUID.randomUUID();

    @Test
    void trimsTextAndNormalizesBlankOptionals() {
        LivestockListingDetails details = details("  Title  ", "  Desc  ", "  ", "  ", "  +998901234567  ");

        assertThat(details.title()).isEqualTo("Title");
        assertThat(details.description()).isEqualTo("Desc");
        assertThat(details.breed()).isNull();
        assertThat(details.address()).isNull();
        assertThat(details.contactPhone()).isEqualTo("+998901234567");
    }

    @Test
    void requiredTextFieldsCannotBeBlank() {
        assertThatThrownBy(() -> details(" ", "d", null, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> details("t", " ", null, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> details("t", "d", null, null, " ")).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsOverlongTextFields() {
        assertThatThrownBy(() -> details("t".repeat(161), "d", null, null, "p"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> details("t", "d", "b".repeat(101), null, "p"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> details("t", "d", null, "a".repeat(256), "p"))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> details("t", "d", null, null, "p".repeat(33)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void acceptsMaximumLengthTextFields() {
        LivestockListingDetails details = details(
                "t".repeat(160), "d", "b".repeat(100), "a".repeat(255), "p".repeat(32));

        assertThat(details.title()).hasSize(160);
        assertThat(details.breed()).hasSize(100);
        assertThat(details.address()).hasSize(255);
        assertThat(details.contactPhone()).hasSize(32);
    }

    @Test
    void rejectsInvalidTypeGenderAgeWeightQuantityPrice() {
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", null, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, null, null, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, -1, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, 601, null, 1, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, BigDecimal.valueOf(-1),
                1, BigDecimal.ONE, "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 0, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 10001, BigDecimal.ONE,
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.valueOf(-1),
                "UZS", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsUnsupportedCurrency() {
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "USD", REGION, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
    }

    @Test
    void rejectsMissingLocationIdentifiers() {
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "UZS", null, DISTRICT, null, "p")).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1, BigDecimal.ONE,
                "UZS", REGION, null, null, "p")).isInstanceOf(BusinessException.class);
    }

    @Test
    void normalizesCurrencyAndPriceScale() {
        LivestockListingDetails details = new LivestockListingDetails(
                "t", "d", LivestockType.CATTLE, null, LivestockGender.MALE, null, null, 1,
                new BigDecimal("1000.5"), "uzs", REGION, DISTRICT, null, "p");

        assertThat(details.currency()).isEqualTo(LivestockListingDetails.CURRENCY_UZS);
        assertThat(details.price()).isEqualByComparingTo("1000.50");
        assertThat(details.price().scale()).isEqualTo(2);
    }

    private static LivestockListingDetails details(
            String title,
            String description,
            String breed,
            String address,
            String contactPhone
    ) {
        return new LivestockListingDetails(
                title, description, LivestockType.CATTLE, breed, LivestockGender.FEMALE,
                24, new BigDecimal("120.50"), 2, new BigDecimal("1000000"), "UZS",
                REGION, DISTRICT, address, contactPhone);
    }
}
