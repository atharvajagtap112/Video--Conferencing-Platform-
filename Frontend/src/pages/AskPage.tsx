import { AskMeetings } from "@/components/ai/AskMeetings";

export default function AskPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col px-4 py-10 sm:px-6">
      <h1 className="text-[2rem] font-bold leading-tight" style={{ letterSpacing: "-0.03em" }}>
        Ask your meetings
      </h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Find what was said, decided or assigned in any meeting you joined.
      </p>
      <div className="mt-8 flex-1">
        <AskMeetings />
      </div>
    </div>
  );
}
