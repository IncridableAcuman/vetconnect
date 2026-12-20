FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS build
WORKDIR /app

COPY gradlew settings.gradle build.gradle gradle.properties ./
COPY gradle ./gradle
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon

COPY src ./src
RUN ./gradlew bootJar --no-daemon -x test

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70 AS runtime
WORKDIR /app

RUN apk upgrade --no-cache \
    && apk add --no-cache wget \
    && addgroup -S vetconnect && adduser -S vetconnect -G vetconnect

COPY --from=build /app/build/libs/*.jar app.jar
RUN chown vetconnect:vetconnect app.jar \
    && mkdir -p /var/lib/vetconnect/livestock-photos \
    && chown -R vetconnect:vetconnect /var/lib/vetconnect

USER vetconnect
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q '"status":"UP"' || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
