import { deviceConfigMessages as msg } from "./deviceConfigMessages";

export function formatRemaining(remainingMs: number): string {
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes <= 1) return msg.countdown.lessThanAMinute;
  if (totalMinutes < 60) return msg.countdown.minutes(totalMinutes);
  return msg.countdown.hoursMinutes(Math.floor(totalMinutes / 60), totalMinutes % 60);
}
