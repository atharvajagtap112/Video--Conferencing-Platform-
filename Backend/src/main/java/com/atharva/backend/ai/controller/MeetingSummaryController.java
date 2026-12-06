package com.atharva.backend.ai.controller;

import com.atharva.backend.ai.model.JobStatus;
import com.atharva.backend.ai.model.MeetingSummary;
import com.atharva.backend.ai.repository.MeetingSummaryRepository;
import com.atharva.backend.auth.entity.User;
import com.atharva.backend.repository.ParticipantRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A meeting's AI summary, readable only by people who were in that meeting. */
@RestController
@RequestMapping("/api/meetings/{meetingId}/summary")
public class MeetingSummaryController {

    private final MeetingSummaryRepository repo;
    private final ParticipantRepository participants;

    public MeetingSummaryController(MeetingSummaryRepository repo, ParticipantRepository participants) {
        this.repo = repo;
        this.participants = participants;
    }

    @GetMapping("/status")
    public Status status(@AuthenticationPrincipal User user, @PathVariable String meetingId) {
        checkAccess(user, meetingId);
        return repo.findByMeetingId(meetingId)
                .map(row -> new Status(row.getStatus().name(), row.getErrorMessage() == null ? "OK" : row.getErrorMessage()))
                .orElse(new Status("PENDING", "Not started"));
    }

    @GetMapping
    public ResponseEntity<String> get(@AuthenticationPrincipal User user, @PathVariable String meetingId) {
        checkAccess(user, meetingId);
        MeetingSummary row = repo.findByMeetingId(meetingId).orElseThrow(); // → 404
        if (row.getStatus() != JobStatus.COMPLETED) {
            return ResponseEntity.badRequest().body("{\"error\":\"Summary not ready\"}");
        }
        return ResponseEntity.ok().header("Content-Type", "application/json").body(row.getSummaryJson());
    }

    private void checkAccess(User user, String meetingId) {
        if (!participants.isMember(user.getUsername(), meetingId)) {
            throw new SecurityException("You were not a participant in this meeting");
        }
    }

    record Status(String status, String message) {}
}
