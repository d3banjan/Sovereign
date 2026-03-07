/**
 * Returns a human-readable time-of-day context string based on the current hour.
 * Used to bias emotion classification — e.g., late-night typing suggests exhaustion.
 */
export function getTemporalContext(date?: Date): string {
  const d = date ?? new Date();
  const hour = d.getHours();
  const minutes = d.getMinutes();

  if (hour >= 0 && hour < 5) {
    const displayHour = hour === 0 ? 12 : hour;
    const ampm = 'AM';
    const mm = minutes.toString().padStart(2, '0');
    return `late night (${displayHour}:${mm} ${ampm})`;
  }
  if (hour >= 5 && hour < 7) return 'early morning';
  if (hour >= 7 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 13) return 'midday';
  if (hour >= 13 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}
