package com.atharva.backend.ai.service;

import com.atharva.backend.ai.service.LocalWhisperService.Segment;
import com.atharva.backend.ai.service.MeetingAiPipelineService.Track;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Each participant uploads only their own mic; the transcript must interleave them by real time, with names. */
class TranscriptMergeTest {

    private static final Instant T0 = Instant.parse("2026-12-05T10:00:00Z");

    @Test
    void interleavesSpeakersByTimeAndJoinsConsecutiveSegments() {
        Track rohit = new Track("Rohit", T0, List.of(
                new Segment(0, 3, "Hi John, thanks for joining."),
                new Segment(3, 5, "Lila is with me."),
                new Segment(20, 24, "The contract is twenty five thousand dollars.")));
        // Leela joined 10 s after Rohit started recording: her 2 s mark is 12 s on Rohit's clock.
        Track leela = new Track("Leela", T0.plusSeconds(10), List.of(
                new Segment(2, 6, "One risk I want to flag is scope creep."),
                new Segment(30, 31, " ")));

        assertEquals("""
                Rohit: Hi John, thanks for joining. Lila is with me.
                Leela: One risk I want to flag is scope creep.
                Rohit: The contract is twenty five thousand dollars.""",
                MeetingAiPipelineService.buildTranscript(List.of(leela, rohit)));
    }

    @Test
    void silentMeetingGivesEmptyTranscript() {
        assertEquals("", MeetingAiPipelineService.buildTranscript(List.of(new Track("Anita", T0, List.of()))));
    }
}
