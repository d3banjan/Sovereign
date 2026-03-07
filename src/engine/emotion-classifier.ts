import type { EmotionState, EmotionSignals } from '../types';

const LEXICONS: Record<EmotionState, string[]> = {
  exhausted: [
    'tired', 'exhausted', 'drained', 'can\'t', 'cant', 'done', 'overwhelmed',
    'ugh', 'sleep', 'nap', 'burnout', 'burned', 'empty', 'fog', 'heavy',
    'slow', 'pointless', 'whatever', 'meh', 'blah', 'numb',
  ],
  anxious: [
    'worried', 'anxiety', 'anxious', 'panic', 'scared', 'nervous', 'stress',
    'stressed', 'help', 'what if', 'afraid', 'fear', 'doom', 'spiral',
    'racing', 'breath', 'tight', 'wrong', 'mistake', 'fail', 'failing',
  ],
  hyperfocused: [
    'idea', 'wait', 'actually', 'pattern', 'connection', 'realize', 'realized',
    'interesting', 'thought', 'theory', 'hypothesis', 'maybe', 'consider',
    'fascinating', 'insight', 'eureka', 'discovery', 'link', 'structure',
    'framework', 'system', 'solve', 'solved', 'brilliant',
  ],
  neutral: [],
};

function scoreLexical(text: string): Record<EmotionState, number> {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/);
  const wordCount = Math.max(words.length, 1);

  const scores: Record<EmotionState, number> = {
    exhausted: 0,
    anxious: 0,
    hyperfocused: 0,
    neutral: 0.3, // baseline
  };

  for (const [state, lexicon] of Object.entries(LEXICONS) as [EmotionState, string[]][]) {
    for (const keyword of lexicon) {
      if (keyword.includes(' ')) {
        // Multi-word match
        if (lower.includes(keyword)) scores[state] += 1.5 / wordCount;
      } else {
        for (const word of words) {
          if (word === keyword || word.startsWith(keyword)) {
            scores[state] += 1.0 / wordCount;
          }
        }
      }
    }
  }

  return scores;
}

function scorePunctuation(text: string): { exclamation: number; question: number; ellipsis: number } {
  const len = Math.max(text.length, 1);
  return {
    exclamation: (text.match(/!/g) || []).length / len * 100,
    question: (text.match(/\?/g) || []).length / len * 100,
    ellipsis: (text.match(/\.\.\./g) || []).length / len * 100,
  };
}

export function buildSignals(
  text: string,
  typingSpeed: number,
  backspaceRatio: number
): EmotionSignals {
  return {
    lexicalScores: scoreLexical(text),
    punctuationDensity: scorePunctuation(text),
    typingSpeed,
    backspaceRatio,
    textLength: text.length,
  };
}

export function classifyEmotion(signals: EmotionSignals): { state: EmotionState; confidence: number } {
  const scores: Record<EmotionState, number> = { ...signals.lexicalScores };

  // Punctuation adjustments
  const { exclamation, question, ellipsis } = signals.punctuationDensity;
  if (exclamation > 0.5 || question > 0.8) scores.anxious += 0.3;
  if (ellipsis > 0.3) scores.exhausted += 0.3;

  // Typing speed adjustments
  if (signals.typingSpeed > 0) {
    if (signals.typingSpeed < 2) scores.exhausted += 0.4; // slow
    if (signals.typingSpeed > 6) scores.hyperfocused += 0.3; // fast
  }

  // Backspace ratio: high backspacing suggests anxiety
  if (signals.backspaceRatio > 0.2) scores.anxious += 0.3;

  // Text length
  if (signals.textLength < 20) scores.exhausted += 0.2;
  if (signals.textLength > 200) scores.hyperfocused += 0.2;

  // Find winner
  let maxState: EmotionState = 'neutral';
  let maxScore = scores.neutral;

  for (const [state, score] of Object.entries(scores) as [EmotionState, number][]) {
    if (score > maxScore) {
      maxScore = score;
      maxState = state;
    }
  }

  // Confidence is relative dominance
  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);
  const confidence = totalScore > 0 ? maxScore / totalScore : 0.5;

  // Only classify non-neutral if confidence is meaningful
  if (maxState !== 'neutral' && confidence < 0.35) {
    return { state: 'neutral', confidence: 0.5 };
  }

  return { state: maxState, confidence };
}
