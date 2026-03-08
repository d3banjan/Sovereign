import type { EmotionState } from '~/types';

// ── Layout & Node & Edge types ──────────────────────────────────────

export type LayoutMode = 'canvas-primary' | 'split' | 'chat-primary' | 'immersive-canvas';
export type NodeType = 'thought' | 'diagram' | 'memory' | 'chat-anchor' | 'cluster';
export type EdgeType = 'user-created' | 'agent-inferred' | 'causal' | 'associative';

// ── Event category discriminators ───────────────────────────────────

type EventCategory = 'immediate' | 'animated' | 'superseding' | 'chat' | 'meta';

// ── Base event ──────────────────────────────────────────────────────

export interface CanvasEvent<T extends string = string, P = unknown> {
  id: string;
  type: T;
  sourceAgent: string;
  timestamp: number;
  category: EventCategory;
  payload: P;
  supersededBy?: string;
}

// ── Category interfaces ─────────────────────────────────────────────

export interface ImmediateEvent<T extends string = string, P = unknown>
  extends CanvasEvent<T, P> {
  category: 'immediate';
}

export interface AnimatedEvent<T extends string = string, P = unknown>
  extends CanvasEvent<T, P> {
  category: 'animated';
}

export interface SupersedingEvent<T extends string = string, P = unknown>
  extends CanvasEvent<T, P> {
  category: 'superseding';
}

export interface ChatEvent<T extends string = string, P = unknown>
  extends CanvasEvent<T, P> {
  category: 'chat';
}

export interface MetaEvent<T extends string = string, P = unknown>
  extends CanvasEvent<T, P> {
  category: 'meta';
}

// ── Payloads ────────────────────────────────────────────────────────

interface AddNodePayload {
  nodeId: string;
  text: string;
  x: number;
  y: number;
  nodeType: NodeType;
}

interface RemoveNodePayload {
  nodeId: string;
}

interface AddEdgePayload {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  strength: number;
  edgeType: EdgeType;
  label?: string;
}

interface UpdateThemePayload {
  emotionState: EmotionState;
  confidence: number;
}

interface SurfaceMemoryPayload {
  nodeId: string;
  text: string;
  relevance: number;
  fadeInMs: number;
  sourceTimestamp: number;
  vaultPath: string;
}

interface MorphLayoutPayload {
  fromLayout: string;
  toLayout: string;
  durationMs: number;
}

interface ConnectionStrengthenedPayload {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  oldStrength: number;
  newStrength: number;
}

interface ReplaceConnectionPayload {
  replacesEventId: string;
  oldEdgeId: string;
  newEdge: {
    edgeId: string;
    fromNodeId: string;
    toNodeId: string;
    strength: number;
    edgeType: EdgeType;
  };
}

interface ReviseNodePayload {
  nodeId: string;
  replacesEventId: string;
  newText: string;
  newNodeType: NodeType;
}

interface ChatMessagePayload {
  text: string;
  tone: string;
  anchorNodeId?: string;
}

interface FollowUpQuestionPayload {
  text: string;
  relatedNodeIds: string[];
}

interface AgentThinkingPayload {
  agentName: string;
  description: string;
}

interface AgentDonePayload {
  agentName: string;
  eventCount: number;
}

interface SetPresentationPayload {
  mode: LayoutMode;
}

// ── Concrete event types ────────────────────────────────────────────

export type AddNodeEvent = ImmediateEvent<'AddNode', AddNodePayload>;
export type RemoveNodeEvent = ImmediateEvent<'RemoveNode', RemoveNodePayload>;
export type AddEdgeEvent = ImmediateEvent<'AddEdge', AddEdgePayload>;
export type UpdateThemeEvent = ImmediateEvent<'UpdateTheme', UpdateThemePayload>;

export type SurfaceMemoryEvent = AnimatedEvent<'SurfaceMemory', SurfaceMemoryPayload>;
export type MorphLayoutEvent = AnimatedEvent<'MorphLayout', MorphLayoutPayload>;
export type ConnectionStrengthenedEvent = AnimatedEvent<'ConnectionStrengthened', ConnectionStrengthenedPayload>;

export type ReplaceConnectionEvent = SupersedingEvent<'ReplaceConnection', ReplaceConnectionPayload>;
export type ReviseNodeEvent = SupersedingEvent<'ReviseNode', ReviseNodePayload>;

export type ChatMessageEvent = ChatEvent<'ChatMessage', ChatMessagePayload>;
export type FollowUpQuestionEvent = ChatEvent<'FollowUpQuestion', FollowUpQuestionPayload>;

