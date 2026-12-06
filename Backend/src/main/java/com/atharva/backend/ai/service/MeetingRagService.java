package com.atharva.backend.ai.service;

import com.atharva.backend.ai.model.JobStatus;
import com.atharva.backend.ai.repository.MeetingSummaryRepository;
import com.atharva.backend.ai.repository.MeetingTranscriptRepository;
import com.atharva.backend.auth.entity.User;
import com.atharva.backend.repository.MeetingRoomRepository;
import com.atharva.backend.repository.ParticipantRepository;
import com.atharva.backend.room.entity.MeetingRoom;
import com.atharva.backend.room.entity.Participant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;
import java.util.regex.Pattern;

/**
 * RAG over meeting transcripts — the "Ask your meetings" chatbot.
 *
 *  Index:    transcript → ~120-token chunks → Ollama embeddings → Supabase pgvector
 *  Retrieve: question → embedding → top-K chunks, filtered to meetings the user attended
 *  Generate: chunks numbered [1]..[K] + recent meeting summaries → LLM → answer with [n] citations
 */
@Service
@Slf4j
public class MeetingRagService {

    public record Turn(String role, String text) {}
    public record Source(int n, String meetingId, String title, String date, int chunk, double score, String snippet) {}
    public record Answer(String answer, String provider, List<Source> sources,
                         int meetingsSearched, long retrievalMs, long generationMs) {}

    private static final String SYSTEM = """
            You are MeetSpace Assistant. You answer questions about the user's past meetings
            using ONLY the context provided (meeting list + numbered transcript excerpts).
            Rules:
            - After each fact taken from an excerpt, cite it with its number in square brackets, e.g. [1] or [2][3].
            - Say which meeting (title and date) a fact comes from.
            - Transcript lines start with the speaker's name ("Name: what they said"). Use it to say who said, decided
              or promised something. An excerpt may start mid-line: then its first words have no speaker shown.
            - Transcripts are machine-transcribed, so a person's name is often spelled differently from the question
              (one or two letters off, e.g. Siddharth/Sidarth, Kavita/Kavitha). A similar-sounding name in an excerpt
              IS the same person: answer from it, and use the spelling the user used.
            - Only if no excerpt or meeting covers the question (after allowing for name spellings), reply exactly: "I couldn't find that in your meetings." Never invent names, dates, numbers or decisions.
            - Only cite numbers that appear in TRANSCRIPT EXCERPTS. Facts from the meeting list get no citation.
            - Be concise. Use short bullet points when listing several items.""";

    private static final int MAX_CATALOG = 10;
    private static final int MAX_HISTORY = 6;

    private final VectorStore store;
    // Small chunks so each vector covers one topic; one big chunk averages every topic and blurs the scores.
    private final TokenTextSplitter splitter = TokenTextSplitter.builder()
            .withChunkSize(120).withChunkOverlap(20).withMinChunkSizeChars(100).build();
    private static final Pattern CITATION = Pattern.compile("\\[(\\d+)]");

    private final MeetingTranscriptRepository transcriptRepo;
    private final MeetingSummaryRepository summaryRepo;
    private final MeetingRoomRepository roomRepo;
    private final ParticipantRepository participantRepo;
    private final LlmClient llm;
    private final JsonMapper json;
    private final int topK;
    private final double minScore;
    private final String queryPrefix;
    private final String documentPrefix;

    public MeetingRagService(VectorStore store,
                             MeetingTranscriptRepository transcriptRepo,
                             MeetingSummaryRepository summaryRepo,
                             MeetingRoomRepository roomRepo,
                             ParticipantRepository participantRepo,
                             LlmClient llm,
                             JsonMapper json,
                             @Value("${rag.top-k:6}") int topK,
                             @Value("${rag.min-score:0.56}") double minScore,
                             // nomic-embed-text is trained with these task prefixes; blank them for models that aren't
                             @Value("${rag.query-prefix:search_query:}") String queryPrefix,
                             @Value("${rag.document-prefix:search_document:}") String documentPrefix) {
        this.store = store;
        this.transcriptRepo = transcriptRepo;
        this.summaryRepo = summaryRepo;
        this.roomRepo = roomRepo;
        this.participantRepo = participantRepo;
        this.llm = llm;
        this.json = json;
        this.topK = topK;
        this.minScore = minScore;
        this.queryPrefix = queryPrefix.isBlank() ? "" : queryPrefix.strip() + " ";
        this.documentPrefix = documentPrefix.isBlank() ? "" : documentPrefix.strip() + " ";
    }

