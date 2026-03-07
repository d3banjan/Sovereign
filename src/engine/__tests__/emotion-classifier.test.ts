import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('~/services/claude', () => ({
  callClaude: vi.fn(),
}));

vi.mock('~/services/api-key-store', () => ({
  getApiKey: vi.fn().mockResolvedValue('test-key'),
}));

import { classifyEmotion } from '~/engine/emotion-classifier';
import { callClaude } from '~/services/claude';

const mockCallClaude = vi.mocked(callClaude);

describe('emotion-classifier', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('parses valid JSON response', async () => {
    mockCallClaude.mockResolvedValue('{"state": "anxious", "confidence": 0.85}');
    const result = await classifyEmotion('worried about everything', 5, 0.3);
    expect(result.state).toBe('anxious');
    expect(result.confidence).toBe(0.85);
  });

  it('strips markdown code fences', async () => {
    mockCallClaude.mockResolvedValue('```json\n{"state": "exhausted", "confidence": 0.9}\n```');
    const result = await classifyEmotion('so tired', 2, 0.05);
    expect(result.state).toBe('exhausted');
    expect(result.confidence).toBe(0.9);
  });

  it('falls back to neutral on invalid JSON', async () => {
    mockCallClaude.mockResolvedValue('I think you are feeling sad');
    const result = await classifyEmotion('feeling down', 3, 0.1);
    expect(result.state).toBe('neutral');
    expect(result.confidence).toBe(0.5);
  });

  it('falls back to neutral on invalid state', async () => {
    mockCallClaude.mockResolvedValue('{"state": "happy", "confidence": 0.9}');
    const result = await classifyEmotion('great day', 4, 0.05);
    expect(result.state).toBe('neutral');
    expect(result.confidence).toBe(0.5);
  });

  it('clamps confidence to [0, 1]', async () => {
    mockCallClaude.mockResolvedValue('{"state": "hyperfocused", "confidence": 1.5}');
    const result = await classifyEmotion('eureka moment', 8, 0.01);
    expect(result.confidence).toBe(1);
  });

  it('sends typing signals in the prompt', async () => {
    mockCallClaude.mockResolvedValue('{"state": "neutral", "confidence": 0.5}');
    await classifyEmotion('hello', 6.5, 0.25);
    const promptArg = mockCallClaude.mock.calls[0][2];
    expect(promptArg).toContain('6.5');
    expect(promptArg).toContain('25%');
  });

  it('uses claude-haiku model', async () => {
    mockCallClaude.mockResolvedValue('{"state": "neutral", "confidence": 0.5}');
    await classifyEmotion('test', 3, 0.1);
    expect(mockCallClaude.mock.calls[0][4]).toContain('haiku');
  });

  it('includes temporal context in the prompt', async () => {
    mockCallClaude.mockResolvedValue('{"state": "neutral", "confidence": 0.5}');
    await classifyEmotion('test', 3, 0.1);
    const promptArg = mockCallClaude.mock.calls[0][2];
    expect(promptArg).toContain('Time context:');
  });

  it('includes temporal bias in system prompt', async () => {
    mockCallClaude.mockResolvedValue('{"state": "neutral", "confidence": 0.5}');
    await classifyEmotion('test', 3, 0.1);
    const systemArg = mockCallClaude.mock.calls[0][1];
    expect(systemArg).toContain('time-of-day');
  });
});
