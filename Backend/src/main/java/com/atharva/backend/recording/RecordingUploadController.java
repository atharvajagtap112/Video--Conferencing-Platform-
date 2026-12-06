package com.atharva.backend.recording;

import com.atharva.backend.ai.service.MeetingAiPipelineService;
import com.atharva.backend.auth.entity.User;
import com.atharva.backend.repository.MeetingRoomRepository;
import com.atharva.backend.repository.ParticipantRepository;
import com.atharva.backend.room.entity.MeetingRoom;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Each participant's browser uploads its own microphone when they leave; this kicks off transcription → summary → RAG indexing.
 */
@RestController
@RequestMapping("/api/recordings")
@Slf4j
public class RecordingUploadController {

    /** Same shape RoomService.generateMeetingId() produces: xxx-xxxx-xxx (hex). */
    private static final Pattern MEETING_ID = Pattern.compile("^[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{3}$");
    private static final Duration MAX_RECORDING = Duration.ofHours(24);
    private static final Set<String> AUDIO_EXTENSIONS = Set.of("webm", "ogg", "wav", "mp3", "m4a", "mp4");

    @Value("${recording.output.dir}")
    private String outputDir;

    private final MeetingAiPipelineService aiPipelineService;
    private final MeetingRoomRepository roomRepository;
    private final ParticipantRepository participantRepository;

    public RecordingUploadController(MeetingAiPipelineService aiPipelineService,
                                     MeetingRoomRepository roomRepository,
                                     ParticipantRepository participantRepository) {
        this.aiPipelineService = aiPipelineService;
        this.roomRepository = roomRepository;
        this.participantRepository = participantRepository;
    }

    @PostMapping("/upload")
    public ResponseEntity<String> uploadRecording(
            @AuthenticationPrincipal User user,
            @RequestParam("audio") MultipartFile audioFile,
            @RequestParam("meetingId") String meetingId,
            // How long ago (browser clock) this recording started. A duration, so browser clock skew doesn't matter.
            @RequestParam(value = "startedMsAgo", defaultValue = "0") long startedMsAgo
    ) {
        Instant startedAt = Instant.now().minusMillis(Math.max(0L, Math.min(startedMsAgo, MAX_RECORDING.toMillis())));
        // meetingId becomes part of a file path: only accept the exact generated format.
        if (!MEETING_ID.matcher(meetingId).matches()) {
            throw new IllegalArgumentException("Invalid meeting ID");
        }
        MeetingRoom room = roomRepository.findByMeetingId(meetingId)
                .orElseThrow(() -> new IllegalArgumentException("Room not found: " + meetingId));
        if (!participantRepository.existsByUserAndMeetingRoom(user, room)) {
            throw new SecurityException("Only participants of this meeting can upload its recording");
        }

        try {
            log.info("Received recording upload for meeting {}: {} ({} MB)",
                    meetingId, audioFile.getOriginalFilename(), audioFile.getSize() / 1024.0 / 1024.0);

            Path dir = Paths.get(outputDir).toAbsolutePath().normalize();
            Files.createDirectories(dir);
            // One file per upload: every participant uploads their own microphone, possibly more than once.
            Path target = dir.resolve(meetingId + "_" + user.getId() + "_" + System.currentTimeMillis() + "."
                    + audioExtension(audioFile.getOriginalFilename())).normalize();
            if (!target.startsWith(dir)) {
                throw new IllegalArgumentException("Invalid recording path");
            }
            Files.copy(audioFile.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            log.info("Recording saved: {}", target);

            String speaker = user.getDisplayName() != null && !user.getDisplayName().isBlank()
                    ? user.getDisplayName() : user.getUsername();
            aiPipelineService.run(meetingId, user.getId(), speaker, startedAt, target.toString());
            return ResponseEntity.ok("Recording uploaded successfully");
        } catch (IOException e) {
            log.error("Failed to upload recording for meeting {}", meetingId, e);
            return ResponseEntity.status(500).body("Upload failed: " + e.getMessage());
        }
    }

    private static String audioExtension(String filename) {
        if (filename == null) return "webm";
        int dot = filename.lastIndexOf('.');
        String ext = dot > 0 ? filename.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
        return AUDIO_EXTENSIONS.contains(ext) ? ext : "webm";
    }
}
