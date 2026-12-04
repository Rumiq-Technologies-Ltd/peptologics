/** "Good morning", "Good afternoon" or "Good evening" for the viewer's local hour. Pure. */
export function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
