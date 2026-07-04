import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, type Variants } from "framer-motion";
import {
  ArrowRight,
  Sparkles,
  CalendarClock,
  FileText,
  CheckCircle2,
  Hourglass,
  Crown,
  Video,
  Clock,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { PageTransition } from "@/components/layout/PageTransition";
import { CreateRoomDialog } from "@/components/dashboard/CreateRoomDialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/store";
import { useLiveKit } from "@/hooks/useLiveKit";
import { meetingApi, type MeetingHistoryItem } from "@/api/meeting.api";

const listVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};
const rowVariant: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
};

export default function Dashboard() {
  const { user } = useAppSelector((state) => state.auth);
  const { joinRoom, isJoining } = useLiveKit();
  const navigate = useNavigate();
  const [quickJoinId, setQuickJoinId] = useState("");

  const [history, setHistory] = useState<MeetingHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await meetingApi.getHistory();
        if (active) setHistory(data);
      } catch {
        /* surfaced by axios interceptor */
      } finally {
        if (active) setLoadingHistory(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleQuickJoin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = quickJoinId.trim();
      if (!trimmed) return;
      await joinRoom(trimmed);
    },
    [quickJoinId, joinRoom]
  );

  const hours = new Date().getHours();
  const greeting =
    hours < 12 ? "Good morning" : hours < 18 ? "Good afternoon" : "Good evening";

  const recent = [...history]
    .sort((a, b) => +new Date(b.joinedAt) - +new Date(a.joinedAt))
    .slice(0, 4);
  const stats = {
    total: history.length,
    summaries: history.filter((m) => m.summaryStatus === "COMPLETED").length,
    hosted: history.filter((m) => m.role === "HOST").length,
  };

  return (
    <PageTransition>
      <Navbar />

      <main className="relative min-h-[calc(100vh-4rem)] overflow-hidden">
        {/* Atmosphere */}
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(45% 35% at 80% 0%, rgba(91,75,229,0.14), transparent 70%)," +
                "radial-gradient(40% 40% at 10% 30%, rgba(168,85,247,0.08), transparent 70%)",
            }}
          />
        </div>

        <div className="container space-y-10 py-10">
          {/* ── Greeting ── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <h1 className="ms-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
              {greeting}, {user?.displayName?.split(" ")[0] ?? "there"}
            </h1>
            <p className="mt-1.5 text-lg text-slate-300/70">
              Spin up a room or jump back into a conversation.
            </p>
          </motion.div>

          {/* ── Actions ── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="grid gap-4 lg:grid-cols-3"
          >
            {/* Start a meeting */}
            <div
              className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/10 p-6"
              style={{
                background:
                  "linear-gradient(160deg, rgba(91,75,229,0.18), rgba(124,58,237,0.05) 60%, transparent), rgba(255,255,255,0.02)",
                boxShadow: "0 30px 70px -38px rgba(91,75,229,0.55)",
              }}
            >
              <div
                aria-hidden
                className="absolute -right-12 -top-16 h-44 w-44 rounded-full blur-3xl"
                style={{ background: "radial-gradient(circle, rgba(124,58,237,0.35), transparent 70%)" }}
              />
              <div className="relative mb-6">
                <div
                  className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                  style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
                >
                  <Video className="h-5 w-5" />
                </div>
                <h2 className="ms-display text-xl font-semibold tracking-[-0.01em]">
                  Start a meeting
                </h2>
                <p className="mt-1 text-sm leading-[1.6] text-slate-300/70">
                  Create a room and host instantly — you&apos;ll get a link to share.
                </p>
              </div>
              <div className="relative">
                <CreateRoomDialog />
              </div>
            </div>

            {/* Join a meeting (merged: dialog + quick join into one) */}
            <div className="relative flex flex-col justify-between rounded-3xl border border-white/[0.07] bg-white/[0.025] p-6 lg:col-span-2">
              <div className="mb-6 flex items-start gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
                  <ArrowRight className="h-5 w-5 text-violet-300" />
                </div>
                <div>
                  <h2 className="ms-display text-xl font-semibold tracking-[-0.01em]">
                    Join a meeting
                  </h2>
                  <p className="mt-1 text-sm leading-[1.6] text-slate-300/70">
                    Paste the meeting ID someone shared and jump straight in.
                  </p>
                </div>
              </div>

              <form onSubmit={handleQuickJoin} className="flex flex-col gap-2.5 sm:flex-row">
                <Input
                  placeholder="abc-defg-hij"
                  value={quickJoinId}
                  onChange={(e) =>
                    setQuickJoinId(
                      e.target.value.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase()
                    )
                  }
                  disabled={isJoining}
                  className="flex-1 border-white/10 bg-white/[0.03] font-mono tracking-wide focus-visible:ring-violet-500/60 focus-visible:ring-offset-transparent"
                />
                <Button
                  type="submit"
                  size="lg"
                  disabled={isJoining || !quickJoinId.trim()}
                  className="shrink-0 gap-2 border-0 text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:translate-y-0 disabled:opacity-60"
                  style={{
                    background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                    boxShadow:
                      "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 30px -12px rgba(91,75,229,0.7)",
                  }}
                >
                  {isJoining ? "Joining…" : "Join"}
                  {!isJoining && <ArrowRight className="h-4 w-4" />}
                </Button>
              </form>
            </div>
          </motion.div>

          {/* ── Stats ── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18, duration: 0.5 }}
            className="grid grid-cols-3 gap-3 sm:gap-4"
          >
            <StatTile icon={<CalendarClock className="h-4 w-4" />} label="Meetings" value={stats.total} />
            <StatTile icon={<Sparkles className="h-4 w-4" />} label="AI summaries" value={stats.summaries} />
            <StatTile icon={<Crown className="h-4 w-4" />} label="Hosted" value={stats.hosted} />
          </motion.div>

          {/* ── Recent meetings ── */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.26, duration: 0.5 }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="ms-display text-xl font-semibold tracking-[-0.01em]">
                Recent meetings
              </h2>
              {history.length > 0 && (
                <button
                  onClick={() => navigate("/meeting/history")}
                  className="text-sm font-medium text-violet-300 underline-offset-4 transition-colors hover:text-violet-200 hover:underline focus-visible:outline-none focus-visible:underline"
                >
                  View all
                </button>
              )}
            </div>

            {loadingHistory ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-[72px] animate-pulse rounded-2xl border border-white/5 bg-white/[0.02]"
                  />
                ))}
              </div>
            ) : recent.length === 0 ? (
              <EmptyState />
            ) : (
              <motion.div
                variants={listVariants}
                initial="hidden"
                animate="show"
                className="space-y-3"
              >
                {recent.map((m) => (
                  <RecentRow
                    key={`${m.meetingId}-${m.joinedAt}`}
                    meeting={m}
                    onView={() => navigate(`/meeting/${m.meetingId}/summary`)}
                  />
                ))}
              </motion.div>
            )}
          </motion.section>
        </div>
      </main>
    </PageTransition>
  );
}

