package com.vetconnect.shared.location.domain;

import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

/**
 * Administrative district (Tuman) belonging to an Uzbekistan {@link Region}.
 */
@Entity
@Table(name = "districts")
public class District extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "region_id", nullable = false, updatable = false)
    private Region region;

    @Column(name = "code", nullable = false, unique = true, length = 64)
    private String code;

    @Column(name = "name_uz", nullable = false, length = 120)
    private String nameUz;

    @Column(name = "name_ru", length = 120)
    private String nameRu;

    protected District() {
    }

    public UUID getId() {
        return id;
    }

    public Region getRegion() {
        return region;
    }

    public String getCode() {
        return code;
    }

    public String getNameUz() {
        return nameUz;
    }

    public String getNameRu() {
        return nameRu;
    }
}
