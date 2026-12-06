package com.atharva.backend.config;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.pgvector.PgVectorStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * Supabase (Postgres) is the only database: app tables in schema "meetspace" (Flyway),
 * transcript embeddings in schema "rag" (pgvector).
 */
@Configuration
public class SupabaseConfig {

    /** Accepts the URI exactly as Supabase shows it: postgresql://user:password@host:port/db */
    @Bean
    public DataSource dataSource(@Value("${SUPABASE_DB_URL}") String url) {
        URI uri = URI.create(url.trim());
        String[] userInfo = uri.getRawUserInfo().split(":", 2);
        HikariDataSource ds = new HikariDataSource();
        ds.setJdbcUrl("jdbc:postgresql://" + uri.getHost() + ":" + (uri.getPort() == -1 ? 5432 : uri.getPort())
                + uri.getPath() + "?sslmode=require");
        ds.setUsername(URLDecoder.decode(userInfo[0], StandardCharsets.UTF_8));
        ds.setPassword(URLDecoder.decode(userInfo[1], StandardCharsets.UTF_8));
        // Supabase free tier allows ~60 direct connections in total; leave room for the dashboard and other clients.
        ds.setMaximumPoolSize(5);
        ds.setPoolName("supabase");
        return ds;
    }

    @Bean
    public VectorStore vectorStore(JdbcTemplate jdbc, EmbeddingModel embeddingModel,
                                   @Value("${rag.embedding-dimensions:768}") int dimensions) {
        return PgVectorStore.builder(jdbc, embeddingModel)
                .schemaName("rag")
                .vectorTableName("meeting_chunks")
                .dimensions(dimensions)
                .distanceType(PgVectorStore.PgDistanceType.COSINE_DISTANCE)
                .indexType(PgVectorStore.PgIndexType.HNSW)
                .initializeSchema(true) // creates the vector extension, schema and table on first run
                .build();
    }
}
