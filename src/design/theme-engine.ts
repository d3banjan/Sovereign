import type { EmotionState, EmotionMatrixEntry } from '../types';
import matrix from './emotion-matrix.json';

const emotionMatrix = matrix as Record<EmotionState, EmotionMatrixEntry>;

function hsbToHsl(h: number, s: number, b: number): [number, number, number] {
  const sDecimal = s / 100;
  const bDecimal = b / 100;
  const l = bDecimal * (1 - sDecimal / 2);
  const sl = l === 0 || l === 1 ? 0 : (bDecimal - l) / Math.min(l, 1 - l);
  return [h, Math.round(sl * 100), Math.round(l * 100)];
}

function hslStr(h: number, s: number, b: number): string {
  const [hh, ss, ll] = hsbToHsl(h, s, b);
  return `hsl(${hh}, ${ss}%, ${ll}%)`;
}

function hslStrShifted(h: number, s: number, b: number, bShift: number): string {
  return hslStr(h, s, Math.max(0, Math.min(100, b + bShift)));
}

export function applyEmotionTheme(state: EmotionState): void {
  const config = emotionMatrix[state];
  if (!config) return;

  const root = document.documentElement.style;
  const { bg, text, accent } = config;

  // Background palette
  root.setProperty('--color-bg-primary', hslStr(bg.h, bg.s, bg.b));
  root.setProperty('--color-bg-secondary', hslStrShifted(bg.h, bg.s, bg.b, 3));
  root.setProperty('--color-bg-surface', hslStrShifted(bg.h, bg.s, bg.b, 6));

  // Text palette
  root.setProperty('--color-text-primary', hslStr(text.h, text.s, text.b));
  root.setProperty('--color-text-secondary', hslStrShifted(text.h, text.s, text.b, -23));
  root.setProperty('--color-text-muted', hslStrShifted(text.h, text.s, text.b, -46));

  // Accent
  root.setProperty('--color-accent', hslStr(accent.h, accent.s, accent.b));
  root.setProperty('--color-accent-dim', hslStrShifted(accent.h, accent.s, accent.b, -20));

  // Dynamics
  root.setProperty('--transition-duration', `${config.transitionDuration}ms`);
  root.setProperty('--transition-easing', config.easing);
  root.setProperty('--animation-breathe-speed', `${config.breatheSpeed}ms`);
  root.setProperty('--grain-opacity', String(config.grainOpacity));
  root.setProperty('--contrast-multiplier', String(config.contrast));

  // Glow
  root.setProperty('--glow-radius', `${config.glowRadius}px`);
  root.setProperty('--glow-intensity', String(config.glowIntensity));
  root.setProperty('--glow-color', hslStr(config.glowColor.h, config.glowColor.s, config.glowColor.b));
}

export function getEmotionConfig(state: EmotionState): EmotionMatrixEntry {
  return emotionMatrix[state];
}
