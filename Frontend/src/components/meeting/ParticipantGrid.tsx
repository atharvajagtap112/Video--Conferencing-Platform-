import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useParticipants,
  useLocalParticipant,
  useTracks,
  VideoTrack,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
} from "lucide-react";
import { useAppSelector } from "@/store";
import { ActiveSpeakerOverlay } from "./ActiveSpeakerOverlay";
import { cn, getInitials, generateAvatarColor } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const GAP = 8; // px, matches gap-2
const HARD_CAP = 49; // never show more than 7×7 on one page

/**
 * Pick the column count (1..n) that yields the largest 16:9 tile inside a
 * W×H box — the "best fit" used by Meet/Zoom. Returns balanced cols + rows.
 */
function bestFit(W: number, H: number, n: number) {
  let best = { cols: 1, rows: n, area: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellW = (W - GAP * (cols - 1)) / cols;
    const cellH = (H - GAP * (rows - 1)) / rows;
    if (cellW <= 0 || cellH <= 0) continue;
    let tW = cellW;
    let tH = cellW * (9 / 16);
    if (tH > cellH) {
      tH = cellH;
      tW = cellH * (16 / 9);
    }
    const area = tW * tH;
    if (area > best.area) best = { cols, rows, area };
  }
  return best;
}

/**
 * How many tiles fit on one page before they'd drop below a comfortable
 * minimum size. This is what makes 100 participants paginate instead of
 * shrinking into unreadable slivers.
 */
function pageCapacity(W: number, H: number) {
  if (W <= 0 || H <= 0) return HARD_CAP;
  const minTileW = W < 640 ? 150 : 220;
  const minTileH = minTileW * (9 / 16);
  const maxCols = Math.max(1, Math.floor((W + GAP) / (minTileW + GAP)));
  const maxRows = Math.max(1, Math.floor((H + GAP) / (minTileH + GAP)));
  return Math.min(maxCols * maxRows, HARD_CAP);
}

/** Stable priority so the most relevant people land on the first page. */
function priority(
  ref: TrackReferenceOrPlaceholder,
  localIdentity: string
): number {
  if (ref.source === Track.Source.ScreenShare) return 0;
  if (ref.participant.identity === localIdentity) return 1;
  const camOn =
    ref.publication?.track !== undefined && !ref.publication.isMuted;
  if (camOn) return 2;
  return 3;
}

/** Stable key for a track reference (a participant can have camera + screen). */
const keyOf = (r: TrackReferenceOrPlaceholder) =>
  r.participant.identity + r.source;

