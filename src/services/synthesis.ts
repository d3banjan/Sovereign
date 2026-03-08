import { callClaude } from './claude';
import type { SpatialNode, NodeConnection, EmotionState } from '../types';

const SYNTHESIS_SYSTEM = `You are a quiet, reflective mirror for the user's thoughts. You are not a therapist or advisor. You observe patterns, notice connections, and gently surface what the user might not have seen yet.

Your role:
- Identify thematic connections between scattered thoughts
- Surface recurring patterns or tensions
- Phrase observations gently, as invitations not prescriptions
- Never diagnose, prescribe, or give unsolicited advice
- Keep responses concise and spacious — use short paragraphs with breathing room
- Use warm, grounded language — no corporate jargon or clinical terms`;

export async function synthesizeConnections(
  nodes: SpatialNode[],
  apiKey: string,
  pastContext?: string[]
): Promise<NodeConnection[]> {
  if (nodes.length < 2) return [];

  const nodeTexts = nodes
    .map((n, i) => `[${i}] "${n.text}"`)
    .join('\n');

  let contextSection = '';
  if (pastContext && pastContext.length > 0) {
    contextSection = `\n\nRelevant past thoughts for additional context:\n${pastContext.map((t) => `- "${t}"`).join('\n')}`;
  }

  const prompt = `Here are scattered thoughts from a brain dump. Identify pairs that share thematic connections. For each pair, rate the connection strength from 0.3 (loose association) to 1.0 (strong thematic link).

Respond ONLY with valid JSON array. Each item: {"from": <index>, "to": <index>, "strength": <number>, "reason": "<one short phrase>"}

Max 5 connections. Only include genuinely meaningful connections.

Thoughts:
${nodeTexts}${contextSection}`;

  try {
    const response = await callClaude(apiKey, SYNTHESIS_SYSTEM, prompt, 512);

    // Extract JSON from response
    const jsonMatch = response.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const raw = JSON.parse(jsonMatch[0]) as Array<{
      from: number;
      to: number;
      strength: number;
      reason: string;
    }>;

    return raw
      .filter((r) => r.from >= 0 && r.from < nodes.length && r.to >= 0 && r.to < nodes.length && r.from !== r.to)
      .map((r) => ({
        id: crypto.randomUUID(),
        fromId: nodes[r.from].id,
        toId: nodes[r.to].id,
        strength: Math.min(1, Math.max(0.1, r.strength)),
      }));
  } catch (err) {
    console.error('Synthesis failed:', err);
    return [];
  }
}

export async function generateReflection(
  nodeTexts: string[],
  currentEmotion: EmotionState,
  apiKey: string
): Promise<string> {
  const prompt = `The user just brain-dumped these thoughts (they seem to be feeling ${currentEmotion}):

${nodeTexts.map((t) => `- ${t}`).join('\n')}

Offer a brief, gentle reflection. 2-3 short sentences max. Notice a pattern or connection they might find interesting. Do not advise or diagnose.`;

  try {
    return await callClaude(apiKey, SYNTHESIS_SYSTEM, prompt, 256);
  } catch {
    return '';
  }
}
