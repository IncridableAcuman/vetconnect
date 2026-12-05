package com.vetconnect.livestock.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class LivestockListingPageTest {

    @Test
    void nullItemsBecomeEmptyPage() {
        LivestockListingPage page = new LivestockListingPage(null, 0);

        assertThat(page.items()).isEmpty();
        assertThat(page.totalElements()).isZero();
    }

    @Test
    void itemsAreDefensivelyCopied() {
        List<LivestockListing> items = new ArrayList<>();
        LivestockListingPage page = new LivestockListingPage(items, 1);
        items.add(null);

        assertThat(page.items()).isEmpty();
        assertThat(page.totalElements()).isEqualTo(1);
    }
}
