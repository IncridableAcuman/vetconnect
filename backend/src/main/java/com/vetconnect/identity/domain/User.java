package com.vetconnect.identity.domain;

import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Registered VetConnect account identified by a normalized Uzbekistan phone number.
 */
@Entity
@Table(name = "users")
public class User extends BaseAuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "phone_number", nullable = false, unique = true, length = 20)
    private String phoneNumber;

    @Column(name = "email", length = 255)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "first_name", nullable = false, length = 60)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 60)
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(name = "account_status", nullable = false, length = 32)
    private AccountStatus accountStatus;

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
            name = "user_roles",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id")
    )
    private Set<Role> roles = new LinkedHashSet<>();

    protected User() {
    }

    private User(
            UUID id,
            String phoneNumber,
            String email,
            String passwordHash,
            String firstName,
            String lastName
    ) {
        this.id = id;
        this.phoneNumber = phoneNumber;
        this.email = email;
        this.passwordHash = passwordHash;
        this.firstName = firstName;
        this.lastName = lastName;
        this.accountStatus = AccountStatus.ACTIVE;
    }

    /**
     * Creates a new ACTIVE account. Password hashing and phone normalization happen before
     * this factory is called, so the entity never sees raw credentials.
     */
    public static User register(
            String normalizedPhoneNumber,
            String email,
            String passwordHash,
            String firstName,
            String lastName
    ) {
        return new User(
                UUID.randomUUID(),
                normalizedPhoneNumber,
                email,
                passwordHash,
                firstName,
                lastName
        );
    }

    public void assignRole(Role role) {
        roles.add(role);
    }

    /**
     * Replaces the complete role set with the given seeded roles. Callers must
     * validate the roles and the admin invariants before invoking this method.
     */
    public void replaceRoles(java.util.Collection<Role> newRoles) {
        roles.clear();
        roles.addAll(newRoles);
    }

    public boolean hasRole(RoleName roleName) {
        return roles.stream().anyMatch(role -> role.getName() == roleName);
    }

    public Set<String> roleNames() {
        return roles.stream()
                .map(role -> role.getName().name())
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    public void updateProfile(String firstName, String lastName, String email) {
        this.firstName = firstName;
        this.lastName = lastName;
        this.email = email;
    }

    public void changeAccountStatus(AccountStatus status) {
        this.accountStatus = status;
    }

    /**
     * Replaces the stored credential with an already-hashed value. The entity
     * never receives a raw password.
     */
    public void changePasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public boolean isActive() {
        return accountStatus == AccountStatus.ACTIVE;
    }

    public UUID getId() {
        return id;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public AccountStatus getAccountStatus() {
        return accountStatus;
    }

    public Set<Role> getRoles() {
        return Set.copyOf(roles);
    }
}
