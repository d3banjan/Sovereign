# Sovereign Sanctuary v2 — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the current brain-dump demo into a multi-agent cognitive exoskeleton with live diagramming, adaptive chat, cross-session memory retrieval, and physics-driven spatial layout.

**Architecture:** A Rust-side judge agent decomposes user input into tasks dispatched to specialist agents (chat, diagrammer, memory, emotion, layout). Each agent emits typed CanvasEvents onto a multiplexed event stream. The SolidJS frontend reactively renders events onto a force-directed canvas with emotion-modulated physics.

**Tech Stack:** SolidJS, TypeScript, Tauri v2 (Rust), SQLite, Anthropic Claude API (Haiku/Sonnet/Opus), Transformers.js (local embeddings), Vitest.

---

## Phase 1: Core Infrastructure (Event Protocol + Physics + Agent Framework)

### Task 1: Event Protocol Types and Factories

**Files:**
- Create: `src/orchestrator/event-protocol.ts`
- Test: `src/orchestrator/__tests__/event-protocol.test.ts` (already written)

**Step 1: Run the existing test to verify it fails**

Run: `pnpm vitest run src/orchestrator/__tests__/event-protocol.test.ts`
Expected: FAIL — module `~/orchestrator/event-protocol` not found

**Step 2: Implement event types and factory functions**

Define all event types as TypeScript interfaces:
- Base `CanvasEvent` with `id`, `type`, `sourceAgent`, `timestamp`, optional `supersededBy`
- Category types: `ImmediateEvent`, `AnimatedEvent`, `SupersedingEvent`, `ChatEvent`, `MetaEvent`
- Concrete events: `AddNodeEvent`, `RemoveNodeEvent`, `AddEdgeEvent`, `UpdateThemeEvent`, `SurfaceMemoryEvent`, `MorphLayoutEvent`, `ConnectionStrengthenedEvent`, `ReplaceConnectionEvent`, `ReviseNodeEvent`, `ChatMessageEvent`, `FollowUpQuestionEvent`, `AgentThinkingEvent`, `AgentDoneEvent`, `SetPresentationEvent`
- `LayoutMode` type: `'canvas-primary' | 'split' | 'chat-primary' | 'immersive-canvas'`
- `NodeType` type: `'thought' | 'diagram' | 'memory' | 'chat-anchor' | 'cluster'`
- `EdgeType` type: `'user-created' | 'agent-inferred' | 'causal' | 'associative'`
- Factory functions: `createAddNodeEvent()`, `createRemoveNodeEvent()`, etc.
- Type guards: `isImmediateEvent()`, `isAnimatedEvent()`, etc.

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/orchestrator/__tests__/event-protocol.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/orchestrator/event-protocol.ts src/orchestrator/__tests__/event-protocol.test.ts
git commit -m "feat: event protocol types and factories for agent event stream"
```

---

### Task 2: Event Stream (Pub/Sub + Log)

**Files:**
- Create: `src/orchestrator/event-stream.ts`
- Test: `src/orchestrator/__tests__/event-stream.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/orchestrator/__tests__/event-stream.test.ts`
Expected: FAIL

**Step 2: Implement EventStream**

- `createEventStream()` factory returning `EventStream` interface
- `subscribe(callback)` → returns unsubscribe function
- `subscribeToType(type, callback)` → filtered by event type
- `subscribeToAgent(agent, callback)` → filtered by source agent
- `subscribeToBatchEnd(callback)` → fires after `emitBatch`
- `emit(event)` → delivers to all subscribers, appends to log
- `emitBatch(events[])` → emits all, then fires batchEnd
- `getLog()` → returns copy of event history
- Superseding: when a superseding event is emitted, marks the original event's `supersededBy`

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/orchestrator/__tests__/event-stream.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/orchestrator/event-stream.ts src/orchestrator/__tests__/event-stream.test.ts
git commit -m "feat: event stream pub/sub with filtering, batching, and superseding"
```

---

### Task 3: Force-Directed Physics Engine

**Files:**
- Create: `src/physics/force-engine.ts`
- Test: `src/physics/__tests__/force-engine.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/physics/__tests__/force-engine.test.ts`
Expected: FAIL

**Step 2: Implement ForceEngine**

