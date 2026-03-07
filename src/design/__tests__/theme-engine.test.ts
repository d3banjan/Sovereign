import { describe, it, expect, beforeEach } from 'vitest';
import { applyEmotionTheme, getEmotionConfig } from '~/design/theme-engine';
import type { EmotionState } from '~/types';

describe('theme-engine', () => {
  beforeEach(() => {
    document.documentElement.style.cssText = '';
  });

  describe('applyEmotionTheme', () => {
    it('sets CSS custom properties on document root for neutral', () => {
      applyEmotionTheme('neutral');
      const root = document.documentElement.style;

      expect(root.getPropertyValue('--color-bg-primary')).toBeTruthy();
      expect(root.getPropertyValue('--color-bg-secondary')).toBeTruthy();
      expect(root.getPropertyValue('--color-bg-surface')).toBeTruthy();
      expect(root.getPropertyValue('--color-text-primary')).toBeTruthy();
      expect(root.getPropertyValue('--color-text-secondary')).toBeTruthy();
      expect(root.getPropertyValue('--color-text-muted')).toBeTruthy();
      expect(root.getPropertyValue('--color-accent')).toBeTruthy();
      expect(root.getPropertyValue('--color-accent-dim')).toBeTruthy();
      expect(root.getPropertyValue('--transition-duration')).toBe('800ms');
      expect(root.getPropertyValue('--transition-easing')).toBe('cubic-bezier(0.25, 0.1, 0.25, 1)');
      expect(root.getPropertyValue('--animation-breathe-speed')).toBe('4000ms');
      expect(root.getPropertyValue('--grain-opacity')).toBe('0.03');
      expect(root.getPropertyValue('--contrast-multiplier')).toBe('1');
      expect(root.getPropertyValue('--glow-radius')).toBe('40px');
      expect(root.getPropertyValue('--glow-intensity')).toBe('0.15');
      expect(root.getPropertyValue('--glow-color')).toBeTruthy();
    });

    it('sets different values for exhausted state', () => {
      applyEmotionTheme('exhausted');
      const root = document.documentElement.style;
      expect(root.getPropertyValue('--transition-duration')).toBe('1800ms');
      expect(root.getPropertyValue('--animation-breathe-speed')).toBe('7000ms');
      expect(root.getPropertyValue('--contrast-multiplier')).toBe('0.8');
    });

    it('applies all four emotion states without error', () => {
      const states: EmotionState[] = ['neutral', 'exhausted', 'anxious', 'hyperfocused'];
      for (const state of states) {
        expect(() => applyEmotionTheme(state)).not.toThrow();
      }
    });

    it('produces valid hsl() strings for background', () => {
      applyEmotionTheme('neutral');
      const bg = document.documentElement.style.getPropertyValue('--color-bg-primary');
      expect(bg).toMatch(/^hsl\(\d+,\s*\d+%,\s*\d+%\)$/);
    });
  });

  describe('HSB to HSL conversion correctness', () => {
    it('converts neutral bg (h:40, s:8, b:12) correctly', () => {
      applyEmotionTheme('neutral');
      const bg = document.documentElement.style.getPropertyValue('--color-bg-primary');
      expect(bg).toMatch(/^hsl\(40,/);
    });
  });

  describe('getEmotionConfig', () => {
    it('returns a valid config for each state', () => {
      const states: EmotionState[] = ['neutral', 'exhausted', 'anxious', 'hyperfocused'];
      for (const state of states) {
        const config = getEmotionConfig(state);
        expect(config).toBeDefined();
        expect(config.cct).toBeTypeOf('number');
        expect(config.bg).toHaveProperty('h');
        expect(config.bg).toHaveProperty('s');
        expect(config.bg).toHaveProperty('b');
        expect(config.text).toHaveProperty('h');
        expect(config.accent).toHaveProperty('h');
        expect(config.contrast).toBeTypeOf('number');
        expect(config.transitionDuration).toBeTypeOf('number');
        expect(config.easing).toBeTypeOf('string');
        expect(config.breatheSpeed).toBeTypeOf('number');
        expect(config.grainOpacity).toBeTypeOf('number');
        expect(config.luminanceShift).toBeTypeOf('number');
        expect(config.glowRadius).toBeTypeOf('number');
        expect(config.glowIntensity).toBeTypeOf('number');
        expect(config.glowColor).toHaveProperty('h');
      }
    });

    it('returns correct CCT for hyperfocused', () => {
      const config = getEmotionConfig('hyperfocused');
      expect(config.cct).toBe(5000);
    });
  });
});
