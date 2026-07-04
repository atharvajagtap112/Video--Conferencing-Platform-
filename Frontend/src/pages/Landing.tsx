import { Link } from "react-router-dom";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, type Variants } from "framer-motion";
import {
  Video,
  Shield,
  Zap,
  Users,
  ArrowRight,
  MonitorUp,
  MessageSquare,
  Sparkles,
  Mic,
  PhoneOff,
  FileText,
  CheckCircle2,
  ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/layout/PageTransition";

/* ── Motion ── */
const container: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.15 },
  },
};

const item: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
};

/* Secondary (non-AI) bento cells reuse the existing copy */
const cells = [
  {
    icon: Shield,
    title: "Private by default",
    description:
      "Every room is encrypted end to end. Only the people you invite can get in.",
    span: "lg:col-span-1",
  },
  {
    icon: Zap,
    title: "Real-time, no lag",
    description: "Conversations feel instant, anywhere in the world.",
    span: "lg:col-span-1",
  },
  {
    icon: Video,
    title: "HD video & audio",
    description:
      "Adaptive quality keeps every face sharp and every voice clear — even on a shaky connection.",
    span: "lg:col-span-2",
  },
  {
    icon: MonitorUp,
    title: "Screen sharing",
    description: "Share a screen, window, or tab in one click.",
    span: "lg:col-span-1",
  },
  {
    icon: MessageSquare,
    title: "In-call chat",
    description: "Links, notes, and reactions in real time.",
    span: "lg:col-span-1",
  },
  {
    icon: Users,
    title: "Scales to 500 people",
    description:
      "From a 1-on-1 to an all-hands — the grid adapts to any group size without breaking a sweat.",
    span: "lg:col-span-2",
  },
];

const VIOLET = "#5b4be5";

/* WebGL hero signature — never on first paint, never on phones / reduced-motion */
const HeroConstellation = lazy(
  () => import("@/components/landing/HeroConstellation")
);

/** True only when the device can comfortably render the 3D scene. */
function useImmersive() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const motionOk = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const sync = () => setOk(wide.matches && motionOk.matches);
    sync();
    wide.addEventListener("change", sync);
    motionOk.addEventListener("change", sync);
    return () => {
      wide.removeEventListener("change", sync);
      motionOk.removeEventListener("change", sync);
    };
  }, []);
  return ok;
}