/* ── Sub-components ── */

function StatTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-slate-300/60">
        <span className="text-violet-300">{icon}</span>
        <span className="text-xs font-medium sm:text-sm">{label}</span>
      </div>
      <div className="ms-display mt-2 text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
        {value}
      </div>
    </div>
  );
}

function summaryPill(status: MeetingHistoryItem["summaryStatus"]) {
  switch (status) {
    case "COMPLETED":
      return { cls: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300", icon: <CheckCircle2 className="h-3 w-3" />, text: "Summary ready" };
    case "PROCESSING":
    case "PENDING":
      return { cls: "border-amber-400/20 bg-amber-400/10 text-amber-300", icon: <Hourglass className="h-3 w-3" />, text: "Summarizing" };
    case "FAILED":
      return { cls: "border-rose-400/20 bg-rose-400/10 text-rose-300", icon: <Clock className="h-3 w-3" />, text: "No summary" };
    default:
      return { cls: "border-white/10 bg-white/[0.04] text-slate-400", icon: <Clock className="h-3 w-3" />, text: "No summary" };
  }
}

function formatWhen(dateStr: string | null) {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

function RecentRow({
  meeting,
  onView,
}: {
  meeting: MeetingHistoryItem;
  onView: () => void;
}) {
  const pill = summaryPill(meeting.summaryStatus);
  const summaryViewable =
    meeting.summaryStatus === "COMPLETED" ||
    meeting.summaryStatus === "PROCESSING" ||
    meeting.summaryStatus === "PENDING";

  return (
    <motion.div
      variants={rowVariant}
      className="group flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition-colors duration-200 hover:border-violet-400/25"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
        <FileText className="h-5 w-5 text-violet-300" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium">{meeting.title || "Untitled meeting"}</p>
          {meeting.role === "HOST" && (
            <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/20 bg-violet-400/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-200">
              <Crown className="h-2.5 w-2.5" /> Host
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400/70">
          <span>{formatWhen(meeting.joinedAt)}</span>
          <span className="text-white/15">•</span>
          <span className="truncate font-mono">{meeting.meetingId}</span>
        </div>
      </div>

      <span
        className={`hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex ${pill.cls}`}
      >
        {pill.icon}
        {pill.text}
      </span>

      {summaryViewable && (
        <Button
          size="sm"
          variant="outline"
          onClick={onView}
          className="shrink-0 border-white/10 bg-white/[0.03] transition-colors hover:border-violet-400/30 hover:bg-violet-500/10 hover:text-white"
        >
          View
        </Button>
      )}
    </motion.div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-14 text-center">
      <div
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-white"
        style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
      >
        <Sparkles className="h-6 w-6" />
      </div>
      <h3 className="ms-display text-lg font-semibold">No meetings yet</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-[1.6] text-slate-300/65">
        Start your first meeting above. When it ends, your AI summary with
        decisions, action items, and key points shows up right here.
      </p>
    </div>
  );
}
