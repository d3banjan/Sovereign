import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { recordKeystroke, getTypingMetrics, resetTracker } from '~/engine/typing-tracker';

describe('typing-tracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetTracker();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns zero metrics with fewer than 2 events', () => {
    expect(getTypingMetrics()).toEqual({ speed: 0, backspaceRatio: 0 });

    recordKeystroke(false);
    expect(getTypingMetrics()).toEqual({ speed: 0, backspaceRatio: 0 });
  });

  it('calculates speed as keystrokes per second', () => {
    recordKeystroke(false);
    vi.advanceTimersByTime(1000);
    recordKeystroke(false);

    const metrics = getTypingMetrics();
    // 2 keystrokes over 1 second = 2 keys/sec
    expect(metrics.speed).toBe(2);
  });

  it('calculates backspace ratio correctly', () => {
    recordKeystroke(false); // regular
    vi.advanceTimersByTime(100);
    recordKeystroke(true);  // backspace
    vi.advanceTimersByTime(100);
    recordKeystroke(false); // regular
    vi.advanceTimersByTime(100);
    recordKeystroke(true);  // backspace

    const metrics = getTypingMetrics();
    // 2 backspaces out of 4 keystrokes = 0.5
    expect(metrics.backspaceRatio).toBe(0.5);
  });

  it('resetTracker clears all events', () => {
    recordKeystroke(false);
    vi.advanceTimersByTime(100);
    recordKeystroke(false);

    resetTracker();
    expect(getTypingMetrics()).toEqual({ speed: 0, backspaceRatio: 0 });
  });

  it('prunes events outside the 30s rolling window', () => {
    recordKeystroke(false);
    vi.advanceTimersByTime(100);
    recordKeystroke(false);

    // Advance past the 30s window
    vi.advanceTimersByTime(31_000);

    // Recording a new keystroke will prune old ones
    recordKeystroke(false);

    // Only 1 event in window now, so metrics should be zero
    expect(getTypingMetrics()).toEqual({ speed: 0, backspaceRatio: 0 });
  });

  it('handles rapid typing with correct speed calculation', () => {
    // 10 keystrokes, 50ms apart = 200ms/keystroke
    for (let i = 0; i < 10; i++) {
      recordKeystroke(false);
      vi.advanceTimersByTime(50);
    }

    const metrics = getTypingMetrics();
    // 10 keystrokes over 0.45s (9 gaps of 50ms) = ~22.2 keys/sec
    expect(metrics.speed).toBeGreaterThan(20);
    expect(metrics.backspaceRatio).toBe(0);
  });
});