- `createForceEngine(config?)` factory
- `PhysicsNode`: id, x, y, vx, vy, width, height, pinned
- `PhysicsEdge`: fromId, toId, strength
- `PhysicsConfig`: dampingRatio, repulsionStrength, attractionStrength, centeringStrength, velocityThreshold
- Forces: Coulomb repulsion (scaled by node area), spring attraction (k ∝ edge strength), centering pull, velocity damping
- `tick()` — one simulation step: compute forces, apply damping, update positions
- `setEmotionState(emotion)` — modulates dampingRatio: exhausted=1.2, anxious=1.0, hyperfocused=0.7, neutral=0.9
- `isStable()` — true when all |v| < threshold
- `addNode()`, `removeNode()`, `addEdge()`, `removeEdge()`, `updateEdgeStrength()` — mutations that wake the simulation
- `setViewportCenter(x, y)` — for centering force target
- `getEffectiveConfig()` — returns config after emotion modulation

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/physics/__tests__/force-engine.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/physics/force-engine.ts src/physics/__tests__/force-engine.test.ts
git commit -m "feat: force-directed physics engine with emotion-modulated damping"
```

---

### Task 4: Agent Registry

**Files:**
- Create: `src/agents/agent-registry.ts`
- Test: `src/agents/__tests__/agent-registry.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/agents/__tests__/agent-registry.test.ts`
Expected: FAIL

**Step 2: Implement AgentRegistry**

- `createAgentRegistry()` factory
- `AgentManifest`: name, description, triggers (string[]), model, costTier ('low'|'medium'|'high'), alwaysWarm (boolean)
- `register(manifest)` — adds to registry, throws on duplicate name
- `unregister(name)` — removes
- `has(name)`, `get(name)`, `listAll()`
- `findByTriggers(triggers)` — returns manifests ranked by matching trigger count
- `filterByCostTier(maxTier)` — returns manifests at or below the given tier
- `getAlwaysWarm()` — returns manifests with alwaysWarm=true

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/agents/__tests__/agent-registry.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/agents/agent-registry.ts src/agents/__tests__/agent-registry.test.ts
git commit -m "feat: lazy agent registry with trigger matching and cost filtering"
```

---

### Task 5: Agent Context Store

**Files:**
- Create: `src/agents/agent-context-store.ts`
- Test: `src/agents/__tests__/agent-context-store.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/agents/__tests__/agent-context-store.test.ts`
Expected: FAIL

**Step 2: Implement AgentContextStore**

- `createAgentContextStore()` factory (in-memory for now, SQLite adapter later)
- `AgentContext`: agentName, lastOutputSummary, userPreferences, toolState, accumulatedKnowledge, version, updatedAt
- `save(context)` — upserts, keeps version history
- `load(agentName)` → AgentContext | null
- `getVersionHistory(agentName)` → AgentContext[]
- `rollback(agentName, version)` — restores a previous version as current
- `estimateTokens(agentName)` — rough token count (~4 chars per token)
- `exceedsBudget(agentName, maxTokens)` — boolean
- `clear(agentName)`, `clearAll()`

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/agents/__tests__/agent-context-store.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/agents/agent-context-store.ts src/agents/__tests__/agent-context-store.test.ts
git commit -m "feat: agent context persistence with versioning and token budget"
```

---

### Task 6: Agent Runner

**Files:**
- Create: `src/agents/agent-runner.ts`
- Test: `src/agents/__tests__/agent-runner.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/agents/__tests__/agent-runner.test.ts`
Expected: FAIL

**Step 2: Implement AgentRunner**

- `createAgentRunner()` factory
- `AgentModule`: name, systemPrompt, model, temperature, maxTokens, outputSchema, parseResponse(raw) → CanvasEvent[]
- `AgentTask`: agentName, input, context, apiKey
- `loadAgent(module)` — registers a runnable agent, marks last-used time
- `isLoaded(name)`, `loadedCount()`
- `setTTL(ms)` — configures eviction timeout
- `evictStale()` — removes agents not used within TTL
- `dispatch(task)` — calls `callClaude` with agent's system prompt + model + formatted input, parses response via `parseResponse`, returns CanvasEvent[]
- Dispatch resets the agent's last-used timestamp
- Throws on unloaded agent, LLM errors, parse errors (never swallows)
- Supports concurrent dispatch via Promise.all

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/agents/__tests__/agent-runner.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/agents/agent-runner.ts src/agents/__tests__/agent-runner.test.ts
git commit -m "feat: agent runner with lazy loading, TTL eviction, and concurrent dispatch"
```

---

### Task 7: Judge (Orchestrator)

**Files:**
- Create: `src/orchestrator/judge.ts`
- Test: `src/orchestrator/__tests__/judge.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/orchestrator/__tests__/judge.test.ts`
Expected: FAIL

**Step 2: Implement Judge**

