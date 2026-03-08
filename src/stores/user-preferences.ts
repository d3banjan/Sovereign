export type ThinkingStyle = 'visual' | 'verbal' | 'structural' | 'adaptive';

export type PreferenceSignal =
  | { type: 'expanded-diagram' }
  | { type: 'collapsed-diagram' }
  | { type: 'expanded-chat' }
  | { type: 'collapsed-chat' }
  | { type: 'lingered-on-node'; duration: number }
  | { type: 'ignored-suggestion' };

interface StoredSignal {
  signalType: string;
  timestamp: number;
  value: number; // magnitude of adjustment
  target: 'diagram' | 'chat' | 'none';
  direction: number; // +1 or -1
}

interface PreferencesSnapshot {
  userName: string;
  thinkingStyle: ThinkingStyle;
  diagramExpandRate: number;
  chatExpandRate: number;
  preferredDiagramTypes: Record<string, number>;
  preferredChatTone: string;
  layoutPreferences: Record<string, unknown>;
}

interface RecommendationContext {
  questionType: string;
}

interface Recommendation {
  diagram: string;
  chatTone: string;
  layout: string;
}

export interface UserPreferences {
  setFromSurvey(survey: { thinkingStyle: ThinkingStyle; name: string }): void;
  get(): PreferencesSnapshot;
  recordSignal(signal: PreferenceSignal): void;
  setPreference(key: string, value: unknown): void;
  toJSON(): Record<string, unknown>;
  fromJSON(data: Record<string, unknown>): void;
  getRecommendation(context: RecommendationContext): Recommendation;
  resetToDefaults(): void;
}

const HALFLIFE_DAYS = 7;
const SIGNAL_STRENGTH = 0.05;

interface BaselineWeights {
  diagramExpandRate: number;
  chatExpandRate: number;
  preferredDiagramTypes: Record<string, number>;
  preferredChatTone: string;
  layoutPreferences: Record<string, unknown>;
}

