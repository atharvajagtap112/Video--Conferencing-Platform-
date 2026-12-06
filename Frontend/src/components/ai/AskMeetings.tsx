import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowUp, Loader2, Sparkles } from "lucide-react";
import { aiApi, type AskAnswer, type ChatTurn } from "@/api/ai.api";

const VIOLET = "#6d5cf0";
const LILAC = "#a78bfa";

type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; data?: AskAnswer; error?: boolean };

const ALL_SUGGESTIONS = [
  "What did we decide in my last meeting?",
  "List every action item assigned to me",
  "Which meetings talked about deadlines?",
];
const ONE_SUGGESTIONS = [
  "What were the main decisions?",
  "Who owns which action items?",
  "Were any risks raised?",
];

/** Renders **bold**, "- " bullets and [n] citation chips. Deliberately tiny — not a markdown engine. */
function AnswerText({ text, onCite, active }: { text: string; onCite: (n: number) => void; active: number | null }) {
  const inline = (line: string, key: string): ReactNode[] =>
    line.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
      const cite = part.match(/^\[(\d+)\]$/);
      if (cite) {
        const n = Number(cite[1]);
        return (
          <button
            key={`${key}-${i}`}
            type="button"
            onClick={() => onCite(n)}
            aria-label={`Show source ${n}`}
            className="mx-0.5 inline-flex h-[1.15rem] min-w-[1.15rem] -translate-y-px items-center justify-center rounded-md px-1 align-middle text-[0.7rem] font-semibold tabular-nums transition-[transform,background-color] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a78bfa] active:translate-y-0"
            style={{
              background: active === n ? VIOLET : "rgba(167,139,250,0.16)",
              color: active === n ? "#fff" : LILAC,
            }}
          >
            {n}
          </button>
        );
      }
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong>;
      return <Fragment key={`${key}-${i}`}>{part}</Fragment>;
    });

  const lines = text.split("\n").filter((l) => l.trim());
  return (
    <div className="space-y-2 leading-[1.7]">
      {lines.map((l, i) => {
        const bullet = l.match(/^\s*[-*•]\s+(.*)/);
        return bullet ? (
          <div key={i} className="flex gap-2.5 pl-1">
            <span className="mt-[0.7em] h-1 w-1 shrink-0 rounded-full" style={{ background: LILAC }} />
            <span>{inline(bullet[1] ?? "", `l${i}`)}</span>
          </div>
        ) : (
          <p key={i}>{inline(l, `l${i}`)}</p>
        );
      })}
    </div>
  );
}

