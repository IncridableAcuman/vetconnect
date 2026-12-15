package com.vetconnect.integration;

import java.net.URI;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.client.EntityExchangeResult;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Thin adapter over Spring Framework's {@link RestTestClient} for the integration
 * suite. RestTestClient executes every request against the real local server when
 * the test runs with {@code RANDOM_PORT}. This adapter only preserves the
 * {@code exchange}/{@code getForEntity}/{@code postForEntity} convenience used by
 * the existing tests; request encoding, headers, body conversion and status
 * handling are all delegated to RestTestClient.
 */
final class ApiTestClient {

    private final RestTestClient client;

    ApiTestClient(RestTestClient client) {
        this.client = client;
    }

    <T> ResponseEntity<T> exchange(
            String url,
            HttpMethod method,
            HttpEntity<?> requestEntity,
            Class<T> responseType
    ) {
        return toResponseEntity(execute(url, method, requestEntity, responseType));
    }

    <T> ResponseEntity<T> exchange(
            String url,
            HttpMethod method,
            HttpEntity<?> requestEntity,
            Class<T> responseType,
            Object... uriVariables
    ) {
        return toResponseEntity(executeRequest(
                client.method(method).uri(url, uriVariables), requestEntity, responseType));
    }

    <T> ResponseEntity<T> exchange(
            URI url,
            HttpMethod method,
            HttpEntity<?> requestEntity,
            Class<T> responseType
    ) {
        return toResponseEntity(execute(url, method, requestEntity, responseType));
    }

    <T> ResponseEntity<T> getForEntity(String url, Class<T> responseType) {
        return toResponseEntity(client.get().uri(url).exchange().returnResult(responseType));
    }

    <T> ResponseEntity<T> getForEntity(URI url, Class<T> responseType) {
        return toResponseEntity(client.get().uri(url).exchange().returnResult(responseType));
    }

    <T> ResponseEntity<T> postForEntity(String url, Object request, Class<T> responseType) {
        if (request instanceof HttpEntity<?> entity) {
            return exchange(url, HttpMethod.POST, entity, responseType);
        }
        RestTestClient.RequestBodySpec spec = client.post().uri(url);
        if (request == null) {
            return toResponseEntity(spec.exchange().returnResult(responseType));
        }
        return toResponseEntity(spec.body(request).exchange().returnResult(responseType));
    }

    private <T> EntityExchangeResult<T> execute(
            String url,
            HttpMethod method,
            HttpEntity<?> requestEntity,
            Class<T> responseType
    ) {
        return executeRequest(client.method(method).uri(url), requestEntity, responseType);
    }

    private <T> EntityExchangeResult<T> execute(
            URI url,
            HttpMethod method,
            HttpEntity<?> requestEntity,
            Class<T> responseType
    ) {
        return executeRequest(client.method(method).uri(url), requestEntity, responseType);
    }

    private static <T> EntityExchangeResult<T> executeRequest(
            RestTestClient.RequestBodySpec spec,
            HttpEntity<?> requestEntity,
            Class<T> responseType
    ) {
        RestTestClient.RequestBodySpec withHeaders = applyHeaders(spec, requestEntity);
        if (requestEntity != null && requestEntity.getBody() != null) {
            return withHeaders.body(requestEntity.getBody())
                    .exchange()
                    .returnResult(responseType);
        }
        return withHeaders.exchange().returnResult(responseType);
    }

    private static RestTestClient.RequestBodySpec applyHeaders(
            RestTestClient.RequestBodySpec spec,
            HttpEntity<?> requestEntity
    ) {
        if (requestEntity == null) {
            return spec;
        }
        HttpHeaders headers = requestEntity.getHeaders();
        if (headers.isEmpty()) {
            return spec;
        }
        return spec.headers(target -> headers.forEach(target::addAll));
    }

    private static <T> ResponseEntity<T> toResponseEntity(EntityExchangeResult<T> result) {
        return new ResponseEntity<>(
                result.getResponseBody(),
                result.getResponseHeaders(),
                result.getStatus()
        );
    }
}
