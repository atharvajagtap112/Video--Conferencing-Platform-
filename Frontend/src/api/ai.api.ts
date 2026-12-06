import api from "./axios";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AskSource {
  n: number;
  meetingId: string;
  title: string;
  date: string;
  chunk: number;
  score: number;
  snippet: string;
}

export interface AskAnswer {
  answer: string;
  provider: "ollama" | "groq" | "none";
  sources: AskSource[];
  meetingsSearched: number;
  retrievalMs: number;
  generationMs: number;
}

export const aiApi = {
  ask: async (question: string, history: ChatTurn[], meetingId?: string): Promise<AskAnswer> =>
    // Longer than the 15s default: local model can take up to 120s (backend timeout) before Groq answers
    (await api.post("/api/ai/ask", { question, history, meetingId }, { timeout: 150_000 })).data,
};
