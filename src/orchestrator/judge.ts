import { callClaude } from '~/services/claude';
import type { AgentRegistry, AgentManifest } from '~/agents/agent-registry';

export interface AgentTask {
  agentName: string;
  input: string;
  context: Record<string, unknown>;
  priority: number;
}

export interface TaskManifest {
  tasks: AgentTask[];
}

export interface EvaluateInput {
  userInput: string;
  emotionSignals: { wpm: number; backspaceRatio: number };
  canvasContext: { nodeCount: number; recentTopics: string[] };
  chatHistory?: unknown[];
  budget?: string;
}

export interface JudgeOptions {
  registry: AgentRegistry;
  apiKey?: string;
  model?: string;
}

export interface Judge {
  evaluate(input: EvaluateInput): Promise<TaskManifest>;
}

const SYSTEM_PROMPT = `You are the Judge — an orchestration agent that decomposes user input into tasks for specialist agents.

You receive:
- The user's input text
- Emotional signals (typing speed, backspace ratio)
- Canvas context (node count, recent topics)
- Available agents and their capabilities

You must respond with ONLY a JSON object matching this schema:
{
  "tasks": [
    {
      "agentName": "<agent name from registry>",
      "input": "<specific instruction for this agent>",
      "context": { <agent-specific context> },
      "priority": <number, lower = higher priority>
    }
  ]
}

Rules:
- Chat agent (emotional validation) should have lowest priority number (runs first)
- Memory agent gets: summary + searchTerms (NOT full chatHistory)
- Diagrammer agent gets: directive + structured data (NOT raw conversation)
- Only chat agent gets chatHistory in its context
- For trivial inputs ("hi", "thanks", "hey there"), dispatch ONLY to chat agent
- Always include required fields: agentName, input, context, priority`;

function buildUserPrompt(input: EvaluateInput, availableAgents: AgentManifest[]): string {
  const agentList = availableAgents
    .map((a) => `- ${a.name}: ${a.description} [triggers: ${a.triggers.join(', ')}]`)
    .join('\n');

  const parts = [
    `User input: ${input.userInput}`,
    `\nEmotional signals: WPM=${input.emotionSignals.wpm}, backspaceRatio=${input.emotionSignals.backspaceRatio}`,
    `\nCanvas context: ${input.canvasContext.nodeCount} nodes, recent topics: [${input.canvasContext.recentTopics.join(', ')}]`,
    `\nAvailable agents:\n${agentList}`,
  ];

  if (input.chatHistory && input.chatHistory.length > 0) {
    parts.push(`\nChat history available: ${input.chatHistory.length} messages`);
  }

  return parts.join('');
}

function extractJson(raw: string): unknown {
  // Try direct parse first
  try {
    return JSON.parse(raw);
  } catch {
    // Try extracting from markdown code fence
    const match = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      return JSON.parse(match[1].trim());
    }
    throw new Error('Could not parse JSON from response');
  }
}

function isValidManifest(parsed: unknown): parsed is TaskManifest {
  if (!parsed || typeof parsed !== 'object') return false;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.tasks)) return false;
  return obj.tasks.every(
    (t: unknown) =>
      t &&
      typeof t === 'object' &&
      'agentName' in (t as Record<string, unknown>) &&
      'input' in (t as Record<string, unknown>)
  );
}

function makeChatFallback(userInput: string): TaskManifest {
  return {
    tasks: [
      {
        agentName: 'chat',
        input: userInput,
        context: {},
        priority: 0,
      },
    ],
  };
}

export function createJudge(options: JudgeOptions): Judge {
  const { registry, apiKey = '', model = 'claude-sonnet-4-5-20250929' } = options;

  return {
    async evaluate(input: EvaluateInput): Promise<TaskManifest> {
      // Query registry for trigger-matching agents
      const inputWords = input.userInput.toLowerCase().split(/\s+/);
      registry.findByTriggers(inputWords);

      // Determine available agents based on budget
      let availableAgents: AgentManifest[];
      if (input.budget && input.budget !== 'unlimited') {
        registry.filterByCostTier(input.budget as 'low' | 'medium' | 'high');
        availableAgents = registry.filterByCostTier(input.budget as 'low' | 'medium' | 'high');
      } else {
        availableAgents = registry.listAll();
      }

      const userPrompt = buildUserPrompt(input, availableAgents);

      // Call LLM — errors propagate (never swallowed)
      const raw = await callClaude(apiKey, SYSTEM_PROMPT, userPrompt, 2048, model);

      // Parse response — fall back to chat-only on parse failure
      let parsed: unknown;
      try {
        parsed = extractJson(raw);
      } catch {
        return makeChatFallback(input.userInput);
      }

      if (!isValidManifest(parsed)) {
        return makeChatFallback(input.userInput);
      }

      // Normalize tasks: ensure all required fields
      const tasks: AgentTask[] = parsed.tasks.map((t, i) => ({
        agentName: t.agentName,
        input: t.input,
        context: t.context ?? {},
        priority: t.priority ?? i,
      }));

      return { tasks };
    },
  };
}
