import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";
import { formatRemaining } from "./formatRemaining";

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

interface ApplyCountdownProps {
  nextPollAt: string;
  pollIntervalSeconds: number;
}

/**
 * The server fixes next_poll_at for an activation, including replacements made while waiting.
 * After the estimate expires, keep waiting for a command instead of starting another countdown.
 */
export default function ApplyCountdown({ nextPollAt, pollIntervalSeconds }: ApplyCountdownProps) {
  const now = useNow(1000);
  const nextPoll = new Date(nextPollAt).getTime();
  const remainingMs = nextPoll - now;
  const totalMs = Math.max(pollIntervalSeconds, 1) * 1000;
  const start = nextPoll - totalMs;
  const progress = Math.min(100, Math.max(0, ((now - start) / totalMs) * 100));
  const expired = remainingMs <= 0;
  const label = expired ? msg.countdown.waiting : msg.countdown.label(formatRemaining(remainingMs));

  return (
    <div className="space-y-1.5">
      <p className="text-sm">{label}</p>
      <Progress value={expired ? null : progress} aria-label={label} className="h-1.5 bg-blue-200" />
    </div>
  );
}
