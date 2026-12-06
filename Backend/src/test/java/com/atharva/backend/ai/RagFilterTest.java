package com.atharva.backend.ai;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.*;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Retrieval must never return chunks from meetings the user didn't attend. */
class RagFilterTest {

    /** Fake embeddings: every text maps to the same vector, so only the filter decides what comes back. */
    static class SameVector implements EmbeddingModel {
        public EmbeddingResponse call(EmbeddingRequest r) {
            return new EmbeddingResponse(r.getInstructions().stream()
                    .map(t -> new Embedding(new float[]{1f, 0f}, 0)).toList());
        }
        public float[] embed(Document d) { return new float[]{1f, 0f}; }
    }

    @Test
    void searchOnlyReturnsAllowedMeetings() {
        var store = SimpleVectorStore.builder(new SameVector()).build();
        store.add(List.of(
                new Document("budget talk", Map.of("meetingId", "mine-1")),
                new Document("roadmap talk", Map.of("meetingId", "mine-2")),
                new Document("secret talk", Map.of("meetingId", "someone-else"))));

        var hits = store.similaritySearch(SearchRequest.builder().query("talk").topK(10)
                .filterExpression(new FilterExpressionBuilder().in("meetingId", "mine-1", "mine-2").build())
                .build());

        assertEquals(2, hits.size());
        hits.forEach(d -> assertEquals(true, d.getMetadata().get("meetingId").toString().startsWith("mine")));
    }
}
