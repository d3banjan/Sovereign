import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createUserPreferences,
  UserPreferences,
  ThinkingStyle,
  PreferenceSignal,
} from '~/stores/user-preferences';

describe('UserPreferences Store', () => {
  let prefs: ReturnType<typeof createUserPreferences>;

  beforeEach(() => {
    vi.restoreAllMocks();
    prefs = createUserPreferences();
  });

  // -------------------------------------------------------
  // 1. Initial survey
  // -------------------------------------------------------
  describe('setFromSurvey', () => {
    it('sets userName and thinkingStyle from survey', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'Alex' });

      const snapshot = prefs.get();
      expect(snapshot.userName).toBe('Alex');
      expect(snapshot.thinkingStyle).toBe('visual');
    });

    it('gives visual thinkers higher diagram weights', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'V' });

      const snapshot = prefs.get();
      const totalDiagramWeight = Object.values(snapshot.preferredDiagramTypes)
        .reduce((sum, w) => sum + w, 0);
      // Visual thinkers should have meaningful diagram weights
      expect(totalDiagramWeight).toBeGreaterThan(0);
      expect(snapshot.diagramExpandRate).toBeGreaterThan(0.5);
    });

    it('gives verbal thinkers higher chat weights', () => {
      prefs.setFromSurvey({ thinkingStyle: 'verbal', name: 'W' });

      const snapshot = prefs.get();
      expect(snapshot.chatExpandRate).toBeGreaterThan(0.5);
      // Verbal thinkers should have lower diagram expand rate than visual
      const visualPrefs = createUserPreferences();
      visualPrefs.setFromSurvey({ thinkingStyle: 'visual', name: 'V' });
      expect(snapshot.diagramExpandRate).toBeLessThan(visualPrefs.get().diagramExpandRate);
    });

    it('sets reasonable defaults for structural thinkers', () => {
      prefs.setFromSurvey({ thinkingStyle: 'structural', name: 'S' });

      const snapshot = prefs.get();
      expect(snapshot.thinkingStyle).toBe('structural');
      // Structural thinkers should have some diagram affinity
      expect(Object.keys(snapshot.preferredDiagramTypes).length).toBeGreaterThan(0);
    });

    it('sets balanced defaults for adaptive thinkers', () => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'A' });

      const snapshot = prefs.get();
      expect(snapshot.thinkingStyle).toBe('adaptive');
      // Adaptive should be balanced between diagram and chat
      const diff = Math.abs(snapshot.diagramExpandRate - snapshot.chatExpandRate);
      expect(diff).toBeLessThan(0.3);
    });
  });

  // -------------------------------------------------------
  // 2. Implicit signal recording
  // -------------------------------------------------------
  describe('recordSignal', () => {
    beforeEach(() => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'Test' });
    });

    it('increases diagramExpandRate when user expands diagrams', () => {
      const before = prefs.get().diagramExpandRate;
      prefs.recordSignal({ type: 'expanded-diagram' });
      const after = prefs.get().diagramExpandRate;
      expect(after).toBeGreaterThan(before);
    });

    it('decreases diagramExpandRate when user collapses diagrams', () => {
      // First expand a few times to raise the rate
      prefs.recordSignal({ type: 'expanded-diagram' });
      prefs.recordSignal({ type: 'expanded-diagram' });
      const before = prefs.get().diagramExpandRate;

      prefs.recordSignal({ type: 'collapsed-diagram' });
      const after = prefs.get().diagramExpandRate;
      expect(after).toBeLessThan(before);
    });

    it('increases chatExpandRate when user expands chat', () => {
      const before = prefs.get().chatExpandRate;
      prefs.recordSignal({ type: 'expanded-chat' });
      const after = prefs.get().chatExpandRate;
      expect(after).toBeGreaterThan(before);
    });

    it('decreases chatExpandRate when user collapses chat', () => {
      prefs.recordSignal({ type: 'expanded-chat' });
      prefs.recordSignal({ type: 'expanded-chat' });
      const before = prefs.get().chatExpandRate;

      prefs.recordSignal({ type: 'collapsed-chat' });
      const after = prefs.get().chatExpandRate;
      expect(after).toBeLessThan(before);
    });

    it('handles lingered-on-node signal with duration', () => {
      const before = prefs.get().diagramExpandRate;
      prefs.recordSignal({ type: 'lingered-on-node', duration: 5000 });
      const after = prefs.get().diagramExpandRate;
      // Lingering on a node implies interest in spatial/diagram content
      expect(after).toBeGreaterThanOrEqual(before);
    });

    it('longer linger durations have stronger effect', () => {
      const prefs1 = createUserPreferences();
      prefs1.setFromSurvey({ thinkingStyle: 'adaptive', name: 'T1' });
      prefs1.recordSignal({ type: 'lingered-on-node', duration: 1000 });
      const short = prefs1.get().diagramExpandRate;

      const prefs2 = createUserPreferences();
      prefs2.setFromSurvey({ thinkingStyle: 'adaptive', name: 'T2' });
      prefs2.recordSignal({ type: 'lingered-on-node', duration: 10000 });
      const long = prefs2.get().diagramExpandRate;

      expect(long).toBeGreaterThan(short);
    });

    it('handles ignored-suggestion signal', () => {
      // Ignoring suggestions should not crash and should adjust preferences
      expect(() => {
        prefs.recordSignal({ type: 'ignored-suggestion' });
      }).not.toThrow();
    });

    it('keeps weights clamped between 0 and 1', () => {
      // Spam expand signals — rate should never exceed 1
      for (let i = 0; i < 100; i++) {
        prefs.recordSignal({ type: 'expanded-diagram' });
        prefs.recordSignal({ type: 'expanded-chat' });
      }
      const snapshot = prefs.get();
      expect(snapshot.diagramExpandRate).toBeLessThanOrEqual(1);
      expect(snapshot.chatExpandRate).toBeLessThanOrEqual(1);

      // Spam collapse signals — rate should never go below 0
      for (let i = 0; i < 200; i++) {
        prefs.recordSignal({ type: 'collapsed-diagram' });
        prefs.recordSignal({ type: 'collapsed-chat' });
      }
      const after = prefs.get();
      expect(after.diagramExpandRate).toBeGreaterThanOrEqual(0);
      expect(after.chatExpandRate).toBeGreaterThanOrEqual(0);
    });
  });

  // -------------------------------------------------------
  // 3. Preference weights decay over time
  // -------------------------------------------------------
  describe('temporal decay', () => {
    beforeEach(() => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'Decay' });
    });

    it('recent signals have more influence than old ones', () => {
      const now = Date.now();

      // Record a signal "14 days ago" then one "now"
      vi.spyOn(Date, 'now').mockReturnValue(now - 14 * 24 * 60 * 60 * 1000);
      prefs.recordSignal({ type: 'expanded-diagram' });
      const afterOld = prefs.get().diagramExpandRate;

      vi.spyOn(Date, 'now').mockReturnValue(now);
      const prefsRecent = createUserPreferences();
      prefsRecent.setFromSurvey({ thinkingStyle: 'adaptive', name: 'Recent' });
      prefsRecent.recordSignal({ type: 'expanded-diagram' });
      const afterRecent = prefsRecent.get().diagramExpandRate;

      // A recent signal should have at least as much effect as an old one
      // (the old one's effect is decayed when evaluated)
      expect(afterRecent).toBeGreaterThanOrEqual(afterOld);
    });

    it('uses exponential decay with 7-day halflife', () => {
      const now = Date.now();
      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

      // Record signal at time 0
      vi.spyOn(Date, 'now').mockReturnValue(now);
      prefs.recordSignal({ type: 'expanded-diagram' });
      const immediate = prefs.get().diagramExpandRate;
      const baseline = createUserPreferences();
      baseline.setFromSurvey({ thinkingStyle: 'adaptive', name: 'B' });
      const baselineRate = baseline.get().diagramExpandRate;
      const immediateDelta = immediate - baselineRate;

      // After 7 days the signal's contribution should be roughly halved
      vi.spyOn(Date, 'now').mockReturnValue(now + SEVEN_DAYS_MS);
      const afterHalflife = prefs.get().diagramExpandRate;
      const decayedDelta = afterHalflife - baselineRate;

      // Allow some tolerance — decayed delta should be roughly half
      if (immediateDelta > 0.01) {
        const ratio = decayedDelta / immediateDelta;
        expect(ratio).toBeGreaterThan(0.3);
        expect(ratio).toBeLessThan(0.7);
      }
    });

    it('signals older than several halflives have negligible effect', () => {
      const now = Date.now();
      const MANY_DAYS_MS = 42 * 24 * 60 * 60 * 1000; // 6 halflives

      vi.spyOn(Date, 'now').mockReturnValue(now);
      prefs.recordSignal({ type: 'expanded-diagram' });

      vi.spyOn(Date, 'now').mockReturnValue(now + MANY_DAYS_MS);
      const baseline = createUserPreferences();
      baseline.setFromSurvey({ thinkingStyle: 'adaptive', name: 'B' });

      const decayed = prefs.get().diagramExpandRate;
      const base = baseline.get().diagramExpandRate;

      // After 6 halflives, signal should be ~1/64 of original — essentially baseline
      expect(Math.abs(decayed - base)).toBeLessThan(0.05);
    });
  });

  // -------------------------------------------------------
  // 4. Explicit preference override
  // -------------------------------------------------------
  describe('setPreference (explicit override)', () => {
    beforeEach(() => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'Override' });
    });

    it('sets a hard preference value', () => {
      prefs.setPreference('preferredDiagramTypes', { flowchart: 1.0 });
      const snapshot = prefs.get();
      expect(snapshot.preferredDiagramTypes.flowchart).toBe(1.0);
    });

    it('explicit preferences are not decayed over time', () => {
      const now = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(now);

      prefs.setPreference('preferredDiagramTypes', { flowchart: 1.0 });

      // Fast-forward 30 days
      vi.spyOn(Date, 'now').mockReturnValue(now + 30 * 24 * 60 * 60 * 1000);
      const snapshot = prefs.get();
      expect(snapshot.preferredDiagramTypes.flowchart).toBe(1.0);
    });

    it('explicit preference overrides learned weights', () => {
      // Record many collapse signals to lower diagram rate
      for (let i = 0; i < 20; i++) {
        prefs.recordSignal({ type: 'collapsed-diagram' });
      }

      // Then set explicit override
      prefs.setPreference('diagramExpandRate', 0.9);
      expect(prefs.get().diagramExpandRate).toBe(0.9);
    });

    it('can set preferredChatTone explicitly', () => {
      prefs.setPreference('preferredChatTone', 'socratic');
      expect(prefs.get().preferredChatTone).toBe('socratic');
    });

    it('can set thinkingStyle explicitly', () => {
      prefs.setPreference('thinkingStyle', 'structural');
      expect(prefs.get().thinkingStyle).toBe('structural');
    });
  });

  // -------------------------------------------------------
  // 5. Serialization
  // -------------------------------------------------------
  describe('serialization', () => {
    it('toJSON() produces a JSON-serializable object', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'Persist' });
      prefs.recordSignal({ type: 'expanded-diagram' });
      prefs.recordSignal({ type: 'expanded-chat' });

      const json = prefs.toJSON();
      expect(() => JSON.stringify(json)).not.toThrow();
      expect(json.userName).toBe('Persist');
      expect(json.thinkingStyle).toBe('visual');
    });

    it('fromJSON() restores preferences from serialized data', () => {
      prefs.setFromSurvey({ thinkingStyle: 'verbal', name: 'Restored' });
      prefs.recordSignal({ type: 'expanded-chat' });
      prefs.setPreference('preferredChatTone', 'validating');

      const json = prefs.toJSON();
      const jsonString = JSON.stringify(json);

      // Create a new instance and restore
      const restored = createUserPreferences();
      restored.fromJSON(JSON.parse(jsonString));

      const original = prefs.get();
      const restoredSnapshot = restored.get();

      expect(restoredSnapshot.userName).toBe(original.userName);
      expect(restoredSnapshot.thinkingStyle).toBe(original.thinkingStyle);
      expect(restoredSnapshot.preferredChatTone).toBe(original.preferredChatTone);
      expect(restoredSnapshot.chatExpandRate).toBeCloseTo(original.chatExpandRate, 5);
      expect(restoredSnapshot.diagramExpandRate).toBeCloseTo(original.diagramExpandRate, 5);
    });

    it('preserves explicit override markers through serialization', () => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'Explicit' });
      prefs.setPreference('preferredDiagramTypes', { flowchart: 1.0 });

      const json = prefs.toJSON();
      const restored = createUserPreferences();
      restored.fromJSON(json);

      const now = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(now + 30 * 24 * 60 * 60 * 1000);

      // Explicit preference should survive decay even after restore
      expect(restored.get().preferredDiagramTypes.flowchart).toBe(1.0);
    });

    it('roundtrips layout preferences', () => {
      prefs.setFromSurvey({ thinkingStyle: 'structural', name: 'Layout' });

      const original = prefs.get().layoutPreferences;
      const json = prefs.toJSON();

      const restored = createUserPreferences();
      restored.fromJSON(json);

      expect(restored.get().layoutPreferences).toEqual(original);
    });
  });

  // -------------------------------------------------------
  // 6. Recommendation
  // -------------------------------------------------------
  describe('getRecommendation', () => {
    it('recommends diagrams for visual thinkers on research questions', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'V' });

      const rec = prefs.getRecommendation({ questionType: 'research' });
      expect(rec.diagram).toBeDefined();
      expect(typeof rec.diagram).toBe('string');
      expect(rec.layout).toBeDefined();
    });

    it('recommends chat-forward layout for verbal thinkers', () => {
      prefs.setFromSurvey({ thinkingStyle: 'verbal', name: 'W' });

      const rec = prefs.getRecommendation({ questionType: 'research' });
      expect(rec.chatTone).toBeDefined();
      expect(typeof rec.chatTone).toBe('string');
    });

    it('respects learned preferences in recommendations', () => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'L' });

      // Train toward diagrams
      for (let i = 0; i < 10; i++) {
        prefs.recordSignal({ type: 'expanded-diagram' });
      }

      const rec = prefs.getRecommendation({ questionType: 'exploration' });
      // After heavy diagram usage, recommendation should favor diagrams
      expect(rec.diagram).toBeDefined();
    });

    it('respects explicit overrides in recommendations', () => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'E' });
      prefs.setPreference('preferredDiagramTypes', { flowchart: 1.0 });

      const rec = prefs.getRecommendation({ questionType: 'planning' });
      expect(rec.diagram).toBe('flowchart');
    });

    it('returns chatTone in recommendation', () => {
      prefs.setFromSurvey({ thinkingStyle: 'verbal', name: 'T' });
      prefs.setPreference('preferredChatTone', 'direct');

      const rec = prefs.getRecommendation({ questionType: 'debugging' });
      expect(rec.chatTone).toBe('direct');
    });

    it('returns layout in recommendation', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'L' });

      const rec = prefs.getRecommendation({ questionType: 'brainstorm' });
      expect(rec.layout).toBeDefined();
      expect(typeof rec.layout).toBe('string');
    });
  });

  // -------------------------------------------------------
  // 7. Reset
  // -------------------------------------------------------
  describe('resetToDefaults', () => {
    it('clears learned preferences back to survey baseline', () => {
      prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'Reset' });

      // Accumulate signals
      for (let i = 0; i < 20; i++) {
        prefs.recordSignal({ type: 'expanded-chat' });
        prefs.recordSignal({ type: 'collapsed-diagram' });
      }
      prefs.setPreference('preferredChatTone', 'socratic');

      const modified = prefs.get();

      prefs.resetToDefaults();
      const reset = prefs.get();

      // userName and thinkingStyle should be preserved (survey baseline)
      expect(reset.userName).toBe('Reset');
      expect(reset.thinkingStyle).toBe('visual');

      // Learned weights should be back to survey defaults, not the modified values
      const freshVisual = createUserPreferences();
      freshVisual.setFromSurvey({ thinkingStyle: 'visual', name: 'Reset' });
      const baseline = freshVisual.get();

      expect(reset.diagramExpandRate).toBeCloseTo(baseline.diagramExpandRate, 5);
      expect(reset.chatExpandRate).toBeCloseTo(baseline.chatExpandRate, 5);
    });

    it('clears explicit overrides', () => {
      prefs.setFromSurvey({ thinkingStyle: 'adaptive', name: 'R' });
      prefs.setPreference('preferredDiagramTypes', { flowchart: 1.0 });

      prefs.resetToDefaults();

      const snapshot = prefs.get();
      // Flowchart should no longer be hard-set to 1.0
      expect(snapshot.preferredDiagramTypes.flowchart ?? 0).toBeLessThan(1.0);
    });

    it('preserves survey identity after reset', () => {
      prefs.setFromSurvey({ thinkingStyle: 'structural', name: 'Identity' });
      prefs.resetToDefaults();

      const snapshot = prefs.get();
      expect(snapshot.userName).toBe('Identity');
      expect(snapshot.thinkingStyle).toBe('structural');
    });
  });
});