    // ───────────────────────── Indexing ─────────────────────────

    /** Called by the AI pipeline once a transcript exists. Failure only disables Q&A for this meeting (retried on next startup). */
    public synchronized void index(String meetingId, String transcript) {
        try {
            List<Document> docs = chunks(meetingId, transcript);
            store.delete(new FilterExpressionBuilder().eq("meetingId", meetingId).build()); // a later upload rebuilds the transcript
            store.add(docs);
            log.info("RAG: indexed meeting {} ({} chunks)", meetingId, docs.size());
        } catch (Exception e) {
            log.warn("RAG: indexing failed for meeting {}: {}", meetingId, e.getMessage());
        }
    }

    /** On startup, index every completed transcript that isn't in the vector store yet (first run, or earlier failures). */
    @Async
    @EventListener(ApplicationReadyEvent.class)
    public void backfill() {
        try {
            Set<String> indexed = indexedMeetingIds();
            int done = 0;
            for (var t : transcriptRepo.findAll()) {
                if (t.getStatus() != JobStatus.COMPLETED || t.getTranscriptText() == null
                        || t.getTranscriptText().isBlank() || indexed.contains(t.getMeetingId())) continue;
                index(t.getMeetingId(), t.getTranscriptText());
                done++;
            }
            if (done > 0) log.info("RAG: backfilled {} meetings", done);
        } catch (Exception e) {
            log.warn("RAG: backfill skipped: {}", e.getMessage());
        }
    }

    private Set<String> indexedMeetingIds() {
        JdbcTemplate jdbc = store.<JdbcTemplate>getNativeClient().orElseThrow();
        return new HashSet<>(jdbc.queryForList(
                "SELECT DISTINCT metadata->>'meetingId' FROM rag.meeting_chunks", String.class));
    }

    private List<Document> chunks(String meetingId, String transcript) {
        MeetingRoom room = roomRepo.findByMeetingId(meetingId).orElse(null);
        String title = room != null && room.getTitle() != null && !room.getTitle().isBlank() ? room.getTitle() : "Untitled meeting";
        String date = room != null && room.getCreatedAt() != null ? room.getCreatedAt().toLocalDate().toString() : "";

        List<Document> pieces = splitter.apply(List.of(new Document(transcript)));
        List<Document> out = new ArrayList<>();
        for (int i = 0; i < pieces.size(); i++) {
            // Title/date are embedded with the text so "the sprint planning meeting" matches its chunks.
            String text = documentPrefix + "Meeting: " + title + " (" + date + ")\n" + pieces.get(i).getText();
            out.add(new Document(text, Map.of(
                    "meetingId", meetingId, "title", title, "date", date,
                    "chunk", i + 1, "chunks", pieces.size())));
        }
        return out;
    }

    // ───────────────────────── Question answering ─────────────────────────

