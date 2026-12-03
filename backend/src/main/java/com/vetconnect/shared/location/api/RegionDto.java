package com.vetconnect.shared.location.api;

import java.util.UUID;

public record RegionDto(
        UUID id,
        String code,
        String nameUz,
        String nameRu
) {
}
