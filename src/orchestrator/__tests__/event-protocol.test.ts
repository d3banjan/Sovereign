import { describe, it, expect } from 'vitest';
import type {
  CanvasEvent,
  ImmediateEvent,
  AnimatedEvent,
  SupersedingEvent,
  ChatEvent,
  MetaEvent,
  AddNodeEvent,
  RemoveNodeEvent,
  AddEdgeEvent,
  UpdateThemeEvent,
  SurfaceMemoryEvent,
  MorphLayoutEvent,
  ConnectionStrengthenedEvent,
  ReplaceConnectionEvent,
  ReviseNodeEvent,
  ChatMessageEvent,
  FollowUpQuestionEvent,
  AgentThinkingEvent,
  AgentDoneEvent,
  SetPresentationEvent,
  LayoutMode,
} from '~/orchestrator/event-protocol';
import {
  createAddNodeEvent,
  createRemoveNodeEvent,
  createAddEdgeEvent,
  createUpdateThemeEvent,
  createSurfaceMemoryEvent,
  createMorphLayoutEvent,
  createConnectionStrengthenedEvent,
  createReplaceConnectionEvent,
  createReviseNodeEvent,
  createChatMessageEvent,
  createFollowUpQuestionEvent,
  createAgentThinkingEvent,
  createAgentDoneEvent,
  createSetPresentationEvent,
  isImmediateEvent,
  isAnimatedEvent,
  isSupersedingEvent,
  isChatEvent,
  isMetaEvent,
} from '~/orchestrator/event-protocol';

