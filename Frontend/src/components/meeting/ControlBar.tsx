import { useState, useEffect } from "react";
import {
  useLocalParticipant,
  useRoomContext,
} from "@livekit/components-react";
import { Track, RoomEvent } from "livekit-client";
import { motion } from "framer-motion";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  ScreenShareOff,
  Phone,
  Hand,
  MessageSquare,
  Users,
  DoorClosed,
  Copy,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAppDispatch, useAppSelector } from "@/store";
import { toggleChat, toggleParticipantList } from "@/store/meeting.store";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

interface ControlBarProps {

  onLeave: () => Promise<void>;   // changed
  onClose: () => Promise<void>;   // changed
  onRaiseHand: () => void;
  onLowerHand: () => void;


}

// Modern control-bar button styles (used with variant="ghost" so no flat fill leaks through).
const ctrlBase =
  "h-12 w-12 rounded-full border transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/60";
const ctrlIdle =
  "border-white/10 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:text-white";
const ctrlActive =
  "border-violet-400/40 bg-violet-500/25 text-violet-50 hover:bg-violet-500/35 hover:text-violet-50";
const ctrlDanger =
  "border-red-400/30 bg-red-500/90 text-white hover:bg-red-500 hover:text-white";

export function ControlBar({
  onLeave,
  onClose,
  onRaiseHand,
  onLowerHand,
}: ControlBarProps) {
  const dispatch = useAppDispatch();
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const {
    role,
    meetingId,
    isChatOpen,
    isParticipantListOpen,
    unreadChatCount,
    handRaisedUsers,
  } = useAppSelector((state) => state.meeting);
  const { user } = useAppSelector((state) => state.auth);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [copied, setCopied] = useState(false);

  const isMicOn = localParticipant.isMicrophoneEnabled;
  const isCamOn = localParticipant.isCameraEnabled;
  const isHost = role === "HOST";
  const isHandRaised = user ? handRaisedUsers.includes(user.username) : false;

  // Listen for screen share ending via browser "Stop sharing" button
  useEffect(() => {
    const handleTrackUnpublished = () => {
      // Re-check if we're still screen sharing
      const hasScreenShare = localParticipant
        .getTrackPublications()
        .some(
          (pub) =>
            pub.source === Track.Source.ScreenShare && pub.track !== undefined
        );
      if (!hasScreenShare) {
        setIsScreenSharing(false);
      }
    };

    room.on(RoomEvent.LocalTrackUnpublished, handleTrackUnpublished);
    return () => {
      room.off(RoomEvent.LocalTrackUnpublished, handleTrackUnpublished);
    };
  }, [room, localParticipant]);

  const toggleMic = async () => {
    await localParticipant.setMicrophoneEnabled(!isMicOn);
  };

  const toggleCamera = async () => {
    await localParticipant.setCameraEnabled(!isCamOn);
  };

  const toggleScreenShare = async () => {
    try {
      await localParticipant.setScreenShareEnabled(!isScreenSharing);
      setIsScreenSharing(!isScreenSharing);
    } catch {
      toast.error("Screen sharing was cancelled or is not supported.");
      setIsScreenSharing(false);
    }
  };

  const handleToggleHand = () => {
    if (isHandRaised) {
      onLowerHand();
    } else {
      onRaiseHand();
    }
  };

  const copyMeetingId = async () => {
    if (!meetingId) return;
    await navigator.clipboard.writeText(meetingId);
    setCopied(true);
    toast.success("Meeting ID copied!");
    setTimeout(() => setCopied(false), 2000);
  };
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Navigation is handled by the useLiveKit hook (leaveRoom → /dashboard, closeRoom → /summary)
  const handleLeave = async () => {
    if (isSubmitting) return;
    try {
      setIsSubmitting(true);
      await onLeave();
    } catch {
      toast.error("Failed to leave room.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = async () => {
    if (isSubmitting) return;
    try {
      setIsSubmitting(true);
      await onClose();
    } catch {
      toast.error("Failed to end meeting.");
    } finally {
      setIsSubmitting(false);
    }
  };
  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.3, duration: 0.4 }}
      className="flex items-center justify-between px-4 py-3 glass border-t border-white/5 bottom-0  w-full"
    >
      {/* Left: Meeting info */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm font-mono text-muted-foreground truncate hidden sm:block">
          {meetingId}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={copyMeetingId}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-meeting-success" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Copy Meeting ID</TooltipContent>
        </Tooltip>
      </div>

      {/* Center: Main controls */}
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-2 py-1.5 backdrop-blur-md">
        {/* Mic */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={toggleMic}
              className={cn(ctrlBase, isMicOn ? ctrlIdle : ctrlDanger)}
            >
              {isMicOn ? (
                <Mic className="h-5 w-5" />
              ) : (
                <MicOff className="h-5 w-5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{isMicOn ? "Mute" : "Unmute"}</TooltipContent>
        </Tooltip>

        {/* Camera */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={toggleCamera}
              className={cn(ctrlBase, isCamOn ? ctrlIdle : ctrlDanger)}
            >
              {isCamOn ? (
                <Video className="h-5 w-5" />
              ) : (
                <VideoOff className="h-5 w-5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isCamOn ? "Turn off camera" : "Turn on camera"}
          </TooltipContent>
        </Tooltip>

        {/* Screen Share */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={toggleScreenShare}
              className={cn(ctrlBase, isScreenSharing ? ctrlActive : ctrlIdle)}
            >
              {isScreenSharing ? (
                <ScreenShareOff className="h-5 w-5" />
              ) : (
                <ScreenShare className="h-5 w-5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isScreenSharing ? "Stop sharing" : "Share screen"}
          </TooltipContent>
        </Tooltip>

        {/* Hand raise */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={handleToggleHand}
              className={cn(ctrlBase, isHandRaised ? ctrlActive : ctrlIdle)}
            >
              <Hand className="h-5 w-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isHandRaised ? "Lower hand" : "Raise hand"}
          </TooltipContent>
        </Tooltip>

        {/* Leave / End */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={isHost ? handleClose : handleLeave}
              className={cn(ctrlBase, ctrlDanger, "ml-1")}
              disabled={isSubmitting}
              style={{
                background: "linear-gradient(180deg, #f0556f, #d6324f)",
                boxShadow:
                  "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 10px 24px -12px rgba(214,50,79,0.8)",
              }}
            >
              {isHost ? (
                <DoorClosed className="h-5 w-5" />
              ) : (
                <Phone className="h-5 w-5 rotate-[135deg]" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isHost ? "End meeting for all" : "Leave meeting"}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Right: Side panel toggles */}
      <div className="flex items-center gap-1">
        {/* Chat toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => dispatch(toggleChat())}
              className={cn(
                "relative rounded-full border transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0",
                isChatOpen ? ctrlActive : ctrlIdle
              )}
            >
              <MessageSquare className="h-4 w-4" />
              {unreadChatCount > 0 && !isChatOpen && (
                <span
                  className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center text-[10px] font-bold text-white rounded-full"
                  style={{ background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)" }}
                >
                  {unreadChatCount > 9 ? "9+" : unreadChatCount}
                </span>
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Chat</TooltipContent>
        </Tooltip>

        {/* Participants toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => dispatch(toggleParticipantList())}
              className={cn(
                "rounded-full border transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0",
                isParticipantListOpen ? ctrlActive : ctrlIdle
              )}
            >
              <Users className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Participants</TooltipContent>
        </Tooltip>
      </div>
    </motion.div>
  );
}