export default function Landing() {
  const immersive = useImmersive();

  // cursor-driven tilt for the hero mockup
  const tiltX = useSpring(useMotionValue(0), { stiffness: 150, damping: 18 });
  const tiltY = useSpring(useMotionValue(0), { stiffness: 150, damping: 18 });
  const mockupRef = useRef<HTMLDivElement>(null);

  const handleTilt = (e: React.PointerEvent) => {
    const el = mockupRef.current;
    if (!el || !immersive) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    tiltY.set(px * 9);
    tiltX.set(-py * 7);
  };
  const resetTilt = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <PageTransition>
      <main className="relative overflow-hidden">
        {/* ── Atmosphere: layered violet aurora + grain ── */}
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(60% 50% at 50% 0%, rgba(91,75,229,0.18), transparent 70%)," +
                "radial-gradient(40% 40% at 85% 25%, rgba(168,85,247,0.12), transparent 70%)," +
                "radial-gradient(45% 45% at 12% 60%, rgba(56,189,248,0.06), transparent 70%)",
            }}
          />
          {/* SVG grain for depth */}
          <div
            className="absolute inset-0 opacity-[0.035] mix-blend-screen"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
            }}
          />
        </div>

        {/* ── Hero ── */}
        <section className="relative px-6 pt-24 pb-20 sm:pt-32 lg:pt-40">
          {/* WebGL signature: voices flowing into one summary core */}
          {immersive && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-[5]"
              style={{
                maskImage:
                  "radial-gradient(70% 60% at 50% 38%, #000 35%, transparent 78%)",
                WebkitMaskImage:
                  "radial-gradient(70% 60% at 50% 38%, #000 35%, transparent 78%)",
              }}
            >
              <Suspense fallback={null}>
                <HeroConstellation />
              </Suspense>
            </div>
          )}
          <div className="container relative text-center">
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] as const }}
              className="mx-auto max-w-3xl"
            >
              <div
                className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-sm text-violet-200/90 backdrop-blur-md"
                style={{ boxShadow: "0 0 0 1px rgba(91,75,229,0.15), 0 8px 30px -12px rgba(91,75,229,0.5)" }}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: VIOLET }} />
                AI-powered meeting intelligence
              </div>

              <h1 className="ms-display text-balance text-[2.6rem] font-bold leading-[1.05] tracking-[-0.035em] sm:text-6xl lg:text-7xl">
                Meet now.
                <br />
                Let{" "}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      "linear-gradient(105deg, #8b7bff 0%, #a855f7 45%, #e879f9 100%)",
                  }}
                >
                  AI take the notes.
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-xl text-lg leading-[1.7] text-slate-300/80">
                Host crisp, secure video calls — then walk away with the
                summary, decisions, and action items already written. No
                note-taking, no follow-up scramble.
              </p>

              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  asChild
                  className="group h-12 gap-2 border-0 px-8 text-base text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a14]"
                  style={{
                    background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                    boxShadow:
                      "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 34px -10px rgba(91,75,229,0.7)",
                  }}
                >
                  <Link to="/signup">
                    Get started free
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  asChild
                  className="h-12 border-white/15 bg-white/[0.03] px-8 text-base backdrop-blur-md transition-colors duration-200 hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400/50"
                >
                  <Link to="/login">Sign in</Link>
                </Button>
              </div>
            </motion.div>

            {/* Hero mockup */}
            <motion.div
              initial={{ opacity: 0, y: 56 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.85, ease: [0.22, 1, 0.36, 1] as const }}
              className="relative mx-auto mt-20 max-w-5xl"
              style={{ perspective: 1400 }}
            >
            <motion.div
              ref={mockupRef}
              onPointerMove={handleTilt}
              onPointerLeave={resetTilt}
              className="relative"
              style={{
                rotateX: tiltX,
                rotateY: tiltY,
                transformStyle: "preserve-3d",
              }}
            >
              {/* glow under the mockup */}
              <div
                aria-hidden
                className="absolute -inset-x-10 -top-8 bottom-0 -z-10 blur-2xl"
                style={{
                  background:
                    "radial-gradient(50% 60% at 50% 30%, rgba(91,75,229,0.35), transparent 70%)",
                }}
              />
              <div
                className="relative rounded-[1.75rem] border border-white/10 bg-white/[0.04] p-2.5 backdrop-blur-xl"
                style={{
                  boxShadow:
                    "0 1px 0 0 rgba(255,255,255,0.08) inset, 0 40px 80px -32px rgba(8,6,30,0.9)",
                }}
              >
                {/* video grid */}
                <div className="grid aspect-video grid-cols-3 gap-2.5 overflow-hidden rounded-2xl">
                  {[
                    { initials: "AJ", from: "#4f46e5", to: "#7c3aed", speaking: true },
                    { initials: "SK", from: "#db2777", to: "#9d174d" },
                    { initials: "MP", from: "#0d9488", to: "#115e59" },
                    { initials: "RD", from: "#d97706", to: "#92400e" },
                    { initials: "VK", from: "#0891b2", to: "#155e75" },
                    { initials: "NR", from: "#7c3aed", to: "#5b21b6" },
                  ].map((p, i) => (
                    <div
                      key={i}
                      className="relative flex items-center justify-center rounded-xl bg-[#15131f]"
                      style={
                        p.speaking
                          ? { boxShadow: "0 0 0 2px rgba(124,58,237,0.9), 0 0 24px -4px rgba(124,58,237,0.6)" }
                          : undefined
                      }
                    >
                      <div
                        className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold text-white"
                        style={{ background: `linear-gradient(140deg, ${p.from}, ${p.to})` }}
                      >
                        {p.initials}
                      </div>
                      {p.speaking && (
                        <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-md bg-black/40 px-1.5 py-0.5 text-[10px] text-white/80 backdrop-blur">
                          <Mic className="h-2.5 w-2.5" style={{ color: "#a78bfa" }} />
                          Atharva
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* control bar — real icons, not emoji */}
                <div className="flex items-center justify-center gap-2.5 py-3.5">
                  {[
                    { Icon: Mic, on: true },
                    { Icon: Video, on: true },
                    { Icon: MonitorUp, on: false },
                    { Icon: MessageSquare, on: false },
                  ].map(({ Icon, on }, i) => (
                    <div
                      key={i}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-slate-200"
                    >
                      <Icon className="h-4 w-4" style={on ? { color: "#a78bfa" } : undefined} />
                    </div>
                  ))}
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-600/90 text-white">
                    <PhoneOff className="h-4 w-4" />
                  </div>
                </div>
              </div>

              {/* floating AI summary card teaser */}
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 1.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] as const }}
                className="absolute -bottom-8 -right-3 hidden w-64 rounded-2xl border border-white/10 bg-[#14121f]/80 p-4 text-left backdrop-blur-xl sm:block"
                style={{ boxShadow: "0 24px 60px -20px rgba(8,6,30,0.95)", z: 70 }}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-violet-200">
                  <Sparkles className="h-3.5 w-3.5" style={{ color: VIOLET }} />
                  AI summary ready
                </div>
                <div className="mt-3 space-y-2">
                  <div className="h-1.5 w-full rounded-full bg-white/10" />
                  <div className="h-1.5 w-4/5 rounded-full bg-white/10" />
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    3 action items assigned
                  </div>
                </div>
              </motion.div>
            </motion.div>
            </motion.div>
          </div>
        </section>

        {/* ── Bento features ── */}
        <section className="px-6 py-24">
          <div className="container">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.5 }}
              className="mx-auto mb-14 max-w-2xl text-center"
            >
              <h2 className="ms-display text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
                A meeting tool that does the busywork
              </h2>
              <p className="mt-4 text-lg leading-[1.7] text-slate-300/70">
                Crystal-clear video, private by default, and an AI notetaker
                that turns every conversation into clear next steps.
              </p>
            </motion.div>

            <motion.div
              variants={container}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid auto-rows-[minmax(150px,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              {/* HERO CELL — AI post-meeting analysis */}
              <motion.div
                variants={item}
                className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/10 p-7 sm:col-span-2 lg:col-span-2 lg:row-span-2"
                style={{
                  background:
                    "linear-gradient(160deg, rgba(91,75,229,0.16), rgba(124,58,237,0.05) 60%, transparent), rgba(255,255,255,0.02)",
                  boxShadow: "0 30px 70px -36px rgba(91,75,229,0.55)",
                }}
              >
                <div
                  aria-hidden
                  className="absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl"
                  style={{ background: "radial-gradient(circle, rgba(124,58,237,0.35), transparent 70%)" }}
                />
                <div className="relative">
                  <div
                    className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                    style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
                  >
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="ms-display text-2xl font-semibold tracking-[-0.02em]">
                    AI post-meeting analysis
                  </h3>
                  <p className="mt-2.5 max-w-md text-[15px] leading-[1.7] text-slate-300/75">
                    Every call is transcribed and distilled into an executive
                    summary, key decisions, risks, and owner-assigned action
                    items — automatically, seconds after you leave.
                  </p>
                </div>

                {/* mini summary preview, mirrors MeetingSummary.tsx */}
                <div className="relative mt-7 space-y-2.5 rounded-2xl border border-white/10 bg-[#0e0c18]/60 p-4 backdrop-blur">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <FileText className="h-4 w-4 text-violet-300" />
                    Executive summary
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-white/10" />
                    <div className="h-1.5 w-11/12 rounded-full bg-white/10" />
                    <div className="h-1.5 w-3/4 rounded-full bg-white/10" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1.5 text-xs text-emerald-300">
                      <ListChecks className="h-3.5 w-3.5" /> 4 decisions
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> 3 action items
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* secondary cells */}
              {cells.map((c) => (
                <motion.div
                  key={c.title}
                  variants={item}
                  className={`group relative overflow-hidden rounded-3xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors duration-300 hover:border-violet-400/25 ${c.span}`}
                >
                  <div
                    aria-hidden
                    className="absolute inset-0 -z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    style={{ background: "radial-gradient(80% 80% at 30% 0%, rgba(91,75,229,0.10), transparent 70%)" }}
                  />
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                    <c.icon className="h-5 w-5 text-violet-300" />
                  </div>
                  <h3 className="text-[17px] font-semibold tracking-[-0.01em]">
                    {c.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-[1.65] text-slate-300/65">
                    {c.description}
                  </p>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className="px-6 pb-28 pt-4">
          <div className="container">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] as const }}
              className="relative mx-auto max-w-4xl overflow-hidden rounded-[2rem] border border-white/10 px-8 py-16 text-center will-change-transform"
              style={{
                background:
                  "linear-gradient(160deg, rgba(91,75,229,0.18), rgba(124,58,237,0.06) 55%, transparent), rgba(255,255,255,0.02)",
                boxShadow: "0 40px 90px -40px rgba(91,75,229,0.6)",
              }}
            >
              <div
                aria-hidden
                className="absolute left-1/2 top-0 h-64 w-[40rem] -translate-x-1/2 blur-3xl"
                style={{ background: "radial-gradient(50% 60% at 50% 0%, rgba(124,58,237,0.35), transparent 70%)" }}
              />
              <h2 className="ms-display relative text-3xl font-bold tracking-[-0.025em] sm:text-4xl">
                Your next meeting writes its own notes
              </h2>
              <p className="relative mx-auto mt-4 max-w-md text-lg leading-[1.7] text-slate-300/75">
                Create a free account and start a call in under 30 seconds.
              </p>
              <Button
                size="lg"
                asChild
                className="group relative mt-8 h-12 gap-2 border-0 px-10 text-base text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70"
                style={{
                  background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                  boxShadow:
                    "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 34px -10px rgba(91,75,229,0.7)",
                }}
              >
                <Link to="/signup">
                  Create free account
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </motion.div>
          </div>
        </section>

        {/* ── Footer ── */}
        <footer className="border-t border-white/5 px-6 py-8">
          <div className="container flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2">
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{ background: "linear-gradient(150deg, #6d5cf0, #4f3fd6)" }}
              >
                <Video className="h-4 w-4 text-white" />
              </div>
              <span className="font-semibold">
                Meet<span style={{ color: "#a78bfa" }}>Space</span>
              </span>
            </div>
            <p className="text-sm text-slate-400/70">
              Built by Atharva Jagtap — © {new Date().getFullYear()}
            </p>
          </div>
        </footer>
      </main>
    </PageTransition>
  );
}
