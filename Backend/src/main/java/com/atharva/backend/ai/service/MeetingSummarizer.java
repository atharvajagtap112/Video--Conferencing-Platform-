package com.atharva.backend.ai.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;

/**
 * Turns a transcript into the structured summary JSON the frontend renders.
 * Keys: executiveSummary, keyPoints, decisions, actionItems, risks, openQuestions, followUps.
 */
@Service
public class MeetingSummarizer {

    private static final Logger log = LoggerFactory.getLogger(MeetingSummarizer.class);

    private static final String SYSTEM = """
            You are a meeting summarization assistant.
            Analyze the meeting transcript and return ONLY valid JSON (no markdown fences, no explanation) with these exact keys:
            {
              "executiveSummary": "A concise 2-3 sentence overview of the meeting",
              "keyPoints": ["point 1", "point 2"],
              "decisions": ["decision 1"],
              "actionItems": [{"owner": "person", "task": "description", "deadline": "if mentioned"}],
              "risks": ["risk 1"],
              "openQuestions": ["question 1"],
              "followUps": ["follow-up 1"]
            }
            If a section has no items, use an empty array [].
            Transcript lines start with the speaker's name ("Name: ..."): use it for owners and for who raised what.""";

    private static final String NOTES = """
            You take notes on one section of a longer meeting transcript.
            Write plain bullet points covering: what was discussed, decisions, action items (with owner and deadline if said),
            risks and open questions. Lines start with the speaker's name: say who said what. Keep names, numbers and dates exactly as spoken. At most 12 bullets and 200 words.
            No introduction, no conclusion.""";

    /** Local model runs with a 4k context (~14 tok/s on this GPU); longer transcripts are summarized section by section. */
    private static final int SINGLE_PASS_TOKENS = 2500;
    private static final int SECTION_TOKENS = 1500;

    private final TokenTextSplitter singlePass = TokenTextSplitter.builder().withChunkSize(SINGLE_PASS_TOKENS).build();
    private final TokenTextSplitter sections = TokenTextSplitter.builder()
            .withChunkSize(SECTION_TOKENS).withChunkOverlap(150).build();
    private final LlmClient llm;
    private final JsonMapper json;

    public MeetingSummarizer(LlmClient llm, JsonMapper json) {
        this.llm = llm;
        this.json = json;
    }

    public LlmClient.Reply summarize(String transcript) {
        String prompt = "Transcript:\n" + condense(transcript);
        for (int attempt = 1; ; attempt++) {
            LlmClient.Reply r = llm.call(SYSTEM, prompt);
            String text = r.text().trim()
                    .replaceFirst("^```[a-zA-Z]*\s*", "")
                    .replaceFirst("\s*```$", "")
                    .trim();
            try {
                json.readTree(text);
                return new LlmClient.Reply(text, r.provider());
            } catch (RuntimeException badJson) {
                // A small model occasionally breaks the JSON; one more try usually fixes it.
                if (attempt == 2) throw new IllegalStateException("The model did not return valid summary JSON", badJson);
                log.warn("Summary from {} was not valid JSON, retrying once", r.provider());
            }
        }
    }

    /** Short transcripts pass through; long ones become per-section notes so the final prompt fits in 4k. */
    String condense(String transcript) {
        if (singlePass.split(new Document(transcript)).size() <= 1) return transcript;
        List<Document> parts = sections.split(new Document(transcript));
        StringBuilder notes = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) {
            notes.append("Section ").append(i + 1).append(" of ").append(parts.size()).append(":\n")
                    .append(llm.call(NOTES, parts.get(i).getText()).text()).append("\n\n");
        }
        log.info("Summarizing long transcript in {} sections ({} chars of notes)", parts.size(), notes.length());
        return notes.toString();
    }
}
