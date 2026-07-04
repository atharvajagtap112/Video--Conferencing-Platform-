import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { roomApi } from "@/api/room.api";
import { useLiveKit } from "@/hooks/useLiveKit";

const inputCls =
  "border-white/10 bg-white/[0.03] focus-visible:ring-violet-500/60 focus-visible:ring-offset-transparent";

export function CreateRoomDialog() {
  const { joinRoom } = useLiveKit();
  const [open, setOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState({
    title: "",
    maxParticipants: 100,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    setIsCreating(true);
    try {
      // Step 1: Create the room only (don't join yet)
      const room = await roomApi.create({
        title: form.title.trim(),
        maxParticipants: form.maxParticipants,
      });
      toast.success(`Room "${room.title}" created!`);
      setOpen(false);
      setForm({ title: "", maxParticipants: 100 });

      // Step 2: Small delay to let DB transaction commit
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Step 3: Join via useLiveKit hook — this updates Redux store AND navigates
      await joinRoom(room.meetingId);
    } catch (error) {
      // Error handled by axios interceptor, but log for debugging
      console.error("Failed to create/join room:", error);
      toast.error("Failed to create meeting. Please try again.");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="lg"
          className="w-full gap-2 border-0 text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70"
          style={{
            background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
            boxShadow:
              "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 30px -12px rgba(91,75,229,0.7)",
          }}
        >
          <Plus className="h-5 w-5" />
          New meeting
        </Button>
      </DialogTrigger>

      <DialogContent
        className="sm:max-w-[425px] border-white/10 bg-[#0e0b1c]/95 backdrop-blur-xl"
        style={{ boxShadow: "0 30px 70px -36px rgba(91,75,229,0.55)" }}
      >
        <DialogHeader>
          <DialogTitle className="ms-display text-xl font-bold tracking-[-0.02em]">
            Create a New Meeting
          </DialogTitle>
          <DialogDescription>
            Set up your meeting room. You&apos;ll be joined automatically as the
            host.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="room-title">Meeting Title</Label>
              <Input
                id="room-title"
                placeholder="Team Standup, Design Review…"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                required
                disabled={isCreating}
                autoFocus
                className={inputCls}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="max-participants">Max Participants</Label>
              <Input
                id="max-participants"
                type="number"
                min={2}
                max={500}
                value={form.maxParticipants}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    maxParticipants: parseInt(e.target.value, 10) || 100,
                  }))
                }
                disabled={isCreating}
                className={inputCls}
              />
              <p className="text-xs text-muted-foreground">
                Between 2 and 500 participants
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isCreating}
              className="border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isCreating || !form.title.trim()}
              className="gap-2 border-0 text-white transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:translate-y-0 disabled:opacity-60"
              style={{
                background: "linear-gradient(180deg, #6d5cf0, #4f3fd6)",
                boxShadow:
                  "0 1px 0 0 rgba(255,255,255,0.18) inset, 0 12px 30px -12px rgba(91,75,229,0.7)",
              }}
            >
              {isCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {isCreating ? "Creating…" : "Create & Join"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}