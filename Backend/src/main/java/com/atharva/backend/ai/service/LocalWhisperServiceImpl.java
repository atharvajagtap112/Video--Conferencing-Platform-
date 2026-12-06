package com.atharva.backend.ai.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.core.type.TypeReference;

/**
 * Runs the local faster-whisper Python script to transcribe audio.
 * The whisper.command property is a format string containing %s
 * which is replaced with the audio file path at runtime.
 */
@Service
@Slf4j
public class LocalWhisperServiceImpl implements LocalWhisperService {

    @Value("${whisper.command}")
    private String whisperCommand;

    /** Maximum time to wait for whisper to finish (minutes) */
    private static final int TIMEOUT_MINUTES = 30;

    private final JsonMapper json;

    public LocalWhisperServiceImpl(JsonMapper json) {
        this.json = json;
    }

    @Override
    public List<Segment> transcribe(String audioFilePath) {
        Path segmentsFile = Path.of(audioFilePath + ".json");
        try {
            // Replace %s placeholder with the actual audio file path; the script writes timed segments to the JSON file
            String cmd = String.format(whisperCommand, audioFilePath) + " --output_json \"" + segmentsFile + "\"";
            log.info("Running whisper command: {}", cmd);

            // cmd /c drops the first and last quote of a line with several quoted paths: wrap it so those are the extra pair.
            // Linux (Docker) runs it through sh instead.
            boolean windows = System.getProperty("os.name").toLowerCase().contains("win");
            Process p = (windows ? new ProcessBuilder("cmd", "/c", "\"" + cmd + "\"") : new ProcessBuilder("sh", "-c", cmd))
                    .redirectErrorStream(true)
                    .start();

            // Read output in a separate step to avoid deadlock on large outputs
            String output = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);

            boolean finished = p.waitFor(TIMEOUT_MINUTES, TimeUnit.MINUTES);
            if (!finished) {
                p.destroyForcibly();
                throw new RuntimeException("Whisper process timed out after " + TIMEOUT_MINUTES + " minutes");
            }

            int exitCode = p.exitValue();
            if (exitCode != 0) {
                log.error("Whisper exited with code {} — output: {}", exitCode, output);
                throw new RuntimeException("Whisper process failed (exit=" + exitCode + "): " + output);
            }

            var out = json.readTree(Files.readString(segmentsFile, StandardCharsets.UTF_8));
            List<Segment> segments = json.convertValue(out.get("segments"), new TypeReference<List<Segment>>() {});
            log.info("Whisper returned {} segments", segments.size());
            return segments;

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Whisper transcription was interrupted", e);
        } catch (Exception e) {
            log.error("Local whisper transcription error for {}", audioFilePath, e);
            throw new RuntimeException("Local whisper transcription error: " + e.getMessage(), e);
        } finally {
            try { Files.deleteIfExists(segmentsFile); } catch (Exception ignored) { }
        }
    }
}