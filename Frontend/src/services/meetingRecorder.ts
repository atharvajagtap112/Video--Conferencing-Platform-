import { toast } from "react-hot-toast";

class MeetingRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private meetingId: string = "";
  private isRecording: boolean = false;
  private startedAt = 0;

  async startRecording(meetingId: string, audioTrack: MediaStreamTrack): Promise<void> {
    try {
      this.meetingId = meetingId;
      this.recordedChunks = [];

      const stream = new MediaStream([audioTrack]);

      const options: MediaRecorderOptions = {
        mimeType: this.getSupportedMimeType(),
        audioBitsPerSecond: 128000,
      };

      this.mediaRecorder = new MediaRecorder(stream, options);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        console.log("Recording stopped");
      };

      this.mediaRecorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        toast.error("Recording error occurred");
      };

      this.mediaRecorder.start(1000);
      this.startedAt = Date.now();
      this.isRecording = true;

      console.log(`✅ Started recording meeting ${meetingId}`);
    } catch (error) {
      console.error("Failed to start recording:", error);
      throw error;
    }
  }

  /** Stops and uploads. Safe to call twice (leave + disconnect); never throws, so leaving can't get stuck. */
  async stopRecording(): Promise<void> {
    const recorder = this.mediaRecorder;
    if (!recorder || !this.isRecording) return;
    this.isRecording = false; // claim it before awaiting, so a second caller is a no-op
    this.mediaRecorder = null;

    if (recorder.state !== "inactive") {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
    }
    await this.uploadRecording();
  }

  private async uploadRecording(): Promise<void> {
    if (this.recordedChunks.length === 0) {
      console.warn("No audio data recorded");
      return;
    }
    const mimeType = this.getSupportedMimeType();
    const audioBlob = new Blob(this.recordedChunks, { type: mimeType });
    const baseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";
    const toastId = toast.loading("Saving your meeting audio…");

    // ponytail: 3 tries with backoff; a failed upload loses this person's audio, so keep it in memory until then.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const formData = new FormData();
        formData.append("audio", audioBlob, `${this.meetingId}.${this.getFileExtension(mimeType)}`);
        formData.append("meetingId", this.meetingId);
        // A duration, not a timestamp: the server lines up everyone's recordings on its own clock.
        formData.append("startedMsAgo", String(Date.now() - this.startedAt));

        const response = await fetch(`${baseUrl}/api/recordings/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${localStorage.getItem("token") ?? ""}` },
          body: formData,
        });
        if (response.status === 401 || response.status === 403) {
          throw Object.assign(new Error(await response.text()), { final: true }); // retrying won't help
        }
        if (!response.ok) throw new Error(`Upload failed (${response.status})`);

        this.recordedChunks = [];
        toast.success("Audio saved. The AI summary will be ready in a few minutes.", { id: toastId });
        return;
      } catch (error) {
        console.error(`Recording upload attempt ${attempt} failed:`, error);
        if ((error as { final?: boolean }).final || attempt === 3) {
          toast.error("Couldn't save your meeting audio, so the AI summary may miss what you said.", { id: toastId });
          return;
        }
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
  }

  private getSupportedMimeType(): string {
    const types = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ];

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }

    return "audio/webm";
  }

  private getFileExtension(mimeType: string): string {
    if (mimeType.includes("webm")) return "webm";
    if (mimeType.includes("ogg")) return "ogg";
    if (mimeType.includes("mp4")) return "m4a";
    return "webm";
  }

  isActive(): boolean {
    return this.isRecording;
  }
}

export const meetingRecorder = new MeetingRecorder();
