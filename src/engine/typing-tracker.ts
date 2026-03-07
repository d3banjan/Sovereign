const WINDOW_MS = 30_000;

interface KeystrokeEvent {
  timestamp: number;
  isBackspace: boolean;
}

let events: KeystrokeEvent[] = [];

export function recordKeystroke(isBackspace: boolean): void {
  const now = Date.now();
  events.push({ timestamp: now, isBackspace });
  // Prune events outside the rolling window
  events = events.filter((e) => now - e.timestamp < WINDOW_MS);
}

export function getTypingMetrics(): { speed: number; backspaceRatio: number } {
  const now = Date.now();
  const recent = events.filter((e) => now - e.timestamp < WINDOW_MS);

  if (recent.length < 2) {
    return { speed: 0, backspaceRatio: 0 };
  }

  const timeSpan = (recent[recent.length - 1].timestamp - recent[0].timestamp) / 1000;
  const totalKeystrokes = recent.length;
  const backspaces = recent.filter((e) => e.isBackspace).length;

  return {
    speed: timeSpan > 0 ? totalKeystrokes / timeSpan : 0,
    backspaceRatio: totalKeystrokes > 0 ? backspaces / totalKeystrokes : 0,
  };
}

export function resetTracker(): void {
  events = [];
}