    public Answer ask(User user, String question, String meetingId, List<Turn> history) {
        List<MeetingRoom> rooms = userMeetings(user);
        if (meetingId != null && !meetingId.isBlank()) {
            rooms = rooms.stream().filter(r -> r.getMeetingId().equals(meetingId)).toList();
            if (rooms.isEmpty()) throw new SecurityException("You were not a participant in this meeting");
        }
        if (rooms.isEmpty()) {
            return new Answer("You haven't been in any meetings yet, so there's nothing to search.", "none", List.of(), 0, 0, 0);
        }
        List<Turn> turns = history == null ? List.of() : history.subList(Math.max(0, history.size() - MAX_HISTORY), history.size());

        // Retrieve — include the previous user question so follow-ups ("who owns that?") still find the right chunks.
        String retrievalQuery = turns.stream().filter(t -> "user".equals(t.role())).reduce((a, b) -> b)
                .map(t -> t.text() + "\n" + question).orElse(question);
        long t0 = System.currentTimeMillis();
        List<Document> hits = store.similaritySearch(SearchRequest.builder()
                .query(queryPrefix + retrievalQuery)
                .topK(topK)
                // The cutoff keeps other meetings' chunks out of a cross-meeting search. Asked about one meeting, every
                // chunk is that meeting's, and the cutoff only hid real answers ("What did John say about the budget?").
                .similarityThreshold(rooms.size() == 1 ? 0.0 : minScore)
                .filterExpression(new FilterExpressionBuilder()
                        .in("meetingId", rooms.stream().map(MeetingRoom::getMeetingId).toArray()).build())
                .build());
        long retrievalMs = System.currentTimeMillis() - t0;

        List<Source> sources = new ArrayList<>();
        StringBuilder excerpts = new StringBuilder();
        for (int i = 0; i < hits.size(); i++) {
            Document d = hits.get(i);
            Map<String, Object> m = d.getMetadata();
            String body = d.getText().substring(d.getText().indexOf('\n') + 1);
            Source s = new Source(i + 1, (String) m.get("meetingId"), (String) m.get("title"), (String) m.get("date"),
                    ((Number) m.get("chunk")).intValue(), d.getScore() == null ? 0 : d.getScore(),
                    body.length() > 240 ? body.substring(0, 240) + "…" : body);
            sources.add(s);
            excerpts.append('[').append(s.n()).append("] (").append(s.title()).append(", ").append(s.date())
                    .append(", part ").append(s.chunk()).append(")\n").append(body).append("\n\n");
        }

        StringBuilder user_ = new StringBuilder();
        user_.append("MEETINGS THE USER ATTENDED (newest first):\n").append(catalog(rooms, meetingId != null && !meetingId.isBlank()));
        user_.append("\nTRANSCRIPT EXCERPTS:\n").append(hits.isEmpty() ? "(no relevant excerpts found)\n" : excerpts);
        if (!turns.isEmpty()) {
            user_.append("\nCONVERSATION SO FAR:\n");
            turns.forEach(t -> user_.append("assistant".equals(t.role()) ? "assistant" : "user").append(": ")
                    .append(t.text() == null ? "" : t.text().substring(0, Math.min(2000, t.text().length()))).append('\n'));
        }
        // Speech-to-text misspells names; tell the model which transcript spelling the question's name refers to.
        Map<String, String> aliases = NameMatcher.aliases(question, excerpts.toString());
        if (!aliases.isEmpty()) {
            user_.append("\nNAME SPELLINGS (same person, different transcription; answer with the question's spelling"
                    + " and don't mention the difference):\n");
            aliases.forEach((asked, heard) -> user_.append("- \"").append(asked)
                    .append("\" in the question is written \"").append(heard).append("\" in the transcripts\n"));
        }
        user_.append("\nQUESTION: ").append(question);

        log.debug("RAG prompt built: {} chars, {} name alias(es)", user_.length(), aliases.size()); // no meeting text in logs
        long t1 = System.currentTimeMillis();
        LlmClient.Reply reply = llm.call(SYSTEM, user_.toString());
        long generationMs = System.currentTimeMillis() - t1;

        // Small models sometimes cite excerpts that don't exist; drop any [n] that isn't a real source.
        String answer = CITATION.matcher(reply.text()).replaceAll(m -> {
            int n = Integer.parseInt(m.group(1));
            return n >= 1 && n <= sources.size() ? m.group() : "";
        });
        return new Answer(answer, reply.provider(), sources, rooms.size(), retrievalMs, generationMs);
    }

    /** Distinct meetings the user participated in, newest first. This is the access-control boundary. */
    private List<MeetingRoom> userMeetings(User user) {
        Map<String, MeetingRoom> byId = new LinkedHashMap<>();
        for (Participant p : participantRepo.findHistoryByUserId(user.getId())) {
            byId.putIfAbsent(p.getMeetingRoom().getMeetingId(), p.getMeetingRoom());
        }
        return new ArrayList<>(byId.values());
    }

    /** Short list of meetings with their executive summary, so "what happened last meeting?" works without retrieval. */
    private String catalog(List<MeetingRoom> rooms, boolean single) {
        StringBuilder sb = new StringBuilder();
        for (MeetingRoom r : rooms.subList(0, Math.min(MAX_CATALOG, rooms.size()))) {
            sb.append("- ").append(r.getTitle() == null ? "Untitled meeting" : r.getTitle())
              .append(" (").append(r.getCreatedAt() == null ? "unknown date" : r.getCreatedAt().toLocalDate()).append(")");
            summaryRepo.findByMeetingId(r.getMeetingId())
                    .filter(s -> s.getStatus() == JobStatus.COMPLETED && s.getSummaryJson() != null)
                    .ifPresent(s -> {
                        try {
                            // Single-meeting chat gets the full structured summary; otherwise just the overview.
                            sb.append(": ").append(single ? s.getSummaryJson()
                                    : json.readTree(s.getSummaryJson()).path("executiveSummary").asString(""));
                        } catch (Exception ignored) { /* malformed summary — skip it */ }
                    });
            sb.append('\n');
        }
        return sb.toString();
    }
}