describe('event-protocol', () => {
  describe('event creation', () => {
    it('creates AddNode events with required fields', () => {
      const event = createAddNodeEvent('diagrammer', {
        nodeId: 'n1',
        text: 'test thought',
        x: 100,
        y: 200,
        nodeType: 'thought',
      });

      expect(event.type).toBe('AddNode');
      expect(event.sourceAgent).toBe('diagrammer');
      expect(event.id).toBeDefined();
      expect(event.timestamp).toBeGreaterThan(0);
      expect(event.payload.nodeId).toBe('n1');
      expect(event.payload.text).toBe('test thought');
      expect(event.payload.nodeType).toBe('thought');
    });

    it('creates RemoveNode events', () => {
      const event = createRemoveNodeEvent('judge', { nodeId: 'n1' });
      expect(event.type).toBe('RemoveNode');
      expect(event.payload.nodeId).toBe('n1');
    });

    it('creates AddEdge events with strength', () => {
      const event = createAddEdgeEvent('memory', {
        edgeId: 'e1',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        strength: 0.8,
        edgeType: 'associative',
        label: 'related',
      });

      expect(event.type).toBe('AddEdge');
      expect(event.payload.strength).toBe(0.8);
      expect(event.payload.edgeType).toBe('associative');
    });

    it('creates UpdateTheme events with emotion state', () => {
      const event = createUpdateThemeEvent('emotion', {
        emotionState: 'anxious',
        confidence: 0.85,
      });

      expect(event.type).toBe('UpdateTheme');
      expect(event.payload.emotionState).toBe('anxious');
    });
  });

  describe('animated events', () => {
    it('creates SurfaceMemory with fade-in timing', () => {
      const event = createSurfaceMemoryEvent('memory', {
        nodeId: 'n1',
        text: 'past thought',
        relevance: 0.7,
        fadeInMs: 800,
        sourceTimestamp: Date.now() - 86400000,
        vaultPath: 'work/migration',
      });

      expect(event.type).toBe('SurfaceMemory');
      expect(event.payload.fadeInMs).toBe(800);
      expect(event.payload.relevance).toBe(0.7);
      expect(event.payload.vaultPath).toBe('work/migration');
    });

    it('creates MorphLayout with duration and target layout', () => {
      const event = createMorphLayoutEvent('layout', {
        fromLayout: 'freeform',
        toLayout: 'flowchart',
        durationMs: 1200,
      });

      expect(event.type).toBe('MorphLayout');
      expect(event.payload.toLayout).toBe('flowchart');
      expect(event.payload.durationMs).toBe(1200);
    });

    it('creates ConnectionStrengthened with old and new strength', () => {
      const event = createConnectionStrengthenedEvent('memory', {
        edgeId: 'e1',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        oldStrength: 0.3,
        newStrength: 0.9,
      });

      expect(event.type).toBe('ConnectionStrengthened');
      expect(event.payload.oldStrength).toBe(0.3);
      expect(event.payload.newStrength).toBe(0.9);
    });
  });

  describe('superseding events', () => {
    it('creates ReplaceConnection referencing the old event', () => {
      const event = createReplaceConnectionEvent('memory', {
        replacesEventId: 'evt-old',
        oldEdgeId: 'e1',
        newEdge: {
          edgeId: 'e2',
          fromNodeId: 'n1',
          toNodeId: 'n3',
          strength: 0.95,
          edgeType: 'causal',
        },
      });

      expect(event.type).toBe('ReplaceConnection');
      expect(event.payload.replacesEventId).toBe('evt-old');
      expect(event.payload.newEdge.strength).toBe(0.95);
    });

    it('creates ReviseNode referencing original node', () => {
      const event = createReviseNodeEvent('diagrammer', {
        nodeId: 'n1',
        replacesEventId: 'evt-old',
        newText: 'revised thought',
        newNodeType: 'diagram',
      });

      expect(event.type).toBe('ReviseNode');
      expect(event.payload.newText).toBe('revised thought');
    });
  });

  describe('chat events', () => {
    it('creates ChatMessage with tone and optional anchor', () => {
      const event = createChatMessageEvent('chat', {
        text: 'That sounds like it connects to your earlier thought.',
        tone: 'validating',
        anchorNodeId: 'n1',
      });

      expect(event.type).toBe('ChatMessage');
      expect(event.payload.tone).toBe('validating');
      expect(event.payload.anchorNodeId).toBe('n1');
    });

    it('creates ChatMessage without anchor (free-floating)', () => {
      const event = createChatMessageEvent('chat', {
        text: 'What feels most urgent right now?',
        tone: 'curious',
      });

      expect(event.payload.anchorNodeId).toBeUndefined();
    });

    it('creates FollowUpQuestion', () => {
      const event = createFollowUpQuestionEvent('chat', {
        text: 'What specifically about the migration feels scary?',
        relatedNodeIds: ['n1', 'n2'],
      });

      expect(event.type).toBe('FollowUpQuestion');
      expect(event.payload.relatedNodeIds).toEqual(['n1', 'n2']);
    });
  });

  describe('meta events', () => {
    it('creates AgentThinking event', () => {
      const event = createAgentThinkingEvent('memory', {
        agentName: 'memory',
        description: 'Searching past entries...',
      });

      expect(event.type).toBe('AgentThinking');
      expect(event.payload.agentName).toBe('memory');
    });

    it('creates AgentDone event', () => {
      const event = createAgentDoneEvent('diagrammer', {
        agentName: 'diagrammer',
        eventCount: 5,
      });

      expect(event.type).toBe('AgentDone');
      expect(event.payload.eventCount).toBe(5);
    });
  });

  describe('event type guards', () => {
    it('identifies immediate events', () => {
      const event = createAddNodeEvent('diagrammer', {
        nodeId: 'n1',
        text: 'test',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });
      expect(isImmediateEvent(event)).toBe(true);
      expect(isAnimatedEvent(event)).toBe(false);
    });

    it('identifies animated events', () => {
      const event = createSurfaceMemoryEvent('memory', {
        nodeId: 'n1',
        text: 'past',
        relevance: 0.5,
        fadeInMs: 800,
        sourceTimestamp: Date.now(),
        vaultPath: 'personal',
      });
      expect(isAnimatedEvent(event)).toBe(true);
      expect(isImmediateEvent(event)).toBe(false);
    });

    it('identifies superseding events', () => {
      const event = createReplaceConnectionEvent('memory', {
        replacesEventId: 'evt-1',
        oldEdgeId: 'e1',
        newEdge: {
          edgeId: 'e2',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.9,
          edgeType: 'causal',
        },
      });
      expect(isSupersedingEvent(event)).toBe(true);
    });

    it('identifies chat events', () => {
      const event = createChatMessageEvent('chat', {
        text: 'hello',
        tone: 'neutral',
      });
      expect(isChatEvent(event)).toBe(true);
    });

    it('identifies meta events', () => {
      const event = createAgentThinkingEvent('memory', {
        agentName: 'memory',
        description: 'thinking...',
      });
      expect(isMetaEvent(event)).toBe(true);
    });
  });

  describe('SetPresentation event', () => {
    it('creates with valid layout modes', () => {
      const modes: LayoutMode[] = [
        'canvas-primary',
        'split',
        'chat-primary',
        'immersive-canvas',
      ];

      for (const mode of modes) {
        const event = createSetPresentationEvent('layout', { mode });
        expect(event.type).toBe('SetPresentation');
        expect(event.payload.mode).toBe(mode);
      }
    });
  });

  describe('event ordering', () => {
    it('events have monotonically increasing timestamps', () => {
      const e1 = createAddNodeEvent('a', {
        nodeId: 'n1',
        text: 't',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });
      const e2 = createAddNodeEvent('b', {
        nodeId: 'n2',
        text: 't',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });
      expect(e2.timestamp).toBeGreaterThanOrEqual(e1.timestamp);
    });

    it('events have unique IDs', () => {
      const ids = new Set<string>();
      for (let i = 0; i < 100; i++) {
        const event = createAddNodeEvent('test', {
          nodeId: `n${i}`,
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        });
        ids.add(event.id);
      }
      expect(ids.size).toBe(100);
    });
  });
});
