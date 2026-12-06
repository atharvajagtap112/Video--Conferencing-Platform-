package com.atharva.backend.ai.service;

import com.atharva.backend.ai.model.*;
import com.atharva.backend.ai.repository.*;
import com.atharva.backend.ai.service.LocalWhisperService.Segment;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Each participant's browser uploads only its own microphone when they leave. Every upload is transcribed and stored
 * with the speaker's name, then the meeting's transcript is rebuilt from all uploads in time order ("Name: text"),
 * re-indexed for "Ask your meetings" and summarized again, so the last person to leave gets the complete summary.
 */
@Service
@Slf4j
public class MeetingAiPipelineService {

    private final MeetingTranscriptRepository transcriptRepo;
    private final MeetingSummaryRepository summaryRepo;
    private final MeetingRecordingRepository recordingRepo;
    private final LocalWhisperService whisper;
    private final MeetingSummarizer summarizer;
    private final MeetingRagService rag;
    private final JsonMapper json;

    /** Valid, empty summary used when nobody spoke (same JSON shape the summarizer returns). */
    private static final String EMPTY_SUMMARY_JSON = """
            {
              "executiveSummary": "No speech was detected in this meeting, so there is nothing to summarize.",
              "keyPoints": [],
              "decisions": [],
              "actionItems": [],
              "risks": [],
              "openQuestions": [],
              "followUps": []
            }""";

    /** One speaker's upload: where it sits on the meeting's clock and what they said. */
    record Track(String speaker, Instant startedAt, List<Segment> segments) {}

    public MeetingAiPipelineService(MeetingTranscriptRepository transcriptRepo, MeetingSummaryRepository summaryRepo,
                                    MeetingRecordingRepository recordingRepo, LocalWhisperService whisper,
                                    MeetingSummarizer summarizer, MeetingRagService rag, JsonMapper json) {
        this.transcriptRepo = transcriptRepo;
        this.summaryRepo = summaryRepo;
        this.recordingRepo = recordingRepo;
        this.whisper = whisper;
        this.summarizer = summarizer;
        this.rag = rag;
        this.json = json;
    }

    // ponytail: one pipeline at a time across all meetings (the local model runs one request at a time anyway);
    // per-meeting locks if summaries move to a hosted model.
    @Async
    public synchronized void run(String meetingId, Long userId, String speaker, Instant startedAt, String audioFilePath) {
        log.info("AI pipeline started for meeting {} ({}'s recording)", meetingId, speaker);
        MeetingTranscript tr = transcriptRepo.findByMeetingId(meetingId).orElseGet(() -> {
            var x = new MeetingTranscript();
            x.setMeetingId(meetingId);
            return x;
        });
        MeetingSummary sm = summaryRepo.findByMeetingId(meetingId).orElseGet(() -> {
            var x = new MeetingSummary();
            x.setMeetingId(meetingId);
            return x;
        });

        try {
            tr.setStatus(JobStatus.PROCESSING);
            tr = transcriptRepo.save(tr);
            sm.setStatus(JobStatus.PROCESSING);
            sm = summaryRepo.save(sm);

            // ── Step 1: transcribe this speaker and keep their segments ──
            List<Segment> segments = whisper.transcribe(audioFilePath);
            MeetingRecording rec = new MeetingRecording();
            rec.setMeetingId(meetingId);
            rec.setUserId(userId);
            rec.setSpeaker(speaker);
            rec.setStartedAt(startedAt);
            rec.setSegmentsJson(json.writeValueAsString(segments));
            recordingRepo.save(rec);

            // ── Step 2: rebuild the whole meeting's transcript from every upload ──
            List<Track> tracks = recordingRepo.findByMeetingId(meetingId).stream()
                    .map(r -> new Track(r.getSpeaker(), r.getStartedAt(),
                            json.readValue(r.getSegmentsJson(), new TypeReference<List<Segment>>() {})))
                    .toList();
            String transcript = buildTranscript(tracks);
            tr.setTranscriptText(transcript);
            tr.setErrorMessage(null);
            tr.setStatus(JobStatus.COMPLETED);
            transcriptRepo.save(tr);
            log.info("Transcript for meeting {} rebuilt from {} recording(s) — {} chars", meetingId, tracks.size(), transcript.length());

            if (transcript.isBlank()) {
                // Nobody spoke: a valid outcome, not a failure. Skip the LLM.
                sm.setSummaryJson(EMPTY_SUMMARY_JSON);
                sm.setModel("none");
            } else {
                rag.index(meetingId, transcript); // replaces this meeting's earlier chunks; never fails the pipeline
                LlmClient.Reply summary = summarizer.summarize(transcript);
                sm.setSummaryJson(summary.text());
                sm.setModel(summary.provider());
            }
            sm.setErrorMessage(null);
            sm.setStatus(JobStatus.COMPLETED);
            summaryRepo.save(sm);
            log.info("Summary completed for meeting {}", meetingId);
        } catch (Exception e) {
            String err = e.getClass().getSimpleName() + ": " + (e.getMessage() == null ? "Unknown error" : e.getMessage());
            if (err.length() > 500) err = err.substring(0, 500);
            log.error("AI pipeline failed for meeting {}: {}", meetingId, err, e);
            tr.setStatus(JobStatus.FAILED);
            tr.setErrorMessage(err);
            transcriptRepo.save(tr);
            sm.setStatus(JobStatus.FAILED);
            sm.setErrorMessage(err);
            summaryRepo.save(sm);
        } finally {
            try {
                Files.deleteIfExists(Path.of(audioFilePath)); // the segments are kept; the audio isn't needed
            } catch (Exception e) {
                log.warn("Failed to delete recording file {}: {}", audioFilePath, e.getMessage());
            }
        }
    }

    /** Interleaves every speaker's segments by real time; consecutive segments from one speaker become one line. */
    static String buildTranscript(List<Track> tracks) {
        record Line(long at, String speaker, String text) {}
        List<Line> lines = new ArrayList<>();
        for (Track t : tracks) {
            for (Segment s : t.segments()) {
                if (s.text() != null && !s.text().isBlank()) {
                    lines.add(new Line(t.startedAt().toEpochMilli() + Math.round(s.start() * 1000), t.speaker(), s.text().strip()));
                }
            }
        }
        lines.sort(Comparator.comparingLong(Line::at));

        StringBuilder out = new StringBuilder();
        String last = null;
        for (Line l : lines) {
            if (l.speaker().equals(last)) {
                out.append(' ').append(l.text());
            } else {
                if (last != null) out.append('\n');
                out.append(l.speaker()).append(": ").append(l.text());
                last = l.speaker();
            }
        }
        return out.toString();
    }
}