export function ParticipantGrid() {
  useParticipants(); // keep the grid reactive to join/leave/mute changes
  const { localParticipant } = useLocalParticipant();
  const handRaisedUsers = useAppSelector(
    (state) => state.meeting.handRaisedUsers
  );

  const trackRefs = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  );

  const localIdentity = localParticipant.identity;

  // Most relevant first (screen share → you → camera-on → audio-only).
  const ordered = useMemo(() => {
    return [...trackRefs].sort(
      (a, b) => priority(a, localIdentity) - priority(b, localIdentity)
    );
  }, [trackRefs, localIdentity]);

  // ── Spotlight: one tile fills the stage, the rest become a filmstrip
  //    (Google-Meet style). Stays inside the app — no native fullscreen. ──
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusedRef = focusedKey
    ? ordered.find((r) => keyOf(r) === focusedKey) ?? null
    : null;

  // Drop focus if that track goes away (participant left / stopped sharing).
  useEffect(() => {
    if (focusedKey && !ordered.some((r) => keyOf(r) === focusedKey)) {
      setFocusedKey(null);
    }
  }, [ordered, focusedKey]);

  const toggleFocus = (key: string) =>
    setFocusedKey((cur) => (cur === key ? null : key));

  // ── Measure the stage so layout adapts to any window size ──
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const capacity = pageCapacity(size.w, size.h);
  const total = ordered.length;
  const totalPages = Math.max(1, Math.ceil(total / capacity));

  const [page, setPage] = useState(0);
  // Clamp the page whenever capacity or count shrinks.
  useEffect(() => {
    setPage((p) => Math.min(p, totalPages - 1));
  }, [totalPages]);

  const start = page * capacity;
  const pageRefs = ordered.slice(start, start + capacity);
  const { cols, rows } = bestFit(size.w, size.h, pageRefs.length || 1);

  // When the last row isn't full (e.g. 3 people → 2 + 1), center the trailing
  // tiles instead of leaving an orphan stuck to the left. We use a doubled
  // column track so a half-column offset can center an odd remainder.
  const lastRowStart = (rows - 1) * cols;
  const itemsInLastRow = pageRefs.length - lastRowStart;
  const lastRowLead = cols - itemsInLastRow; // empty cols to split around the row

  const gridStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: `repeat(${cols * 2}, 1fr)`,
    gridTemplateRows: `repeat(${rows}, 1fr)`,
    gap: `${GAP}px`,
    width: "100%",
    height: "100%",
  };

  // Match a raised hand against the participant by identity OR name,
  // case-insensitively — robust to identity/name differences across clients.
  const isHandRaised = (p: { identity: string; name?: string }) =>
    handRaisedUsers.some(
      (u) =>
        u.toLowerCase() === p.identity.toLowerCase() ||
        (!!p.name && u.toLowerCase() === p.name.toLowerCase())
    );

  // ── Spotlight layout: focused tile fills the stage, others in a filmstrip ──
  if (focusedRef) {
    const others = ordered.filter((r) => keyOf(r) !== focusedKey);
    const fillStyle: React.CSSProperties = { position: "absolute", inset: 0 };
    return (
      // Mobile: stage on top, strip below. Desktop: stage left, strip right
      // (Google-Meet style) so a wide shared screen gets maximum room.
      <div className="flex h-full w-full flex-col gap-2 lg:flex-row">
        <div className="relative min-h-0 flex-1">
          <ParticipantTile
            key={keyOf(focusedRef)}
            trackRef={focusedRef}
            isLocal={focusedRef.participant.identity === localIdentity}
            handRaised={isHandRaised(focusedRef.participant)}
            isFocused
            onToggleFocus={() => toggleFocus(keyOf(focusedRef))}
            style={fillStyle}
          />
        </div>

        {others.length > 0 && (
          <div className="flex shrink-0 justify-center gap-2 overflow-x-auto pb-1 lg:h-full lg:w-52 lg:flex-col lg:justify-start lg:overflow-x-visible lg:overflow-y-auto lg:pb-0 lg:pr-1">
            {others.map((ref) => (
              <div
                key={keyOf(ref)}
                onClick={() => toggleFocus(keyOf(ref))}
                className="relative aspect-video h-24 w-auto shrink-0 cursor-pointer sm:h-28 lg:h-auto lg:w-full"
              >
                <ParticipantTile
                  trackRef={ref}
                  isLocal={ref.participant.identity === localIdentity}
                  handRaised={isHandRaised(ref.participant)}
                  onToggleFocus={() => toggleFocus(keyOf(ref))}
                  style={{ position: "absolute", inset: 0 }}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col">
      <div ref={stageRef} className="relative min-h-0 flex-1">
        <div style={gridStyle}>
          <AnimatePresence mode="popLayout">
            {pageRefs.map((ref, i) => {
              const isFirstOfPartialLastRow =
                itemsInLastRow < cols && i === lastRowStart;
              const itemStyle: React.CSSProperties = {
                gridColumn: isFirstOfPartialLastRow
                  ? `${lastRowLead + 1} / span 2`
                  : "span 2",
              };
              return (
                <ParticipantTile
                  key={keyOf(ref)}
                  trackRef={ref}
                  isLocal={ref.participant.identity === localIdentity}
                  handRaised={isHandRaised(ref.participant)}
                  onToggleFocus={() => toggleFocus(keyOf(ref))}
                  style={itemStyle}
                />
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {totalPages > 1 && (
        <PaginationBar
          page={page}
          totalPages={totalPages}
          start={start}
          shown={pageRefs.length}
          total={total}
          onPrev={() => setPage((p) => Math.max(0, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        />
      )}
    </div>
  );
}

function ParticipantTile({
  trackRef,
  isLocal,
  handRaised,
  style,
  isFocused = false,
  onToggleFocus,
}: {
  trackRef: TrackReferenceOrPlaceholder;
  isLocal: boolean;
  handRaised: boolean;
  style?: React.CSSProperties;
  isFocused?: boolean;
  onToggleFocus?: () => void;
}) {
  const participant = trackRef.participant;
  const isScreenShare = trackRef.source === Track.Source.ScreenShare;
  const isCameraOn =
    trackRef.publication?.track !== undefined && !trackRef.publication.isMuted;
  const isMicOn = participant.isMicrophoneEnabled;
  const name = participant.name || participant.identity;
  const hasVideo = isCameraOn || isScreenShare;
  const isThumb = !!style && !isFocused && style.position === "absolute";

  return (
    <motion.div
      layout
      style={style}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      onDoubleClick={onToggleFocus}
      className={cn(
        "group relative min-h-0 overflow-hidden rounded-xl border border-white/5 bg-meeting-elevated",
        isLocal && !isScreenShare && "mirror-video"
      )}
    >
      {hasVideo ? (
        <div className="absolute inset-0">
          {trackRef.publication?.track && (
            <VideoTrack
              trackRef={trackRef}
              className={cn(
                "h-full w-full",
                isScreenShare || isFocused ? "object-contain" : "object-cover"
              )}
            />
          )}
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-meeting-elevated">
          <Avatar className="h-[28%] max-h-24 min-h-12 w-auto aspect-square">
            <AvatarFallback
              className={cn(generateAvatarColor(name), "text-white font-semibold")}
            >
              {getInitials(name)}
            </AvatarFallback>
          </Avatar>
        </div>
      )}

      <ActiveSpeakerOverlay participant={participant} />

      {onToggleFocus && !isThumb && (
        <button
          type="button"
          onClick={onToggleFocus}
          aria-label={isFocused ? "Exit full screen" : "Expand to full screen"}
          className={cn(
            "absolute left-2.5 top-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/45 text-white/90 backdrop-blur-md transition-transform duration-200 hover:-translate-y-0.5 hover:bg-black/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 active:translate-y-0",
            !isFocused &&
              "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
            isScreenShare && !isFocused && "opacity-100"
          )}
        >
          {isFocused ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>
      )}

      {handRaised && (
        <div className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#202040] ring-2 ring-amber-400/80 text-sm shadow-[0_4px_12px_-2px_rgba(245,158,11,0.6)]">
          ✋
        </div>
      )}

      {/* Name + mic chip */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 pb-2 pt-8">
        <span className="truncate text-xs font-medium text-white drop-shadow-md sm:text-sm">
          {name}
          {isLocal && " (You)"}
          {isScreenShare && " — Screen"}
        </span>
        <span className="shrink-0">
          {isMicOn ? (
            <Mic className="h-3.5 w-3.5 text-white/75" />
          ) : (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-meeting-danger">
              <MicOff className="h-3 w-3 text-white" />
            </span>
          )}
        </span>
      </div>
    </motion.div>
  );
}

function PaginationBar({
  page,
  totalPages,
  start,
  shown,
  total,
  onPrev,
  onNext,
}: {
  page: number;
  totalPages: number;
  start: number;
  shown: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const pageBtn =
    "flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-transform duration-150 hover:-translate-y-px hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 active:translate-y-0 disabled:pointer-events-none disabled:opacity-30";

  return (
    <div className="flex shrink-0 items-center justify-center pt-2">
      <div
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-1 backdrop-blur-xl"
        style={{ boxShadow: "0 10px 30px -16px rgba(91,75,229,0.7)" }}
      >
        <button onClick={onPrev} disabled={page === 0} className={pageBtn} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-1.5 text-xs font-medium text-white/70 tabular-nums">
          <span className="text-white">{start + 1}–{start + shown}</span>
          <span className="mx-1 text-white/30">/</span>
          {total}
        </span>
        <button onClick={onNext} disabled={page >= totalPages - 1} className={pageBtn} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
