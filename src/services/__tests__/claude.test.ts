import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { callClaude, testConnection } from '~/services/claude';

describe('claude service', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('callClaude', () => {
    it('sends correct request shape to Anthropic API', async () => {
      const mockResponse = {
        ok: true,
        json: () => Promise.resolve({
          content: [{ type: 'text', text: 'Hello!' }],
          model: 'claude-sonnet-4-5-20250929',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      };
      vi.mocked(globalThis.fetch).mockResolvedValue(mockResponse as any);

      await callClaude('test-key', 'system prompt', 'user message', 512);

      expect(globalThis.fetch).toHaveBeenCalledWith(
        'https://api.anthropic.com/v1/messages',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'x-api-key': 'test-key',
            'anthropic-version': '2023-06-01',
          }),
        }),
      );

      const callArgs = vi.mocked(globalThis.fetch).mock.calls[0];
      const body = JSON.parse((callArgs[1] as any).body);
      expect(body.model).toBe('claude-sonnet-4-5-20250929');
      expect(body.max_tokens).toBe(512);
      expect(body.system).toBe('system prompt');
      expect(body.messages).toEqual([{ role: 'user', content: 'user message' }]);
    });

    it('returns text content from response', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          content: [{ type: 'text', text: 'The answer is 42' }],
          model: 'claude-sonnet-4-5-20250929',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      } as any);

      const result = await callClaude('key', 'sys', 'msg');
      expect(result).toBe('The answer is 42');
    });

    it('throws on error responses', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Unauthorized'),
      } as any);

      await expect(callClaude('bad-key', 'sys', 'msg')).rejects.toThrow(
        'Claude API error (401): Unauthorized',
      );
    });

    it('returns empty string when content is empty', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          content: [],
          model: 'claude-sonnet-4-5-20250929',
          usage: { input_tokens: 1, output_tokens: 0 },
        }),
      } as any);

      const result = await callClaude('key', 'sys', 'msg');
      expect(result).toBe('');
    });
  });

  describe('testConnection', () => {
    it('returns true when API call succeeds', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          content: [{ type: 'text', text: 'ok' }],
          model: 'claude-sonnet-4-5-20250929',
          usage: { input_tokens: 5, output_tokens: 1 },
        }),
      } as any);

      expect(await testConnection('valid-key')).toBe(true);
    });

    it('returns false when API call fails', async () => {
      vi.mocked(globalThis.fetch).mockResolvedValue({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Unauthorized'),
      } as any);

      expect(await testConnection('bad-key')).toBe(false);
    });
  });
});
