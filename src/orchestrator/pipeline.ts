/**
 * Orchestration Pipeline — bridges BrainDumpInput to the Rust backend
 * and routes agent events through the CanvasEventReducer.
 *
 * Flow: user input → invoke('decompose_input') → per-task agent dispatch
 *       → CanvasEvent[] → reducer.applyBatch → canvas updates
 */
import { invoke } from '@tauri-apps/api/core';
import { callClaude } from '~/services/claude';
import { getApiKey } from '~/services/api-key-store';
import type { CanvasEvent } from '~/orchestrator/event-protocol';
import type { CanvasEventReducer } from '~/stores/canvas-event-reducer';
import { showStatus } from '~/components/StatusMessages';

// ── Types matching Rust IPC contract ────────────────────────────────

interface AgentTask {
  agentName: string;
  input: string;
  context: Record<string, unknown>;
  priority: number;
}

interface TaskManifest {
  tasks: AgentTask[];
  inferredIntent: string;
  suggestedLayout: string;
}

// ── Pipeline ────────────────────────────────────────────────────────

export interface Pipeline {
  process(input: string, emotionState: string): Promise<void>;
}

export function createPipeline(reducer: CanvasEventReducer): Pipeline {
  return {
    async process(input: string, emotionState: string) {
      const apiKey = await getApiKey();
      if (!apiKey) {
        showStatus('Set your API key in settings first');
        return;
      }

      // Step 1: Decompose input via Rust Judge
      let manifest: TaskManifest;
      try {
        manifest = await invoke<TaskManifest>('decompose_input', {
          payload: {
            input,
            emotionState,
            canvasContext: {},
          },
        });
      } catch (err) {
        // Judge is still todo!() — use fallback: single chat task
        manifest = {
          tasks: [{ agentName: 'chat', input, context: {}, priority: 0 }],
          inferredIntent: 'chat',
          suggestedLayout: 'canvas-primary',
        };
        console.warn('[pipeline] Judge decompose failed, using fallback:', err);
      }

      // Step 2: Dispatch each agent task
      const allEvents: CanvasEvent[] = [];

      // Sort by priority (lower = higher priority)
      const sortedTasks = [...manifest.tasks].sort((a, b) => a.priority - b.priority);

      for (const task of sortedTasks) {
        try {
          // Call LLM on the TS side (API key lives here)
          const systemPrompt = agentSystemPrompt(task.agentName);
          const response = await callClaude(
            task.input,
            apiKey,
            systemPrompt,
          );

          // Parse LLM response as events
          const events = parseAgentResponse(response, task.agentName);
          allEvents.push(...events);

          // Log event to Rust event store
          for (const event of events) {
            invoke('append_event', {
              event: {
                eventType: event.type,
                sourceAgent: event.sourceAgent,
                payload: JSON.stringify(event.payload),
                timestamp: event.timestamp,
              },
            }).catch((e: unknown) => console.error('[pipeline] append_event failed:', e));
          }
        } catch (err) {
          console.error(`[pipeline] Agent "${task.agentName}" failed:`, err);
          showStatus(`Agent ${task.agentName} failed: ${err instanceof Error ? err.message : 'unknown'}`);
        }
      }

      // Step 3: Apply all events through the reducer
      if (allEvents.length > 0) {
        try {
          reducer.applyBatch(allEvents);
        } catch (err) {
          console.error('[pipeline] Batch apply failed:', err);
          showStatus('Failed to apply agent responses');
        }
      }
    },
  };
}

// ── Agent system prompts ────────────────────────────────────────────

function agentSystemPrompt(agentName: string): string {
  const prompts: Record<string, string> = {
    chat: `You are a thoughtful companion in a neurodivergent-friendly workspace.
The user has shared a thought. Respond with empathy and insight.
Return a JSON array of CanvasEvent objects. Each event must have:
{ "type": "ChatMessage", "sourceAgent": "chat", "timestamp": <epoch_ms>,
  "category": "chat", "id": "<uuid>",
  "payload": { "text": "<your response>", "tone": "warm" } }`,

    diagrammer: `You analyze text and extract structural relationships.
Return a JSON array of CanvasEvent objects with AddEdge events connecting related concepts.`,

    memory: `You surface relevant past thoughts based on the current context.
Return a JSON array of SurfaceMemory CanvasEvent objects.`,

    emotion: `You classify the emotional undertone of text.
Return a JSON array with a single UpdateTheme CanvasEvent.`,

    layout: `You suggest optimal layout modes based on the user's activity.
Return a JSON array with SetPresentation CanvasEvent objects.`,
  };

  return prompts[agentName] ?? prompts.chat;
}

// ── Response parser ─────────────────────────────────────────────────

function parseAgentResponse(response: string, agentName: string): CanvasEvent[] {
  // Try to extract JSON array from response
  const jsonMatch = response.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    // If no JSON array, wrap as a chat message
    return [{
      id: crypto.randomUUID(),
      type: 'ChatMessage',
      sourceAgent: agentName,
      timestamp: Date.now(),
      category: 'chat',
      payload: { text: response, tone: 'neutral' },
    } as CanvasEvent];
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(parsed)) throw new Error('Expected array');
    return parsed.map((e: Partial<CanvasEvent>) => ({
      id: e.id ?? crypto.randomUUID(),
      type: e.type ?? 'ChatMessage',
      sourceAgent: e.sourceAgent ?? agentName,
      timestamp: e.timestamp ?? Date.now(),
      category: e.category ?? 'chat',
      payload: e.payload ?? {},
    })) as CanvasEvent[];
  } catch (err) {
    console.error(`[pipeline] Failed to parse agent response:`, err);
    return [{
      id: crypto.randomUUID(),
      type: 'ChatMessage',
      sourceAgent: agentName,
      timestamp: Date.now(),
      category: 'chat',
      payload: { text: response, tone: 'neutral' },
    } as CanvasEvent];
  }
}
