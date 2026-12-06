package com.atharva.backend.ai.service;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** The local model has a 4k context: a long transcript must be split into section notes, never sent whole. */
class MeetingSummarizerTest {

    private final LlmClient llm = mock(LlmClient.class);
    private final MeetingSummarizer summarizer = new MeetingSummarizer(llm, JsonMapper.builder().build());

    @Test
    void shortTranscriptGoesThroughUnchanged() {
        String t = "Priya: the release is on February twentieth.";
        assertEquals(t, summarizer.condense(t));
        verifyNoInteractions(llm);
    }

    @Test
    void longTranscriptIsSummarizedSectionBySection() {
        when(llm.call(anyString(), anyString())).thenReturn(new LlmClient.Reply("- a note", "ollama"));
        String t = "Amit: Globex pays us forty thousand dollars a year and wants Outlook support. ".repeat(500); // ~7k tokens

        String notes = summarizer.condense(t);

        verify(llm, atLeast(3)).call(anyString(), anyString());
        assertTrue(notes.startsWith("Section 1 of "), notes);
        assertTrue(notes.length() < 2000, "notes, not the transcript, go to the final prompt");
    }
}
