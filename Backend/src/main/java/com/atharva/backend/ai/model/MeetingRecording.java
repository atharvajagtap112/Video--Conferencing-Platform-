package com.atharva.backend.ai.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** One upload of one participant's microphone during a meeting, already transcribed. */
@Entity
@Table(name = "meeting_recordings")
@Getter @Setter
public class MeetingRecording {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "meeting_id", nullable = false, length = 64)
    private String meetingId;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false)
    private String speaker;

    /** When this speaker's recording started, on the server's clock. */
    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    /** Whisper segments as JSON: [{"start":1.2,"end":3.4,"text":"..."}], seconds from startedAt. */
    @Column(name = "segments_json", nullable = false, columnDefinition = "TEXT")
    private String segmentsJson;

    @Column(name = "recording_path", columnDefinition = "TEXT")
    private String recordingPath;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
