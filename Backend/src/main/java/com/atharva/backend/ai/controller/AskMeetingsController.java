package com.atharva.backend.ai.controller;

import com.atharva.backend.ai.service.MeetingRagService;
import com.atharva.backend.auth.entity.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * POST /api/ai/ask  — chat over the caller's meetings.
 * meetingId optional: when set, answers are limited to that one meeting.
 */
@RestController
@RequestMapping("/api/ai")
public class AskMeetingsController {

    public record AskRequest(
            @NotBlank @Size(max = 1000) String question,
            String meetingId,
            @Size(max = 20) List<MeetingRagService.Turn> history) {}

    private final MeetingRagService rag;

    public AskMeetingsController(MeetingRagService rag) {
        this.rag = rag;
    }

    @PostMapping("/ask")
    public MeetingRagService.Answer ask(@AuthenticationPrincipal User user, @Valid @RequestBody AskRequest req) {
        return rag.ask(user, req.question().trim(), req.meetingId(), req.history());
    }
}
