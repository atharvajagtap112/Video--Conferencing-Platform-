# Build context is the repo root (see docker-compose.yml): the image needs Backend/ and AI/.
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY Backend/pom.xml .
RUN mvn -q dependency:go-offline
COPY Backend/src ./src
RUN mvn -q -DskipTests package && cp target/*.jar /app.jar

FROM eclipse-temurin:17-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip && rm -rf /var/lib/apt/lists/*
COPY AI/requirements.txt /app/AI/requirements.txt
RUN pip3 install --no-cache-dir -r /app/AI/requirements.txt
COPY AI/ /app/AI/
COPY --from=build /app.jar /app/app.jar
WORKDIR /app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
