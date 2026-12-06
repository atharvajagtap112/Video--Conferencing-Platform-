package com.atharva.backend.ai.service;

import java.util.List;

public interface LocalWhisperService {

    /** A stretch of speech, in seconds from the start of the recording. */
    record Segment(double start, double end, String text) {}

    List<Segment> transcribe(String audioFilePath);
}
