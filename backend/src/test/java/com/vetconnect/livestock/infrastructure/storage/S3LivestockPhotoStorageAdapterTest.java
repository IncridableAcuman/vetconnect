package com.vetconnect.livestock.infrastructure.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vetconnect.shared.exception.BusinessException;
import java.io.ByteArrayInputStream;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.AbortableInputStream;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectResponse;

class S3LivestockPhotoStorageAdapterTest {

    private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0 };

    private S3Client s3Client;
    private S3LivestockPhotoStorageAdapter adapter;

    @BeforeEach
    void setUp() {
        s3Client = mock(S3Client.class);
        adapter = new S3LivestockPhotoStorageAdapter(s3Client, "uploads");
    }

    @Test
    void storesWithGeneratedKeyAndContentType() {
        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenReturn(PutObjectResponse.builder().build());
        UUID listing = UUID.randomUUID();

        String key = adapter.store(listing, "IMAGE/PNG; charset=binary", PNG);

        assertThat(key).matches("livestock/" + listing + "/[0-9a-f-]{36}\\.png");
        ArgumentCaptor<PutObjectRequest> captor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(captor.capture(), any(RequestBody.class));
        assertThat(captor.getValue().bucket()).isEqualTo("uploads");
        assertThat(captor.getValue().key()).isEqualTo(key);
        assertThat(captor.getValue().contentType()).isEqualTo("image/png");
    }

    @Test
    void loadsStoredBytesAndContentType() {
        GetObjectResponse response = GetObjectResponse.builder().contentType("image/png").build();
        when(s3Client.getObject(any(GetObjectRequest.class))).thenReturn(new ResponseInputStream<>(
                response, AbortableInputStream.create(new ByteArrayInputStream(PNG))));

        var stored = adapter.load("livestock/" + UUID.randomUUID() + "/photo.png").orElseThrow();

        assertThat(stored.contentType()).isEqualTo("image/png");
        assertThat(stored.content()).isEqualTo(PNG);
    }

    @Test
    void missingObjectLoadsAsEmpty() {
        when(s3Client.getObject(any(GetObjectRequest.class))).thenThrow(NoSuchKeyException.builder().build());

        assertThat(adapter.load("livestock/" + UUID.randomUUID() + "/missing.png")).isEmpty();
    }

    @Test
    void invalidKeysAreNeverSentToS3() {
        assertThat(adapter.load("../../etc/passwd")).isEmpty();
        adapter.delete("../../etc/passwd");

        verify(s3Client, never()).getObject(any(GetObjectRequest.class));
        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
    }

    @Test
    void deletesValidKey() {
        String key = "livestock/" + UUID.randomUUID() + "/photo.jpg";

        adapter.delete(key);

        ArgumentCaptor<DeleteObjectRequest> captor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(captor.capture());
        assertThat(captor.getValue().bucket()).isEqualTo("uploads");
        assertThat(captor.getValue().key()).isEqualTo(key);
    }

    @Test
    void rejectsUnsupportedTypeAndEmptyContent() {
        assertThatThrownBy(() -> adapter.store(UUID.randomUUID(), "text/plain", PNG))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> adapter.store(UUID.randomUUID(), "image/png", new byte[0]))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void requiresBucket() {
        assertThatThrownBy(() -> new S3LivestockPhotoStorageAdapter(s3Client, " "))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("S3_BUCKET");
    }
}
