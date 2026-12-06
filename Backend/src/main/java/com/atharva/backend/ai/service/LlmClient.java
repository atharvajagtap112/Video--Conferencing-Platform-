package com.atharva.backend.ai.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * One entry point for every LLM call in the app.
 * Local Ollama model first; if it errors (not running, model missing, out of memory)
 * the same prompt goes to Groq (OpenAI-compatible API, configured via spring.ai.openai.*).
 *
 * Messages are built directly (not via ChatClient templates) so transcripts / JSON
 * containing { } are never treated as template placeholders.
 */
@Component
@Slf4j
public class LlmClient {

    public record Reply(String text, String provider) {}

    private final ChatModel local;
    private final ChatModel groq;

    public LlmClient(OllamaChatModel local, OpenAiChatModel groq) {
        this.local = local;
        this.groq = groq;
    }

    public Reply call(String system, String user) {
        Prompt prompt = new Prompt(List.of(new SystemMessage(system), new UserMessage(user)));
        try {
            return new Reply(text(local, prompt), "ollama");
        } catch (Exception e) {
            log.warn("Ollama failed ({}), falling back to Groq", e.getMessage());
            return new Reply(text(groq, prompt), "groq");
        }
    }

    private static String text(ChatModel model, Prompt prompt) {
        String out = model.call(prompt).getResult().getOutput().getText();
        // Reasoning models (qwen3 thinking variants) may put their reasoning inline before </think>: keep only the answer.
        if (out != null && out.contains("</think>")) out = out.substring(out.lastIndexOf("</think>") + "</think>".length());
        if (out == null || out.isBlank()) throw new IllegalStateException("Empty response from model");
        return out.strip();
    }
}
