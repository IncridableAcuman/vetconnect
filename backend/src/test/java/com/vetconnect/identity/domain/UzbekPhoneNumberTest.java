package com.vetconnect.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class UzbekPhoneNumberTest {

    @ParameterizedTest
    @ValueSource(strings = {
            "+998901234567",
            "+998 90 123 45 67",
            "998901234567",
            "901234567",
            "8 90 123 45 67",
            "+998(90)123-45-67",
            "00998901234567"
    })
    void normalizesAcceptedUzbekFormats(String raw) {
        assertThat(UzbekPhoneNumber.of(raw).value()).isEqualTo("+998901234567");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "",
            "   ",
            "abc",
            "+99890123",
            "+123456789012",
            "99890123456",
            "12345"
    })
    void rejectsInvalidPhoneNumbers(String raw) {
        assertThatThrownBy(() -> UzbekPhoneNumber.of(raw))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("VALIDATION_ERROR");
    }

    @Test
    void rejectsNull() {
        assertThatThrownBy(() -> UzbekPhoneNumber.of(null))
                .isInstanceOf(BusinessException.class);
    }
}
