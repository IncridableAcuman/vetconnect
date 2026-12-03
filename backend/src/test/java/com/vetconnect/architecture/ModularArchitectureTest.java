package com.vetconnect.architecture;

import static com.tngtech.archunit.base.DescribedPredicate.describe;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import java.util.Arrays;
import java.util.List;

/**
 * Enforces Modular Monolith and Clean Architecture package boundaries across VetConnect.
 */
@AnalyzeClasses(packages = "com.vetconnect", importOptions = ImportOption.DoNotIncludeTests.class)
public class ModularArchitectureTest {

    private static final List<String> BUSINESS_MODULES = List.of(
            "identity",
            "veterinary",
            "pharmacy",
            "livestock",
            "moderation"
    );

    @ArchTest
    static final ArchRule domain_must_not_depend_on_application_infrastructure_or_presentation =
            noClasses()
                    .that().resideInAPackage("..domain..")
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "..application..",
                            "..infrastructure..",
                            "..web.."
                    )
                    .allowEmptyShould(true);

    @ArchTest
    static final ArchRule application_must_not_depend_on_infrastructure_or_presentation =
            noClasses()
                    .that().resideInAPackage("..application..")
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "..infrastructure..",
                            "..web.."
                    )
                    .allowEmptyShould(true);

    @ArchTest
    static final ArchRule shared_must_not_depend_on_business_modules =
            noClasses()
                    .that().resideInAPackage("com.vetconnect.shared..")
                    .should().dependOnClassesThat().resideInAnyPackage(
                            "com.vetconnect.identity..",
                            "com.vetconnect.veterinary..",
                            "com.vetconnect.pharmacy..",
                            "com.vetconnect.livestock..",
                            "com.vetconnect.moderation.."
                    )
                    .allowEmptyShould(true);

    @ArchTest
    static final ArchRule no_circular_module_dependencies =
            slices()
                    .matching("com.vetconnect.(*)..")
                    .should().beFreeOfCycles()
                    .allowEmptyShould(true);

    @ArchTest
    void modules_must_only_communicate_through_api_contracts_and_never_access_other_repositories(
            JavaClasses importedClasses
    ) {
        for (String module : BUSINESS_MODULES) {
            String[] otherInternalPackages = BUSINESS_MODULES.stream()
                    .filter(other -> !other.equals(module))
                    .flatMap(other -> Arrays.stream(new String[]{
                            "com.vetconnect." + other + ".domain..",
                            "com.vetconnect." + other + ".application..",
                            "com.vetconnect." + other + ".infrastructure.."
                    }))
                    .toArray(String[]::new);

            ArchRule internalIsolationRule = noClasses()
                    .that().resideInAPackage("com.vetconnect." + module + "..")
                    .should().dependOnClassesThat().resideInAnyPackage(otherInternalPackages)
                    .allowEmptyShould(true);
            internalIsolationRule.check(importedClasses);

            String[] otherModuleRoots = BUSINESS_MODULES.stream()
                    .filter(other -> !other.equals(module))
                    .map(other -> "com.vetconnect." + other + "..")
                    .toArray(String[]::new);

            ArchRule noForeignRepositoryRule = noClasses()
                    .that().resideInAPackage("com.vetconnect." + module + "..")
                    .should().dependOnClassesThat(describe(
                            "repositories in other business modules",
                            (JavaClass target) -> target.getSimpleName().endsWith("Repository")
                                    && Arrays.stream(otherModuleRoots).anyMatch(pkg ->
                                            target.getPackageName().startsWith(pkg.replace("..", "")))
                    ))
                    .allowEmptyShould(true);
            noForeignRepositoryRule.check(importedClasses);
        }
    }
}
