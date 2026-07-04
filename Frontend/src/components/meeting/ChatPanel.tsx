import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { useParticipants } from "@livekit/components-react";
import { Check, ChevronDown, Lock, Send, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppDispatch, useAppSelector } from "@/store";
import { toggleChat } from "@/store/meeting.store";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getInitials, generateAvatarColor, formatTime, cn } from "@/lib/utils";

interface ChatPanelProps {
  onSendMessage: (text: string, target?: string) => void;
}

const EVERYONE = "";

export function ChatPanel({ onSendMessage }: ChatPanelProps) {
  const dispatch = useAppDispatch();
  const { chatMessages } = useAppSelector((state) => state.meeting);
  const { user } = useAppSelector((state) => state.auth);
  const participants = useParticipants();
  const [input, setInput] = useState("");
  const [recipient, setRecipient] = useState<string>(EVERYONE);
  const [menuOpen, setMenuOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Everyone except me — the possible direct-message recipients.
  const others = participants.filter((p) => p.identity !== user?.username);

  // Resolve a username to a friendly display name from the live roster.
  const displayName = (username: string) =>
    others.find((p) => p.identity === username)?.name || username;

  // Auto-scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages.length]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // If the selected recipient leaves, fall back to Everyone.
  useEffect(() => {
    if (recipient && !others.some((p) => p.identity === recipient)) {
      setRecipient(EVERYONE);
    }
  }, [others, recipient]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendMessage(input, recipient || undefined);
    setInput("");
  };

  const selectRecipient = (value: string) => {
    setRecipient(value);
    setMenuOpen(false);
    inputRef.current?.focus();
  };

  return (
    <motion.div
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 360, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className="h-full flex flex-col border-l border-white/5 bg-meeting-surface overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 ">
        <h3 className="ms-display text-sm font-semibold tracking-[-0.01em]">
          In-call messages
        </h3>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => dispatch(toggleChat())}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {chatMessages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <p className="text-sm">No messages yet</p>
            <p className="text-xs mt-1">
              Messages are only visible during the meeting
            </p>
          </div>
        )}

        {chatMessages.map((msg) => {
          const isOwn = msg.senderUsername === user?.username;
          const isPrivate = !!msg.targetUsername;
          const privateLabel = isPrivate
            ? isOwn
              ? `Private to ${displayName(msg.targetUsername as string)}`
              : "Private"
            : null;

          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex gap-2.5 ${isOwn ? "flex-row-reverse" : ""}`}
            >
              {!isOwn && (
                <Avatar className="h-7 w-7 shrink-0 mt-0.5">
                  <AvatarFallback
                    className={`${generateAvatarColor(msg.senderUsername)} text-white text-[10px]`}
                  >
                    {getInitials(msg.senderUsername)}
                  </AvatarFallback>
                </Avatar>
              )}

              <div
                className={`max-w-[75%] flex flex-col ${
                  isOwn ? "items-end" : "items-start"
                }`}
              >
                <div className="flex items-center gap-1.5 px-1">
                  {!isOwn && (
                    <span className="text-xs font-medium text-muted-foreground">
                      {msg.senderUsername}
                    </span>
                  )}
                  {privateLabel && (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-amber-300/90">
                      <Lock className="h-2.5 w-2.5" />
                      {privateLabel}
                    </span>
                  )}
                </div>
                <div
                  className={cn(
                    "mt-1 px-3 py-2 rounded-2xl text-sm text-white",
                    isOwn ? "rounded-br-md" : "bg-white/10 rounded-bl-md",
                    isPrivate && "ring-1 ring-amber-400/40"
                  )}
                  style={
                    isOwn
                      ? {
                          background:
                            "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                        }
                      : undefined
                  }
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-muted-foreground px-1 mt-1">
                  {formatTime(msg.timestamp)}
                </span>
              </div>
            </motion.div>
          );
        })}

        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-white/5 p-3 space-y-2">
        {/* Recipient picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors",
              recipient
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-white/10 bg-white/[0.04] text-muted-foreground hover:bg-white/[0.07]"
            )}
          >
            {recipient ? (
              <Lock className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Users className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              To: {recipient ? displayName(recipient) : "Everyone"}
            </span>
            <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 opacity-70" />
          </button>

          {menuOpen && (
            <>
              {/* click-away backdrop */}
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
              />
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className="absolute bottom-full z-40 mb-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-white/10 bg-meeting-elevated p-1 shadow-[0_20px_45px_-20px_rgba(0,0,0,0.8)]"
              >
                <RecipientOption
                  icon={<Users className="h-4 w-4" />}
                  label="Everyone"
                  selected={recipient === EVERYONE}
                  onClick={() => selectRecipient(EVERYONE)}
                />
                {others.length > 0 && (
                  <div className="my-1 h-px bg-white/5" />
                )}
                {others.map((p) => (
                  <RecipientOption
                    key={p.identity}
                    icon={
                      <Avatar className="h-5 w-5">
                        <AvatarFallback
                          className={`${generateAvatarColor(p.identity)} text-white text-[9px]`}
                        >
                          {getInitials(p.name || p.identity)}
                        </AvatarFallback>
                      </Avatar>
                    }
                    label={p.name || p.identity}
                    selected={recipient === p.identity}
                    onClick={() => selectRecipient(p.identity)}
                  />
                ))}
              </motion.div>
            </>
          )}
        </div>

        {/* Input row */}
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              recipient
                ? `Message ${displayName(recipient)} privately…`
                : "Send a message to everyone…"
            }
            className="flex-1 bg-white/5 border-white/10 text-sm focus-visible:ring-violet-500/60 focus-visible:ring-offset-transparent"
            maxLength={500}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim()}
            className="shrink-0 border-0 text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:translate-y-0 disabled:opacity-50"
            style={{ background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)" }}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </motion.div>
  );
}

function RecipientOption({
  icon,
  label,
  selected,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-white/90 transition-colors hover:bg-white/[0.07]"
    >
      <span className="grid h-5 w-5 shrink-0 place-items-center">{icon}</span>
      <span className="truncate">{label}</span>
      {selected && <Check className="ml-auto h-4 w-4 shrink-0 text-violet-300" />}
    </button>
  );
}
