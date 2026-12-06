package com.atharva.backend.ai.repository;

import com.atharva.backend.ai.model.MeetingRecording;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MeetingRecordingRepository extends JpaRepository<MeetingRecording, Long> {
    List<MeetingRecording> findByMeetingId(String meetingId);
}
