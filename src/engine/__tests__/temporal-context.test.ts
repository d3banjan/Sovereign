import { describe, it, expect, vi, afterEach } from 'vitest';
import { getTemporalContext } from '~/engine/temporal-context';

describe('getTemporalContext', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns "late night" with time for 0:00-4:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 0, 0))).toBe('late night (12:00 AM)');
    expect(getTemporalContext(new Date(2026, 0, 1, 1, 30))).toBe('late night (1:30 AM)');
    expect(getTemporalContext(new Date(2026, 0, 1, 3, 5))).toBe('late night (3:05 AM)');
    expect(getTemporalContext(new Date(2026, 0, 1, 4, 59))).toBe('late night (4:59 AM)');
  });

  it('returns "early morning" for 5:00-6:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 5, 0))).toBe('early morning');
    expect(getTemporalContext(new Date(2026, 0, 1, 6, 30))).toBe('early morning');
  });

  it('returns "morning" for 7:00-11:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 7, 0))).toBe('morning');
    expect(getTemporalContext(new Date(2026, 0, 1, 11, 59))).toBe('morning');
  });

  it('returns "midday" for 12:00-12:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 12, 0))).toBe('midday');
    expect(getTemporalContext(new Date(2026, 0, 1, 12, 59))).toBe('midday');
  });

  it('returns "afternoon" for 13:00-16:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 13, 0))).toBe('afternoon');
    expect(getTemporalContext(new Date(2026, 0, 1, 16, 59))).toBe('afternoon');
  });

  it('returns "evening" for 17:00-19:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 17, 0))).toBe('evening');
    expect(getTemporalContext(new Date(2026, 0, 1, 19, 59))).toBe('evening');
  });

  it('returns "night" for 20:00-23:59', () => {
    expect(getTemporalContext(new Date(2026, 0, 1, 20, 0))).toBe('night');
    expect(getTemporalContext(new Date(2026, 0, 1, 23, 59))).toBe('night');
  });

  it('uses current time when no date provided', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 14, 0));
    expect(getTemporalContext()).toBe('afternoon');
  });
});