- `createJudge(registry, options?)` factory
- `TaskManifest`: tasks (AgentTask[]), inferredIntent (string), suggestedLayout (LayoutMode)
- `decompose(input, emotionState, canvasContext, apiKey)` → TaskManifest
  - Calls Claude (Sonnet by default) with a system prompt that describes available agents (from registry)
  - Parses structured JSON response into task list
  - Controls what context each agent sees (memory gets summary, diagrammer gets directive, chat gets conversation)
  - Uses registry.findByTriggers to select specialized agents
  - Falls back to chat-only manifest on parse failure
- Cost-aware: accepts optional budget constraint, calls registry.filterByCostTier
- Layout inference: maps intent to LayoutMode (journaling→split, research→chat-primary, exploring→canvas-primary)
- Minimal output: short inputs ("hi", "thanks") → chat agent only

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/orchestrator/__tests__/judge.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/orchestrator/judge.ts src/orchestrator/__tests__/judge.test.ts
git commit -m "feat: judge orchestrator with task decomposition and cost-aware routing"
```

---

### Task 8: Vault Tree

**Files:**
- Create: `src/vaults/vault-tree.ts`
- Test: `src/vaults/__tests__/vault-tree.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/vaults/__tests__/vault-tree.test.ts`
Expected: FAIL

**Step 2: Implement VaultTree**

- `createVaultTree()` factory
- `Vault`: id, name, parentId, path, sharingConsent, createdAt
- Tree operations: createVault, getByPath, getChildren, getFullPath
- Search cascade: searchCascade(vaultId, query) → results tagged with depth
- Auto-routing: routeToVault(text, signals) → deepest matching vault
- Auto-creation: creates new child vaults for unmatched topics
- Consent: granular per-vault with parent inheritance
- Reparenting: moveVault with circular reference check
- Deletion: reparents children to parent

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/vaults/__tests__/vault-tree.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/vaults/vault-tree.ts src/vaults/__tests__/vault-tree.test.ts
git commit -m "feat: nested vault tree with search cascade and auto-routing"
```

---

### Task 9: Event Log Persistence

**Files:**
- Create: `src/db/event-log.ts`
- Test: `src/db/__tests__/event-log.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/db/__tests__/event-log.test.ts`
Expected: FAIL

**Step 2: Implement EventLog**

- `createEventLog()` factory (in-memory, SQLite adapter later)
- `StoredEvent`: id, eventType, sourceAgent, payload (JSON), timestamp, sessionId, supersededBy?
- `startSession()`, `getCurrentSessionId()`
- `append(event)` — serializes and stores, auto-tags with session
- Query methods: getBySession, getByTimeRange, getByAgent, getByType
- `replay(sessionId)` — events in timestamp order
- `markSuperseded(originalId, supersedingId)`
- Aggregation: countByType, countByAgent (with optional time range)
- `pruneOlderThan(timestamp)` → count removed

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/db/__tests__/event-log.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/db/event-log.ts src/db/__tests__/event-log.test.ts
git commit -m "feat: append-only event log with replay and aggregation queries"
```

---

### Task 10: Canvas Event Reducer

**Files:**
- Create: `src/stores/canvas-event-reducer.ts`
- Test: `src/stores/__tests__/canvas-event-reducer.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/canvas-event-reducer.test.ts`
Expected: FAIL

**Step 2: Implement CanvasEventReducer**

- `createCanvasEventReducer()` factory
- Internal state: nodes (Map<id, CanvasNode>), edges (Map<id, CanvasEdge>), layoutOverride
- `CanvasNode` extends SpatialNode with nodeType, sourceTimestamp?, vaultPath?
- `CanvasEdge` extends NodeConnection with edgeType, label?
- `apply(event)` — dispatches by event type:
  - AddNode: insert with opacity 0, check idempotency by ID
  - RemoveNode: delete node + all connected edges
  - AddEdge: insert, throw if nodes missing
  - SurfaceMemory: add memory node (opacity 0.6), deduplicate
  - ReplaceConnection: remove old, add new (idempotent)
  - ReviseNode: update text/type, preserve position
  - ConnectionStrengthened: update or create edge
  - MorphLayout: set layoutOverride
- `applyBatch(events[])` — atomic, rollback on error
- `getState()` → { nodes, edges, layoutOverride }

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/canvas-event-reducer.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/canvas-event-reducer.ts src/stores/__tests__/canvas-event-reducer.test.ts
git commit -m "feat: canvas event reducer — bridge between event stream and UI state"
```

---

### Task 11: Presentation Store

**Files:**
- Create: `src/stores/presentation-store.ts`
- Test: `src/stores/__tests__/presentation-store.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/presentation-store.test.ts`
Expected: FAIL

**Step 2: Implement PresentationStore**

