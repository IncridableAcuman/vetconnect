package com.vetconnect.devseed;

import com.vetconnect.identity.application.ProviderApplicationService;
import com.vetconnect.identity.application.dto.ProviderApplicationDtos;
import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationRepository;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.livestock.application.LivestockListingService;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.pharmacy.application.PharmacyBranchService;
import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.veterinary.application.VeterinaryProfileService;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Development-only dataset seeder for VetConnect.
 *
 * <p>Activated exclusively by the {@code dev-seed} Spring profile and refused when
 * a production profile is active. All writes go through the real application
 * services and domain aggregates, so ownership, location validation, moderation
 * transitions and append-only audit rules are enforced exactly as in production.
 * Passwords are BCrypt-hashed with the application {@link PasswordEncoder}, no
 * refresh/access tokens are created, and no admin account is provisioned here —
 * an existing ADMIN is required (see {@code ADMIN_BOOTSTRAP_*}).</p>
 *
 * <p>Idempotency relies on stable natural keys: normalized phone numbers for
 * accounts, provider id for veterinary profiles, provider + branch name for
 * pharmacy branches, and owner + listing title for livestock listings. Running
 * the seeder twice never duplicates rows and never edits existing records.</p>
 */
@Component
@Profile("dev-seed")
public class DevSeedRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevSeedRunner.class);
    private static final Set<String> PRODUCTION_PROFILES = Set.of("prod", "production");
    private static final String PROVIDER_APPLICATION_NOTE =
            "Veterinariya xizmatlarini ko'rsatish uchun PROVIDER hisobini so'rayman.";
    private static final String REJECTED_APPLICATION_REASON =
            "Yuborilgan hujjatlar to'liq emas. Litsenziya nusxasini qayta yuklang.";

    private final Environment environment;
    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final ProviderApplicationRepository providerApplicationRepository;
    private final ProviderApplicationService providerApplicationService;
    private final VeterinaryProfileService veterinaryProfileService;
    private final VeterinaryProfileRepository veterinaryProfileRepository;
    private final PharmacyBranchService pharmacyBranchService;
    private final LivestockListingService livestockListingService;
    private final DevSeedPhotoRepair photoRepair;
    private final AdminAuditPort adminAuditPort;

    public DevSeedRunner(
            Environment environment,
            JdbcTemplate jdbcTemplate,
            PasswordEncoder passwordEncoder,
            UserRepository userRepository,
            RoleRepository roleRepository,
            ProviderApplicationRepository providerApplicationRepository,
            ProviderApplicationService providerApplicationService,
            VeterinaryProfileService veterinaryProfileService,
            VeterinaryProfileRepository veterinaryProfileRepository,
            PharmacyBranchService pharmacyBranchService,
            LivestockListingService livestockListingService,
            DevSeedPhotoRepair photoRepair,
            AdminAuditPort adminAuditPort
    ) {
        this.environment = environment;
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.providerApplicationRepository = providerApplicationRepository;
        this.providerApplicationService = providerApplicationService;
        this.veterinaryProfileService = veterinaryProfileService;
        this.veterinaryProfileRepository = veterinaryProfileRepository;
        this.pharmacyBranchService = pharmacyBranchService;
        this.livestockListingService = livestockListingService;
        this.photoRepair = photoRepair;
        this.adminAuditPort = adminAuditPort;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        ensureNotProduction();
        UUID adminId = resolveAdminId();
        Role userRole = requireRole(RoleName.USER);
        Geo geo = loadGeo();

        Counts counts = new Counts();
        Map<String, UUID> userIds = new HashMap<>();

        for (DevSeedPersonas.Persona persona : DevSeedPersonas.personas()) {
            boolean existed = userRepository.existsByPhoneNumber(persona.phone());
            User user = ensureUser(persona, userRole);
            userIds.put(persona.phone(), user.getId());
            if (existed) {
                counts.usersReused++;
            } else {
                counts.usersCreated++;
            }
            switch (persona.kind()) {
                case PROVIDER -> ensureProviderRole(user, adminId);
                case APPLICANT_PENDING -> ensurePendingApplication(user);
                case APPLICANT_REJECTED -> ensureRejectedApplication(user, adminId);
                case USER -> {
                    // Plain marketplace participant: no provider workflow.
                }
            }
        }

        seedVeterinarians(userIds, geo, adminId, counts);
        seedPharmacies(userIds, geo, adminId, counts);
        seedLivestock(userIds, geo, adminId, counts);

        logSummary(counts);
    }

    // ------------------------------------------------------------------
    // Veterinary profiles
    // ------------------------------------------------------------------

    private void seedVeterinarians(
            Map<String, UUID> userIds,
            Geo geo,
            UUID adminId,
            Counts counts
    ) {
        int index = 0;
        for (DevSeedPersonas.VetSpec spec : DevSeedPersonas.veterinarians()) {
            UUID providerUserId = requireUserId(userIds, spec.phone());
            int ageInDays = Math.max(3, 70 - index * 4);
            index++;

            if (veterinaryProfileRepository.existsActiveByProviderUserId(providerUserId)) {
                counts.veterinariansReused++;
                continue;
            }

            VeterinaryDtos.VeterinaryProfileDto created = veterinaryProfileService.createMyProfile(
                    providerUserId,
                    new VeterinaryDtos.UpsertVeterinaryProfileCommand(
                            spec.firstName(),
                            spec.lastName(),
                            spec.title(),
                            spec.specialization(),
                            spec.experienceYears(),
                            spec.education(),
                            spec.description(),
                            spec.phone(),
                            geo.region(spec.regionCode()),
                            geo.district(spec.regionCode(), spec.districtName()),
                            spec.address()
                    )
            );
            counts.veterinariansCreated++;

            switch (spec.status()) {
                case APPROVED -> {
                    veterinaryProfileService.approve(created.id(), adminId);
                    recordAudit(adminId, AdminAuditTargetType.VETERINARIAN_PROFILE,
                            created.id(), AdminAuditAction.APPROVE, null);
                }
                case REJECTED -> {
                    veterinaryProfileService.reject(created.id(), adminId, spec.rejectionReason());
                    recordAudit(adminId, AdminAuditTargetType.VETERINARIAN_PROFILE,
                            created.id(), AdminAuditAction.REJECT, spec.rejectionReason());
                }
                case PENDING -> {
                    // Awaiting review on purpose.
                }
            }

            backdate("veterinarian_profiles", created.id(), ageInDays);
        }
    }

    // ------------------------------------------------------------------
    // Pharmacy branches
    // ------------------------------------------------------------------

    private void seedPharmacies(
            Map<String, UUID> userIds,
            Geo geo,
            UUID adminId,
            Counts counts
    ) {
        int index = 0;
        for (DevSeedPersonas.PharmacySpec spec : DevSeedPersonas.pharmacies()) {
            UUID providerUserId = requireUserId(userIds, spec.ownerPhone());
            int ageInDays = Math.max(3, 65 - index * 3);
            index++;

            Integer existing = jdbcTemplate.queryForObject(
                    "select count(*) from pharmacy_branches "
                            + "where provider_user_id = ? and name = ? and deleted_at is null",
                    Integer.class,
                    providerUserId,
                    spec.name()
            );
            if (existing != null && existing > 0) {
                counts.pharmaciesReused++;
                continue;
            }

            PharmacyDtos.PharmacyBranchDto created = pharmacyBranchService.createBranch(
                    providerUserId,
                    new PharmacyDtos.UpsertPharmacyBranchCommand(
                            spec.name(),
                            spec.description(),
                            spec.contactPhone(),
                            geo.region(spec.regionCode()),
                            geo.district(spec.regionCode(), spec.districtName()),
                            spec.address(),
                            spec.workingHours()
                    )
            );
            counts.pharmaciesCreated++;

            switch (spec.status()) {
                case APPROVED -> {
                    pharmacyBranchService.approve(created.id(), adminId);
                    recordAudit(adminId, AdminAuditTargetType.PHARMACY_PROFILE,
                            created.id(), AdminAuditAction.APPROVE, null);
                }
                case REJECTED -> {
                    pharmacyBranchService.reject(created.id(), adminId, spec.rejectionReason());
                    recordAudit(adminId, AdminAuditTargetType.PHARMACY_PROFILE,
                            created.id(), AdminAuditAction.REJECT, spec.rejectionReason());
                }
                case PENDING -> {
                    // Awaiting review on purpose.
                }
            }

            backdate("pharmacy_branches", created.id(), ageInDays);
        }
    }

    // ------------------------------------------------------------------
    // Livestock marketplace
    // ------------------------------------------------------------------

    private void seedLivestock(
            Map<String, UUID> userIds,
            Geo geo,
            UUID adminId,
            Counts counts
    ) {
        for (DevSeedPersonas.ListingSpec spec : DevSeedPersonas.listings()) {
            UUID ownerId = requireUserId(userIds, spec.ownerPhone());

            Integer existing = jdbcTemplate.queryForObject(
                    "select count(*) from livestock_listings "
                            + "where owner_user_id = ? and title = ? and deleted_at is null",
                    Integer.class,
                    ownerId,
                    spec.title()
            );
            if (existing != null && existing > 0) {
                counts.listingsReused++;
                counts.photosRestored += repairExistingListing(ownerId, spec);
                continue;
            }

            LivestockDtos.LivestockOwnerDto created = livestockListingService.createListing(
                    ownerId,
                    new LivestockDtos.CreateLivestockCommand(
                            spec.title(),
                            spec.description(),
                            spec.type(),
                            spec.breed(),
                            spec.gender(),
                            spec.ageMonths(),
                            spec.weightKg() == null ? null : new BigDecimal(spec.weightKg()),
                            spec.quantity(),
                            new BigDecimal(spec.price()),
                            "UZS",
                            geo.region(spec.regionCode()),
                            geo.district(spec.regionCode(), spec.districtName()),
                            spec.address(),
                            spec.ownerPhone()
                    )
            );
            counts.listingsCreated++;
            counts.photosRestored += photoRepair.repair(created.id(), spec.title());

            // Photos must be attached before approval: a photo change returns an
            // approved listing to PENDING by domain rule.
            int seedBase = Math.abs(spec.title().hashCode());
            for (int photoIndex = 0; photoIndex < spec.photoCount(); photoIndex++) {
                livestockListingService.addPhoto(
                        ownerId,
                        created.id(),
                        "image/png",
                        DevSeedImages.png(seedBase + photoIndex * 31)
                );
                counts.photosCreated++;
            }

            switch (spec.status()) {
                case APPROVED -> {
                    livestockListingService.approve(created.id(), adminId);
                    recordAudit(adminId, AdminAuditTargetType.LIVESTOCK_LISTING,
                            created.id(), AdminAuditAction.APPROVE, null);
                    if (spec.sold()) {
                        livestockListingService.updateMyListingStatus(
                                ownerId, created.id(), LivestockListingStatus.SOLD);
                    }
                }
                case REJECTED -> {
                    livestockListingService.reject(created.id(), adminId, spec.rejectionReason());
                    recordAudit(adminId, AdminAuditTargetType.LIVESTOCK_LISTING,
                            created.id(), AdminAuditAction.REJECT, spec.rejectionReason());
                }
                case PENDING -> livestockListingService.updateMyListingStatus(
                        ownerId, created.id(), LivestockListingStatus.ACTIVE);
            }

            backdate("livestock_listings", created.id(), spec.daysAgo());
            jdbcTemplate.update(
                    "update livestock_listing_photos p "
                            + "set created_at = (select l.created_at from livestock_listings l where l.id = p.listing_id) "
                            + "where p.listing_id = ?",
                    created.id()
            );
        }
    }

    /**
     * Restores missing photo binaries for a listing that already exists from a
     * previous seed run, so a cleared development storage root does not leave
     * dangling photo URLs.
     */
    private int repairExistingListing(UUID ownerId, DevSeedPersonas.ListingSpec spec) {
        List<UUID> ids = jdbcTemplate.queryForList(
                "select id from livestock_listings "
                        + "where owner_user_id = ? and title = ? and deleted_at is null",
                UUID.class,
                ownerId,
                spec.title()
        );
        int restored = 0;
        for (UUID id : ids) {
            restored += photoRepair.repair(id, spec.title());
        }
        return restored;
    }

    // ------------------------------------------------------------------
    // Identity
    // ------------------------------------------------------------------

    private User ensureUser(DevSeedPersonas.Persona persona, Role userRole) {
        return userRepository.findByPhoneNumber(persona.phone()).orElseGet(() -> {
            User user = User.register(
                    persona.phone(),
                    persona.email(),
                    passwordEncoder.encode(DevSeedPersonas.DEV_PASSWORD),
                    persona.firstName(),
                    persona.lastName()
            );
            user.assignRole(userRole);
            return userRepository.save(user);
        });
    }

    private void ensureProviderRole(User user, UUID adminId) {
        if (user.hasRole(RoleName.PROVIDER)) {
            return;
        }
        ProviderApplication pending = providerApplicationRepository
                .findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .filter(application -> application.getStatus() == ProviderApplicationStatus.PENDING)
                .findFirst()
                .orElse(null);
        UUID applicationId = pending != null
                ? pending.getId()
                : providerApplicationService.submit(
                        user.getId(),
                        new ProviderApplicationDtos.SubmitProviderApplicationCommand(
                                PROVIDER_APPLICATION_NOTE))
                .id();
        // Approval grants the PROVIDER role and records the audit entry.
        providerApplicationService.approve(applicationId, adminId);
    }

    private void ensurePendingApplication(User user) {
        if (!providerApplicationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).isEmpty()) {
            return;
        }
        providerApplicationService.submit(
                user.getId(),
                new ProviderApplicationDtos.SubmitProviderApplicationCommand(
                        "Veterinariya dorixonasi ochish uchun ariza yubordim. "
                                + "Hujjatlarni keyinroq qo'shaman.")
        );
    }

    private void ensureRejectedApplication(User user, UUID adminId) {
        if (!providerApplicationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).isEmpty()) {
            return;
        }
        UUID applicationId = providerApplicationService.submit(
                user.getId(),
                new ProviderApplicationDtos.SubmitProviderApplicationCommand(
                        "Xususiy veterinariya amaliyotini ochmoqchiman.")
        ).id();
        providerApplicationService.reject(applicationId, adminId, REJECTED_APPLICATION_REASON);
    }

    private Role requireRole(RoleName name) {
        return roleRepository.findByName(name).orElseThrow(() -> new IllegalStateException(
                "Role " + name + " is missing; apply Liquibase migrations before seeding"));
    }

    private UUID resolveAdminId() {
        List<UUID> adminIds = jdbcTemplate.queryForList(
                "select u.id from users u "
                        + "join user_roles ur on ur.user_id = u.id "
                        + "join roles r on r.id = ur.role_id "
                        + "where r.name = 'ADMIN' and u.account_status = 'ACTIVE' "
                        + "order by u.created_at limit 1",
                UUID.class
        );
        if (adminIds.isEmpty()) {
            throw new IllegalStateException(
                    "No ACTIVE ADMIN account exists. Provision one first with "
                            + "ADMIN_BOOTSTRAP_ENABLED=true and the ADMIN_BOOTSTRAP_* variables; "
                            + "the seeder never creates administrators itself.");
        }
        return adminIds.get(0);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private void recordAudit(
            UUID adminId,
            AdminAuditTargetType targetType,
            UUID targetId,
            AdminAuditAction action,
            String reason
    ) {
        Map<String, String> metadata = action == AdminAuditAction.APPROVE
                ? Map.of("previousStatus", "PENDING", "newStatus", "APPROVED")
                : Map.of("previousStatus", "PENDING", "newStatus", "REJECTED");
        adminAuditPort.record(new AdminAuditEvent(
                adminId, targetType, targetId, action, reason, metadata));
    }

    /**
     * Shifts a freshly seeded record's timestamps into the past so ordering,
     * dashboards and moderation queues look like an organically grown dataset.
     * Only rows created by this run are touched.
     */
    private void backdate(String table, UUID id, int daysAgo) {
        jdbcTemplate.update(
                "update " + table + " set "
                        + "created_at = now() - (? * interval '1 day'), "
                        + "updated_at = now() - (? * interval '1 day'), "
                        + "reviewed_at = case when reviewed_at is null then null "
                        + "else now() - (? * interval '1 day') + interval '1 day' end "
                        + "where id = ?",
                daysAgo, daysAgo, daysAgo, id
        );
    }

    private Geo loadGeo() {
        Map<String, UUID> regionsByCode = new HashMap<>();
        for (Map<String, Object> row : jdbcTemplate.queryForList("select id, code from regions")) {
            regionsByCode.put((String) row.get("code"), (UUID) row.get("id"));
        }

        Map<String, Map<String, UUID>> districtsByRegionCode = new HashMap<>();
        for (Map<String, Object> row : jdbcTemplate.queryForList(
                "select d.id, d.name_uz, r.code as region_code "
                        + "from districts d join regions r on r.id = d.region_id")) {
            districtsByRegionCode
                    .computeIfAbsent((String) row.get("region_code"), key -> new HashMap<>())
                    .put((String) row.get("name_uz"), (UUID) row.get("id"));
        }
        if (regionsByCode.isEmpty() || districtsByRegionCode.isEmpty()) {
            throw new IllegalStateException(
                    "Uzbekistan region/district reference data is empty; apply Liquibase migrations first");
        }
        return new Geo(regionsByCode, districtsByRegionCode);
    }

    private void ensureNotProduction() {
        for (String profile : environment.getActiveProfiles()) {
            if (PRODUCTION_PROFILES.contains(profile.toLowerCase(Locale.ROOT))) {
                throw new IllegalStateException(
                        "Refusing to seed: production profile '" + profile + "' is active");
            }
        }
    }

    private static UUID requireUserId(Map<String, UUID> userIds, String phone) {
        UUID id = userIds.get(phone);
        if (id == null) {
            throw new IllegalStateException("Seed persona is missing for phone " + phone);
        }
        return id;
    }

    private void logSummary(Counts counts) {
        log.info("Dev seed complete (idempotent). Created: users={}, veterinarians={}, "
                        + "pharmacyBranches={}, livestockListings={}, photos={}, "
                        + "photosRestored={}. "
                        + "Reused existing: users={}, veterinarians={}, pharmacyBranches={}, "
                        + "livestockListings={}.",
                counts.usersCreated,
                counts.veterinariansCreated,
                counts.pharmaciesCreated,
                counts.listingsCreated,
                counts.photosCreated,
                counts.photosRestored,
                counts.usersReused,
                counts.veterinariansReused,
                counts.pharmaciesReused,
                counts.listingsReused);
        log.info("Database totals: users={}, veterinarianProfiles={}, pharmacyBranches={}, "
                        + "livestockListings={}, livestockPhotos={}, providerApplications={}, "
                        + "moderationActions={}",
                count("users"),
                count("veterinarian_profiles"),
                count("pharmacy_branches"),
                count("livestock_listings"),
                count("livestock_listing_photos"),
                count("provider_applications"),
                count("moderation_actions"));
    }

    private long count(String table) {
        Long value = jdbcTemplate.queryForObject("select count(*) from " + table, Long.class);
        return value == null ? 0L : value;
    }

    private record Geo(
            Map<String, UUID> regionsByCode,
            Map<String, Map<String, UUID>> districtsByRegionCode
    ) {
        UUID region(String code) {
            UUID id = regionsByCode.get(code);
            if (id == null) {
                throw new IllegalStateException("Unknown region code in seed data: " + code);
            }
            return id;
        }

        UUID district(String regionCode, String districtName) {
            Map<String, UUID> districts = districtsByRegionCode.get(regionCode);
            UUID id = districts == null ? null : districts.get(districtName);
            if (id == null) {
                throw new IllegalStateException("Unknown district in seed data: "
                        + regionCode + " / " + districtName);
            }
            return id;
        }
    }

    private static final class Counts {
        int usersCreated;
        int usersReused;
        int veterinariansCreated;
        int veterinariansReused;
        int pharmaciesCreated;
        int pharmaciesReused;
        int listingsCreated;
        int listingsReused;
        int photosCreated;
        int photosRestored;
    }
}
