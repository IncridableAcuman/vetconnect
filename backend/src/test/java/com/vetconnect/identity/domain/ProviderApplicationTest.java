package com.vetconnect.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ProviderApplicationTest {

    private final UUID applicantId = UUID.randomUUID();
    private final UUID reviewerId = UUID.randomUUID();

    @Test
    void submitStartsPending() {
        ProviderApplication application = ProviderApplication.submit(applicantId, "note");

        assertThat(application.getStatus()).isEqualTo(ProviderApplicationStatus.PENDING);
        assertThat(application.getUserId()).isEqualTo(applicantId);
        assertThat(application.getReviewedBy()).isNull();
        assertThat(application.getReviewedAt()).isNull();
    }

    @Test
    void approveRecordsReviewerAndTimestamp() {
        ProviderApplication application = ProviderApplication.submit(applicantId, "note");
        Instant reviewedAt = Instant.now();

        application.approve(reviewerId, reviewedAt);

        assertThat(application.getStatus()).isEqualTo(ProviderApplicationStatus.APPROVED);
        assertThat(application.getReviewedBy()).isEqualTo(reviewerId);
        assertThat(application.getReviewedAt()).isEqualTo(reviewedAt);
        assertThat(application.getRejectionReason()).isNull();
    }

    @Test
    void rejectRequiresReasonAndRecordsIt() {
        ProviderApplication application = ProviderApplication.submit(applicantId, "note");

        assertThatThrownBy(() -> application.reject(reviewerId, "  ", Instant.now()))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getStatus().value())
                .isEqualTo(400);

        application.reject(reviewerId, " Incomplete documents ", Instant.now());

        assertThat(application.getStatus()).isEqualTo(ProviderApplicationStatus.REJECTED);
        assertThat(application.getRejectionReason()).isEqualTo("Incomplete documents");
    }

    @Test
    void reviewedApplicationCannotTransitionAgain() {
        ProviderApplication approved = ProviderApplication.submit(applicantId, "note");
        approved.approve(reviewerId, Instant.now());

        assertThatThrownBy(() -> approved.approve(reviewerId, Instant.now()))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("INVALID_STATE_TRANSITION");

        ProviderApplication rejected = ProviderApplication.submit(UUID.randomUUID(), "note");
        rejected.reject(reviewerId, "reason", Instant.now());

        assertThatThrownBy(() -> rejected.approve(reviewerId, Instant.now()))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo("INVALID_STATE_TRANSITION");
    }
}