function Sources({ data, active, setActive }: { data: AskAnswer; active: number | null; setActive: (n: number | null) => void }) {
  if (!data.sources.length) return null;
  return (
    <div className="mt-4 space-y-2">
      <p className="text-xs text-muted-foreground">
        From {data.sources.length} transcript excerpt{data.sources.length > 1 ? "s" : ""} across {data.meetingsSearched} meeting
        {data.meetingsSearched > 1 ? "s" : ""}
      </p>
      {data.sources.map((s) => {
        const on = active === s.n;
        return (
          <button
            key={s.n}
            id={`src-${s.n}`}
            type="button"
            onClick={() => setActive(on ? null : s.n)}
            className="block w-full rounded-xl border p-3 text-left transition-[border-color,background-color] duration-150 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a78bfa] active:bg-white/[0.08]"
            style={{
              borderColor: on ? "rgba(167,139,250,0.55)" : "rgba(255,255,255,0.08)",
              background: on ? "rgba(109,92,240,0.10)" : "rgba(255,255,255,0.025)",
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums"
                style={{ background: on ? VIOLET : "rgba(167,139,250,0.16)", color: on ? "#fff" : LILAC }}
              >
                {s.n}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                <Link
                  to={`/meeting/${s.meetingId}/summary`}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a78bfa]"
                >
                  {s.title}
                </Link>
                <span className="ml-2 font-normal text-muted-foreground">
                  {s.date}, part {s.chunk}
                </span>
              </span>
              {/* Similarity score: cosine similarity of question vs. this excerpt */}
              <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground" title="How closely this excerpt matches your question">
                <span className="h-1 w-12 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full" style={{ width: `${Math.round(s.score * 100)}%`, background: LILAC }} />
                </span>
                {Math.round(s.score * 100)}%
              </span>
            </div>
            {on && <p className="mt-2.5 pl-9 text-sm leading-[1.7] text-muted-foreground">{s.snippet}</p>}
          </button>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Answered by {data.provider === "groq" ? "Groq (local model was unavailable)" : data.provider === "ollama" ? "local model" : "MeetSpace"} in{" "}
        {((data.retrievalMs + data.generationMs) / 1000).toFixed(1)}s, {data.retrievalMs} ms of it searching
      </p>
    </div>
  );
}

export function AskMeetings({ meetingId, compact = false }: { meetingId?: string; compact?: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState<{ msg: number; n: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [messages.length, loading, reduce]);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || loading) return;
    const history: ChatTurn[] = messages
      .filter((m) => !(m.role === "assistant" && m.error))
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setLoading(true);
    try {
      const data = await aiApi.ask(question, history, meetingId);
      setMessages((m) => [...m, { role: "assistant", text: data.answer, data }]);
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: unknown } };
      const text =
        err.response?.status === 403
          ? "You can only ask about meetings you joined."
          : "Couldn't reach the assistant. Check that the backend is running, then ask again.";
      setMessages((m) => [...m, { role: "assistant", text, error: true }]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = meetingId ? ONE_SUGGESTIONS : ALL_SUGGESTIONS;

  return (
    <div className="flex h-full flex-col">
      <div className={`flex-1 space-y-6 overflow-y-auto ${compact ? "max-h-[28rem] pr-1" : ""}`}>
        {messages.length === 0 && (
          <div className="space-y-4 py-2">
            <p className="max-w-prose text-sm leading-[1.7] text-muted-foreground">
              {meetingId
                ? "Ask anything about this meeting. Answers quote the transcript, and each numbered chip opens the part it came from."
                : "Ask anything about meetings you've joined. Answers quote the transcripts, and each numbered chip opens the part it came from."}
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-sm transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a78bfa] active:translate-y-0"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m, i) =>
            m.role === "user" ? (
              <motion.div
                key={i}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-[0.95rem] text-white"
                style={{ background: `linear-gradient(150deg, ${VIOLET}, #4f3fd6)`, boxShadow: "0 6px 20px -10px rgba(109,92,240,0.7)" }}
              >
                {m.text}
              </motion.div>
            ) : (
              <motion.div key={i} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                <div
                  className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: m.error ? "rgba(248,113,113,0.12)" : "rgba(167,139,250,0.14)" }}
                >
                  <Sparkles className="h-3.5 w-3.5" style={{ color: m.error ? "#f87171" : LILAC }} />
                </div>
                <div className="min-w-0 flex-1 text-[0.95rem]">
                  {m.error ? (
                    <p className="leading-[1.7] text-red-300">{m.text}</p>
                  ) : (
                    <>
                      <AnswerText
                        text={m.text}
                        active={active?.msg === i ? active.n : null}
                        onCite={(n) => {
                          setActive({ msg: i, n });
                          requestAnimationFrame(() =>
                            document.getElementById(`src-${n}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" }),
                          );
                        }}
                      />
                      {m.data && (
                        <Sources
                          data={m.data}
                          active={active?.msg === i ? active.n : null}
                          setActive={(n) => setActive(n === null ? null : { msg: i, n })}
                        />
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            ),
          )}
        </AnimatePresence>

        {loading && (
          <div className="flex items-center gap-2 pl-10 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: LILAC }} />
            Searching transcripts
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-5 flex items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2 transition-[border-color] duration-150 focus-within:border-[#a78bfa]/60"
        style={{ boxShadow: "0 1px 0 rgba(255,255,255,0.04) inset, 0 18px 40px -24px rgba(79,63,214,0.55)" }}
      >
        <label htmlFor="ask-input" className="sr-only">
          Question
        </label>
        <textarea
          id="ask-input"
          rows={1}
          maxLength={1000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder={meetingId ? "Ask about this meeting" : "Ask about your meetings"}
          className="max-h-40 min-h-[2.5rem] flex-1 resize-none bg-transparent px-3 py-2 text-[0.95rem] outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Ask"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-[transform,opacity] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a78bfa] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:translate-y-0 disabled:translate-y-0 disabled:opacity-40"
          style={{ background: `linear-gradient(150deg, ${VIOLET}, #4f3fd6)` }}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
