import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DisconnectReason } from "livekit-client";
import toast from "react-hot-toast";
import { roomApi } from "@/api/room.api";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  setMeetingInfo,
  setConnectionStatus,
  resetMeeting,
} from "@/store/meeting.store";

export function useLiveKit() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const meeting = useAppSelector((state) => state.meeting);
  const [isJoining, setIsJoining] = useState(false);

  const joinRoom = useCallback(
    async (meetingId: string) => {
      setIsJoining(true);
      try {
        const response = await roomApi.join(meetingId);
        dispatch(
          setMeetingInfo({
            meetingId: response.meetingId,
            sfuToken: response.sfuToken,
            sfuUrl: response.sfuUrl,
            role: response.role,
            participantCount: response.participantCount,
          })
        );
        navigate(`/room/${response.meetingId}`);
      } catch {
        // The interceptor already told the user why; show the room page's error screen instead of an endless spinner.
        dispatch(setConnectionStatus("error"));
      } finally {
        setIsJoining(false);
      }
    },
    [dispatch, navigate]
  );

  const leaveRoom = useCallback(async () => {
    const meetingId = meeting.meetingId;
    if (!meetingId) return;

    try {
      await roomApi.leave(meetingId);
    } catch {
      // Best-effort — user is leaving anyway
    } finally {
      dispatch(resetMeeting());
      navigate("/dashboard");
      toast.success("You left the meeting.");
    }
  }, [meeting.meetingId, dispatch, navigate]);

  const closeRoom = useCallback(async () => {
    const meetingId = meeting.meetingId;
    if (!meetingId) return;

    try {
      await roomApi.close(meetingId);
      toast.success("Meeting ended for everyone.");
    } catch {
      // handled by interceptor
    } finally {
      dispatch(resetMeeting());
      // Host ends meeting → navigate to the AI summary page
      navigate(`/meeting/${meetingId}/summary`);
    }
  }, [meeting.meetingId, dispatch, navigate]);

  const onConnected = useCallback(() => {
    dispatch(setConnectionStatus("connected"));
  }, [dispatch]);

  const onDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      // reason tells us WHY LiveKit dropped us — DUPLICATE_IDENTITY,
      // PARTICIPANT_REMOVED, ROOM_DELETED, SERVER_SHUTDOWN, STATE_MISMATCH, etc.
      console.warn(
        "[LiveKit] Disconnected — reason:",
        reason,
        reason !== undefined ? DisconnectReason[reason] : "(none)"
      );
      dispatch(setConnectionStatus("disconnected"));
    },
    [dispatch]
  );

  const onError = useCallback(
    (error: Error) => {
      console.error("LiveKit connection error:", error);

      // Camera/mic acquisition failures are NOT fatal — the participant can
      // still join and see/hear others without publishing that device. Don't
      // flip to the "error" screen (which would unmount the room and
      // disconnect everyone-but-them from their view).
      const isMediaDeviceError = [
        "NotReadableError", // device already in use by another app/tab/browser
        "NotAllowedError", // user denied camera/mic permission
        "NotFoundError", // no camera/mic on this machine
        "OverconstrainedError",
      ].includes(error.name);

      if (isMediaDeviceError) {
        toast.error(
          error.name === "NotReadableError"
            ? "Camera or mic is in use by another app. Joined without it — you can retry from the controls."
            : "Couldn't access your camera or mic. Joined without it — check permissions and retry from the controls."
        );
        return;
      }

      dispatch(setConnectionStatus("error"));
      toast.error("Can't reach the media server (LiveKit). Make sure it is running, then try again.");
    },
    [dispatch]
  );

  return {
    meeting,
    isJoining,
    joinRoom,
    leaveRoom,
    closeRoom,
    onConnected,
    onDisconnected,
    onError,
  };
}