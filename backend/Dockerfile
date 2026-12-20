FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

COPY gradlew settings.gradle build.gradle gradle.properties ./
COPY gradle ./gradle
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon

COPY src ./src
RUN ./gradlew bootJar --no-daemon -x test

FROM eclipse-temurin:21-jre-alpine AS runtime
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
