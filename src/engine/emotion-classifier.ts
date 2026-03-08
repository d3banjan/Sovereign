import type { EmotionState } from '../types';
import { callClaude } from '../services/claude';
import { getApiKey } from '../services/api-key-store';
import { getTemporalContext } from './temporal-context';

const EMOTION_SYSTEM = `You classify the emotional state of a brain dump into exactly one of: neutral, exhausted, anxious, hyperfocused.

Consider both the text content and the typing behavior signals provided.
Factor in time-of-day context. Late night typing biases toward exhaustion.

Respond with ONLY a JSON object: {"state": "<emotion>", "confidence": <0.0-1.0>}`;

export async function classifyEmotion(
  text: string,
  typingSpeed: number,
  backspaceRatio: number
): Promise<{ state: EmotionState; confidence: number }> {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new Error('API key required for emotion classification');
  }

  const prompt = `Text: "${text}"

Typing speed: ${typingSpeed.toFixed(1)} chars/sec
Backspace ratio: ${(backspaceRatio * 100).toFixed(0)}%
Text length: ${text.length} chars
Time context: ${getTemporalContext()}`;

  const response = await callClaude(
    apiKey,
    EMOTION_SYSTEM,
    prompt,
    64,
    'claude-haiku-4-5-20251001'
  );

  console.log('Haiku raw response:', response);

  // Haiku may wrap response in markdown code fences
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { state: 'neutral', confidence: 0.5 };
  }
  const parsed = JSON.parse(jsonMatch[0]);
  const state = parsed.state as EmotionState;
  const confidence = Math.min(1, Math.max(0, parsed.confidence));

  if (!['neutral', 'exhausted', 'anxious', 'hyperfocused'].includes(state)) {
    return { state: 'neutral', confidence: 0.5 };
  }

  return { state, confidence };
}