function getBaselineForStyle(style: ThinkingStyle): BaselineWeights {
  switch (style) {
    case 'visual':
      return {
        diagramExpandRate: 0.7,
        chatExpandRate: 0.3,
        preferredDiagramTypes: { mindmap: 0.8, flowchart: 0.7, diagram: 0.6 },
        preferredChatTone: 'concise',
        layoutPreferences: { primary: 'canvas', sidebar: 'collapsed' },
      };
    case 'verbal':
      return {
        diagramExpandRate: 0.3,
        chatExpandRate: 0.7,
        preferredDiagramTypes: { outline: 0.4 },
        preferredChatTone: 'conversational',
        layoutPreferences: { primary: 'chat', sidebar: 'expanded' },
      };
    case 'structural':
      return {
        diagramExpandRate: 0.5,
        chatExpandRate: 0.4,
        preferredDiagramTypes: { tree: 0.6, hierarchy: 0.5, flowchart: 0.4 },
        preferredChatTone: 'analytical',
        layoutPreferences: { primary: 'structured', sidebar: 'auto' },
      };
    case 'adaptive':
      return {
        diagramExpandRate: 0.5,
        chatExpandRate: 0.5,
        preferredDiagramTypes: { mindmap: 0.4, flowchart: 0.4 },
        preferredChatTone: 'balanced',
        layoutPreferences: { primary: 'adaptive', sidebar: 'auto' },
      };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function createUserPreferences(): UserPreferences {
  let userName = '';
  let thinkingStyle: ThinkingStyle = 'adaptive';
  let baseline: BaselineWeights = getBaselineForStyle('adaptive');
  let signals: StoredSignal[] = [];
  let explicitOverrides: Record<string, unknown> = {};

  function decayFactor(timestampMs: number): number {
    const now = Date.now();
    const daysSince = (now - timestampMs) / (24 * 60 * 60 * 1000);
    return Math.pow(0.5, daysSince / HALFLIFE_DAYS);
  }

  function computeEffectiveRates(): { diagramExpandRate: number; chatExpandRate: number } {
    let diagramDelta = 0;
    let chatDelta = 0;

    for (const sig of signals) {
      const decay = decayFactor(sig.timestamp);
      const contribution = sig.value * sig.direction * decay;
      if (sig.target === 'diagram') {
        diagramDelta += contribution;
      } else if (sig.target === 'chat') {
        chatDelta += contribution;
      }
    }

    let diagramRate = clamp(baseline.diagramExpandRate + diagramDelta, 0, 1);
    let chatRate = clamp(baseline.chatExpandRate + chatDelta, 0, 1);

    if ('diagramExpandRate' in explicitOverrides) {
      diagramRate = explicitOverrides.diagramExpandRate as number;
    }
    if ('chatExpandRate' in explicitOverrides) {
      chatRate = explicitOverrides.chatExpandRate as number;
    }

    return { diagramExpandRate: diagramRate, chatExpandRate: chatRate };
  }

  function getEffectiveDiagramTypes(): Record<string, number> {
    if ('preferredDiagramTypes' in explicitOverrides) {
      return explicitOverrides.preferredDiagramTypes as Record<string, number>;
    }
    return { ...baseline.preferredDiagramTypes };
  }

  function getEffectiveChatTone(): string {
    if ('preferredChatTone' in explicitOverrides) {
      return explicitOverrides.preferredChatTone as string;
    }
    return baseline.preferredChatTone;
  }

  function getEffectiveThinkingStyle(): ThinkingStyle {
    if ('thinkingStyle' in explicitOverrides) {
      return explicitOverrides.thinkingStyle as ThinkingStyle;
    }
    return thinkingStyle;
  }

  const self: UserPreferences = {
    setFromSurvey(survey) {
      userName = survey.name;
      thinkingStyle = survey.thinkingStyle;
      baseline = getBaselineForStyle(survey.thinkingStyle);
      signals = [];
      explicitOverrides = {};
    },

    get(): PreferencesSnapshot {
      const rates = computeEffectiveRates();
      return {
        userName,
        thinkingStyle: getEffectiveThinkingStyle(),
        diagramExpandRate: rates.diagramExpandRate,
        chatExpandRate: rates.chatExpandRate,
        preferredDiagramTypes: getEffectiveDiagramTypes(),
        preferredChatTone: getEffectiveChatTone(),
        layoutPreferences: { ...baseline.layoutPreferences },
      };
    },

    recordSignal(signal: PreferenceSignal) {
      const timestamp = Date.now();

      switch (signal.type) {
        case 'expanded-diagram':
          signals.push({ signalType: signal.type, timestamp, value: SIGNAL_STRENGTH, target: 'diagram', direction: 1 });
          break;
        case 'collapsed-diagram':
          signals.push({ signalType: signal.type, timestamp, value: SIGNAL_STRENGTH, target: 'diagram', direction: -1 });
          break;
        case 'expanded-chat':
          signals.push({ signalType: signal.type, timestamp, value: SIGNAL_STRENGTH, target: 'chat', direction: 1 });
          break;
        case 'collapsed-chat':
          signals.push({ signalType: signal.type, timestamp, value: SIGNAL_STRENGTH, target: 'chat', direction: -1 });
          break;
        case 'lingered-on-node': {
          // Duration in ms, scale the strength proportionally (capped)
          const strength = Math.min(signal.duration / 10000, 1) * SIGNAL_STRENGTH;
          signals.push({ signalType: signal.type, timestamp, value: strength, target: 'diagram', direction: 1 });
          break;
        }
        case 'ignored-suggestion':
          // Minor adjustment, record but with very small effect
          signals.push({ signalType: signal.type, timestamp, value: SIGNAL_STRENGTH * 0.1, target: 'none', direction: -1 });
          break;
      }
    },

    setPreference(key: string, value: unknown) {
      explicitOverrides[key] = value;
    },

    toJSON(): Record<string, unknown> {
      return {
        userName,
        thinkingStyle,
        baseline,
        signals,
        explicitOverrides,
      };
    },

    fromJSON(data: Record<string, unknown>) {
      userName = data.userName as string;
      thinkingStyle = data.thinkingStyle as ThinkingStyle;
      baseline = data.baseline as BaselineWeights;
      signals = data.signals as StoredSignal[];
      explicitOverrides = data.explicitOverrides as Record<string, unknown>;
    },

    getRecommendation(context: RecommendationContext): Recommendation {
      const snapshot = self.get();
      const diagramTypes = snapshot.preferredDiagramTypes;

      // Pick highest-weighted diagram type
      let bestDiagram = 'mindmap';
      let bestWeight = -1;
      for (const [type, weight] of Object.entries(diagramTypes)) {
        if (weight > bestWeight) {
          bestWeight = weight;
          bestDiagram = type;
        }
      }

      const chatTone = snapshot.preferredChatTone;

      // Layout based on thinking style and rates
      let layout: string;
      if (snapshot.diagramExpandRate > snapshot.chatExpandRate) {
        layout = 'diagram-forward';
      } else if (snapshot.chatExpandRate > snapshot.diagramExpandRate) {
        layout = 'chat-forward';
      } else {
        layout = 'balanced';
      }

      return { diagram: bestDiagram, chatTone, layout };
    },

    resetToDefaults() {
      // Preserve userName and thinkingStyle, reset everything else
      baseline = getBaselineForStyle(thinkingStyle);
      signals = [];
      explicitOverrides = {};
    },
  };

  return self;
}
