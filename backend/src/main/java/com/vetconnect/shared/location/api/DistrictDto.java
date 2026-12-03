package com.vetconnect.shared.location.api;

import java.util.UUID;

public record DistrictDto(
        UUID id,
        UUID regionId,
        String code,
        String nameUz,
        String nameRu
) {
}