export type AgentThinkingEvent = MetaEvent<'AgentThinking', AgentThinkingPayload>;
export type AgentDoneEvent = MetaEvent<'AgentDone', AgentDonePayload>;

export type SetPresentationEvent = ImmediateEvent<'SetPresentation', SetPresentationPayload>;

// ── Factory helpers ─────────────────────────────────────────────────

function makeEvent<T extends string, P>(
  type: T,
  sourceAgent: string,
  category: EventCategory,
  payload: P,
): CanvasEvent<T, P> & { category: typeof category } {
  return {
    id: crypto.randomUUID(),
    type,
    sourceAgent,
    timestamp: Date.now(),
    category,
    payload,
  };
}

// ── Factory functions ───────────────────────────────────────────────

export function createAddNodeEvent(sourceAgent: string, payload: AddNodePayload): AddNodeEvent {
  return makeEvent('AddNode', sourceAgent, 'immediate', payload) as AddNodeEvent;
}

export function createRemoveNodeEvent(sourceAgent: string, payload: RemoveNodePayload): RemoveNodeEvent {
  return makeEvent('RemoveNode', sourceAgent, 'immediate', payload) as RemoveNodeEvent;
}

export function createAddEdgeEvent(sourceAgent: string, payload: AddEdgePayload): AddEdgeEvent {
  return makeEvent('AddEdge', sourceAgent, 'immediate', payload) as AddEdgeEvent;
}

export function createUpdateThemeEvent(sourceAgent: string, payload: UpdateThemePayload): UpdateThemeEvent {
  return makeEvent('UpdateTheme', sourceAgent, 'immediate', payload) as UpdateThemeEvent;
}

export function createSurfaceMemoryEvent(sourceAgent: string, payload: SurfaceMemoryPayload): SurfaceMemoryEvent {
  return makeEvent('SurfaceMemory', sourceAgent, 'animated', payload) as SurfaceMemoryEvent;
}

export function createMorphLayoutEvent(sourceAgent: string, payload: MorphLayoutPayload): MorphLayoutEvent {
  return makeEvent('MorphLayout', sourceAgent, 'animated', payload) as MorphLayoutEvent;
}

export function createConnectionStrengthenedEvent(sourceAgent: string, payload: ConnectionStrengthenedPayload): ConnectionStrengthenedEvent {
  return makeEvent('ConnectionStrengthened', sourceAgent, 'animated', payload) as ConnectionStrengthenedEvent;
}

export function createReplaceConnectionEvent(sourceAgent: string, payload: ReplaceConnectionPayload): ReplaceConnectionEvent {
  return makeEvent('ReplaceConnection', sourceAgent, 'superseding', payload) as ReplaceConnectionEvent;
}

export function createReviseNodeEvent(sourceAgent: string, payload: ReviseNodePayload): ReviseNodeEvent {
  return makeEvent('ReviseNode', sourceAgent, 'superseding', payload) as ReviseNodeEvent;
}

export function createChatMessageEvent(sourceAgent: string, payload: ChatMessagePayload): ChatMessageEvent {
  return makeEvent('ChatMessage', sourceAgent, 'chat', payload) as ChatMessageEvent;
}

export function createFollowUpQuestionEvent(sourceAgent: string, payload: FollowUpQuestionPayload): FollowUpQuestionEvent {
  return makeEvent('FollowUpQuestion', sourceAgent, 'chat', payload) as FollowUpQuestionEvent;
}

export function createAgentThinkingEvent(sourceAgent: string, payload: AgentThinkingPayload): AgentThinkingEvent {
  return makeEvent('AgentThinking', sourceAgent, 'meta', payload) as AgentThinkingEvent;
}

export function createAgentDoneEvent(sourceAgent: string, payload: AgentDonePayload): AgentDoneEvent {
  return makeEvent('AgentDone', sourceAgent, 'meta', payload) as AgentDoneEvent;
}

export function createSetPresentationEvent(sourceAgent: string, payload: SetPresentationPayload): SetPresentationEvent {
  return makeEvent('SetPresentation', sourceAgent, 'immediate', payload) as SetPresentationEvent;
}

// ── Type guards ─────────────────────────────────────────────────────

export function isImmediateEvent(event: CanvasEvent): event is ImmediateEvent {
  return event.category === 'immediate';
}

export function isAnimatedEvent(event: CanvasEvent): event is AnimatedEvent {
  return event.category === 'animated';
}

export function isSupersedingEvent(event: CanvasEvent): event is SupersedingEvent {
  return event.category === 'superseding';
}

export function isChatEvent(event: CanvasEvent): event is ChatEvent {
  return event.category === 'chat';
}

export function isMetaEvent(event: CanvasEvent): event is MetaEvent {
  return event.category === 'meta';
}
