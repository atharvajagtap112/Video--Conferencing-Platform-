import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Video, Sparkles, CheckCircle2, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

const VIOLET = "#5b4be5";

/**
 * Branded two-panel shell for the auth screens.
 * Left: violet brand panel with the product promise (desktop only).
 * Right: the form (passed as children), centered.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-hidden lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Ambient atmosphere across the whole screen */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 45% at 18% 20%, rgba(91,75,229,0.20), transparent 70%)," +
              "radial-gradient(45% 45% at 85% 80%, rgba(168,85,247,0.12), transparent 70%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.035] mix-blend-screen"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          }}
        />
      </div>

      {/* ── Brand panel (desktop) ── */}
      <motion.aside
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 p-12 lg:flex"
        style={{
          background:
            "linear-gradient(165deg, rgba(91,75,229,0.16), rgba(124,58,237,0.05) 55%, transparent), rgba(255,255,255,0.015)",
        }}
      >
        <div
          aria-hidden
          className="absolute -left-24 -top-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(124,58,237,0.30), transparent 70%)" }}
        />

        <Link to="/" className="relative flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
          >
            <Video className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight">
            Meet<span style={{ color: "#a78bfa" }}>Space</span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <h2 className="ms-display text-4xl font-bold leading-[1.1] tracking-[-0.03em]">
            Meetings that take
            <br />
            their own{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "linear-gradient(105deg, #8b7bff, #e879f9)" }}
            >
              notes.
            </span>
          </h2>
          <p className="mt-5 text-[15px] leading-[1.7] text-slate-300/75">
            Join MeetSpace and let AI handle the summary, decisions, and action
            items — so you can stay present in the conversation.
          </p>

          {/* AI summary teaser card */}
          <div
            className="mt-9 w-72 rounded-2xl border border-white/10 bg-[#14121f]/70 p-4 backdrop-blur-xl"
            style={{ boxShadow: "0 24px 60px -24px rgba(8,6,30,0.9)" }}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-violet-200">
              <Sparkles className="h-3.5 w-3.5" style={{ color: VIOLET }} />
              AI summary ready
            </div>
            <div className="mt-3 space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-white/10" />
              <div className="h-1.5 w-4/5 rounded-full bg-white/10" />
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-300">
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              3 action items assigned
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-400/70">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: "#a78bfa" }} />
          End-to-end encrypted — invite-only rooms
        </div>
      </motion.aside>

      {/* ── Form panel ── */}
      <div className="relative flex min-h-screen items-center justify-center px-5 py-12 lg:min-h-0">
        <div className="w-full max-w-md">
          {/* compact logo for mobile (brand panel hidden) */}
          <Link
            to="/"
            className="mb-8 flex items-center justify-center gap-2.5 lg:hidden"
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
            >
              <Video className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight">
              Meet<span style={{ color: "#a78bfa" }}>Space</span>
            </span>
          </Link>

          {children}
        </div>
      </div>
    </main>
  );
}