- `createPresentationStore(options?)` factory
- State: mode, chatPanelWidth, canvasMinimapVisible, transitionDurationMs, userOverride, lastAgentSuggestion
- `setMode(mode, source: 'agent'|'user')`:
  - Agent: sets mode + lastAgentSuggestion, respects userOverride (records but doesn't apply)
  - User: sets mode + userOverride=true, starts decay timer
  - 'immersive-canvas' can only be set by user (agent can suggest)
- `setChatPanelWidth(percent)` — clamped [20,80], only applies in split
- `setEmotionState(emotion)` — adjusts transitionDurationMs
- Override decay: resets userOverride after configurable timeout (default 5min)
- Minimap: auto-set based on mode

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/presentation-store.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/presentation-store.ts src/stores/__tests__/presentation-store.test.ts
git commit -m "feat: adaptive presentation store with agent/user control and override decay"
```

---

### Task 12: User Preferences

**Files:**
- Create: `src/stores/user-preferences.ts`
- Test: `src/stores/__tests__/user-preferences.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/user-preferences.test.ts`
Expected: FAIL

**Step 2: Implement UserPreferences**

- `createUserPreferences()` factory
- `setFromSurvey({ name, thinkingStyle })` — initial setup with style-based weights
- `recordSignal(signal)` — implicit learning from user behavior
- Temporal decay: exponential with 7-day halflife
- `setPreference(key, value)` — explicit override, immune to decay
- `toJSON()` / `fromJSON()` — serialization
- `getRecommendation(context)` → { diagram, chatTone, layout }
- `resetToDefaults()` — clears learned, keeps survey baseline

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/user-preferences.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/user-preferences.ts src/stores/__tests__/user-preferences.test.ts
git commit -m "feat: user preference learning with temporal decay and explicit overrides"
```

---

## Phase 2: Integration (Wire Everything Together)

### Task 13: Orchestration Pipeline

**Files:**
- Create: `src/orchestrator/pipeline.ts`
- Modify: `src/components/Workspace.tsx`
- Modify: `src/components/Canvas/BrainDumpInput.tsx`

Wire the full pipeline: BrainDumpInput → Judge → Agent Runner → Event Stream → Canvas Event Reducer → SpatialCanvas. Replace direct `callClaude` calls in Workspace with the orchestration pipeline.

### Task 14: Integrate Physics Engine with Canvas

**Files:**
- Modify: `src/components/Canvas/SpatialCanvas.tsx`
- Create: `src/physics/canvas-physics-bridge.ts`

Replace manual node positioning with the force-directed engine. The canvas render loop reads positions from the physics engine. Events mutate the physics graph. requestAnimationFrame loop with sleep-when-stable.

### Task 15: Chat Overlay Component

**Files:**
- Create: `src/components/Chat/ChatPanel.tsx`
- Create: `src/components/Chat/ChatMessage.tsx`
- Modify: `src/components/Workspace.tsx`

Build the adaptive chat panel that renders ChatMessage and FollowUpQuestion events. Positioning controlled by PresentationStore.

### Task 16: Enhanced Airlock and Onboarding

**Files:**
- Modify: `src/components/Airlock.tsx`
- Create: `src/components/Onboarding/PreferenceSurvey.tsx`
- Create: `src/components/Onboarding/NamePrompt.tsx`

First-launch flow: name → preference survey → API key → first brain dump. Returning user: context-aware re-entry.

### Task 17: Vault UI

**Files:**
- Create: `src/components/Vault/VaultSidebar.tsx`
- Create: `src/components/Vault/VaultBreadcrumb.tsx`

Minimal vault UI: breadcrumb showing current vault path, sidebar for vault tree navigation.

### Task 18: Database Schema Migration

**Files:**
- Create: `src-tauri/migrations/003_v2_schema.sql`
- Modify: `src/db/database.ts`
- Modify: `src/db/repositories.ts`

Add tables: `vaults`, `agent_contexts`, `event_log`, `user_preferences`. Update repositories.

---

## Phase 3: Polish and Launch Prep

### Task 19: Agent System Prompts

Write and tune system prompts for all 5 core agents (chat, diagrammer, memory, emotion, layout). Each prompt defines the agent's personality, output schema, and constraints.

### Task 20: Default Agent Registry

Create the default registry manifest (JSON/TOML) with all Phase 1 agents. Include trigger keywords, model configs, and cost tiers.

### Task 21: Stripe Integration ($1/month)

Integrate Stripe Checkout for the velvet rope payment. 5-day free window logic.

### Task 22: End-to-End Testing

Full integration tests: user types → judge decomposes → agents respond → events render → physics settle → memory persists → reload shows past thoughts.
