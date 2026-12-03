package com.vetconnect.shared.security;

import jakarta.servlet.Filter;

/**
 * Extension point allowing a business module (Identity) to contribute an
 * authentication filter without the shared kernel depending on that module.
 */
public interface SecurityFilterContributor {

    Filter filter();
}
