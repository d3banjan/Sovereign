import { describe, it, expect } from 'vitest';
import { therapeuticDelay, therapeuticMessage } from '../therapeutic-pause';
import type { EmotionState } from '../../types';

describe('therapeuticDelay', () => {
  it('returns 2500ms for exhausted', () => {
    expect(therapeuticDelay('exhausted')).toBe(2500);
  });

  it('returns 2000ms for anxious', () => {
    expect(therapeuticDelay('anxious')).toBe(2000);
  });

  it('returns 1500ms for neutral', () => {
    expect(therapeuticDelay('neutral')).toBe(1500);
  });

  it('returns 800ms for hyperfocused', () => {
    expect(therapeuticDelay('hyperfocused')).toBe(800);
  });
});

describe('therapeuticMessage', () => {
  it('returns correct message for exhausted', () => {
    expect(therapeuticMessage('exhausted')).toBe('Resting with that thought...');
  });

  it('returns correct message for anxious', () => {
    expect(therapeuticMessage('anxious')).toBe('Grounding...');
  });

  it('returns correct message for neutral', () => {
    expect(therapeuticMessage('neutral')).toBe('Settling...');
  });

  it('returns correct message for hyperfocused', () => {
    expect(therapeuticMessage('hyperfocused')).toBe('Mapping...');
  });
});
