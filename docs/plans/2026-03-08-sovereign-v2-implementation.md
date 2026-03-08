# Sovereign Sanctuary v2 — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Use superpowers:dispatching-parallel-agents to batch independent tasks.

**Goal:** Transform the current brain-dump demo into a multi-agent cognitive exoskeleton with live diagramming, adaptive chat, cross-session memory retrieval, and physics-driven spatial layout.

**Architecture:** The agent orchestration layer lives in **Rust** (`src-tauri/src/`). The Rust backend handles event protocol, judge orchestration, agent registry/runner/context, vault tree, and event log. These are exposed to the frontend via Tauri commands. The SolidJS frontend is a thin reactive renderer consuming events + managing presentation state. The physics engine stays in TypeScript for tight integration with the canvas render loop (60fps, zero-IPC-latency position reads).

**Runtime:** `pnpm tauri dev` only. Browser-only mode (`pnpm dev`) is dropped — this is a native desktop app. All frontend code assumes Tauri APIs are available.

**Tech Stack:** SolidJS, TypeScript, Tauri v2 (Rust), SQLite, Anthropic Claude API (Haiku/Sonnet/Opus), Transformers.js (local embeddings), Vitest (frontend), `cargo test` (Rust).

---

## Prerequisite: Clean Up Duplicate TypeScript Implementations

Before starting, delete the TypeScript files that duplicate the Rust modules:

```bash
rm src/orchestrator/event-protocol.ts
rm src/orchestrator/event-stream.ts
rm src/orchestrator/judge.ts
rm src/agents/agent-registry.ts
rm src/agents/agent-context-store.ts
rm src/agents/agent-runner.ts
```

The corresponding TS test files (`src/orchestrator/__tests__/*.test.ts`, `src/agents/__tests__/*.test.ts`) should be rewritten to test via Tauri `invoke()` commands, or replaced with Rust tests (`#[cfg(test)]` modules). Prefer Rust tests for the Rust modules.

```bash
git add -A
git commit -m "chore: remove duplicate TS implementations — orchestration lives in Rust"
```

---

## Phase 1: Core Infrastructure

### Layer Split

| Layer | Language | Location | Tested By |
|-------|----------|----------|-----------|
| Event Protocol | Rust | `src-tauri/src/orchestrator/event_protocol.rs` | `cargo test` |
| Judge Orchestrator | Rust | `src-tauri/src/orchestrator/judge.rs` | `cargo test` |
| Agent Registry | Rust | `src-tauri/src/agents/registry.rs` | `cargo test` |
| Agent Context Store | Rust | `src-tauri/src/agents/context_store.rs` | `cargo test` |
| Agent Runner | Rust | `src-tauri/src/agents/runner.rs` | `cargo test` |
| Vault Tree | Rust | `src-tauri/src/vaults/vault_tree.rs` | `cargo test` |
| Event Log | Rust | `src-tauri/src/db/event_log.rs` | `cargo test` |
| Physics Engine | TypeScript | `src/physics/force-engine.ts` | `pnpm vitest run` |
| Canvas Event Reducer | TypeScript | `src/stores/canvas-event-reducer.ts` | `pnpm vitest run` |
| Presentation Store | TypeScript | `src/stores/presentation-store.ts` | `pnpm vitest run` |
| User Preferences | TypeScript | `src/stores/user-preferences.ts` | `pnpm vitest run` |

---

### Task 1: Event Protocol (Rust) — DONE

**Files:** `src-tauri/src/orchestrator/event_protocol.rs`
**Status:** Implemented in commit `5efe72b`. Verify with `cargo test`.

---

### Task 2: Event Stream (Rust)

**Files:**
- Modify: `src-tauri/src/orchestrator/mod.rs` — add `pub mod event_stream;`
- Create: `src-tauri/src/orchestrator/event_stream.rs`

**Step 1: Write Rust tests**

Add `#[cfg(test)] mod tests { ... }` at the bottom of `event_stream.rs` covering:
- Subscribe and emit delivers events to subscribers
- Filtered subscriptions by event type and source agent
- Event log maintains ordered history
- Superseding marks original events
- Batch emit delivers all events then signals batch end

**Step 2: Implement**

- `EventStream` struct with subscribers (callbacks), event log (Vec), batch support
- `subscribe()`, `subscribe_to_type()`, `subscribe_to_agent()`
- `emit()`, `emit_batch()`
- `get_log()` returns clone of event history
- Superseding logic: on emit of superseding event, find and mark original

**Step 3: Run tests**

Run: `cd src-tauri && cargo test orchestrator::event_stream`
Expected: PASS

**Step 4: Expose via Tauri command**

Add `#[tauri::command]` functions in `lib.rs` for frontend to emit/subscribe via IPC.

**Step 5: Commit**

```bash
git add src-tauri/
git commit -m "feat: event stream pub/sub with filtering and superseding (Rust)"
```

---

### Task 3: Force-Directed Physics Engine (TypeScript) — DONE

**Files:** `src/physics/force-engine.ts`
**Status:** Implemented in commit `1a00842`. Tests at `src/physics/__tests__/force-engine.test.ts`.

Run: `pnpm vitest run src/physics/__tests__/force-engine.test.ts`
Expected: PASS

---

### Task 4: Agent Registry (Rust) — DONE

**Files:** `src-tauri/src/agents/registry.rs`
**Status:** Implemented in commit `44b5e3c`. Verify with `cargo test`.

---

### Task 5: Agent Context Store (Rust) — DONE

**Files:** `src-tauri/src/agents/context_store.rs`
**Status:** Implemented in commit `ccdb6c5`. Verify with `cargo test`.

---

### Task 6: Agent Runner (Rust) — DONE

**Files:** `src-tauri/src/agents/runner.rs`
**Status:** Implemented in commit `3400a41`. Verify with `cargo test`.

---

### Task 7: Judge Orchestrator (Rust) — DONE

**Files:** `src-tauri/src/orchestrator/judge.rs`
**Status:** Implemented in commit `ee44d0e`. Verify with `cargo test`.

---

### Task 8: Vault Tree (Rust)

**Files:** `src-tauri/src/vaults/vault_tree.rs` (exists, needs Rust tests)

**Step 1: Write Rust tests in `vault_tree.rs`**

Add `#[cfg(test)] mod tests { ... }` covering:
- Tree operations: create root/nested vaults, get by path, list children
- Search cascade: searches vault then parent, results tagged with depth
- Auto-routing: classify text to deepest matching vault
- Auto-creation: new child vault when no match
- Consent: per-vault with parent inheritance
- Reparenting: move vault, circular reference check
- Deletion: reparents children to parent

**Step 2: Verify existing implementation passes tests**

Run: `cd src-tauri && cargo test vaults::vault_tree`

**Step 3: Fix any failures, then expose via Tauri commands**

Add `#[tauri::command]` functions for:
- `create_vault`, `get_vault_by_path`, `route_to_vault`, `move_vault`, `delete_vault`, `set_vault_consent`

**Step 4: Commit**

```bash
git add src-tauri/
git commit -m "feat: nested vault tree with search cascade and auto-routing (Rust)"
```

---

### Task 9: Event Log Persistence (Rust)

**Files:** `src-tauri/src/db/event_log.rs` (exists, needs Rust tests)

**Step 1: Write Rust tests in `event_log.rs`**

Add `#[cfg(test)] mod tests { ... }` covering:
- Append events with session tagging
- Query by session, time range, agent, event type
- Replay returns events in timestamp order
- Superseded marking
- Aggregation: count by type, count by agent
- Pruning: remove events older than timestamp
- Session boundaries: start session, get current session ID

**Step 2: Verify existing implementation passes tests**

Run: `cd src-tauri && cargo test db::event_log`

**Step 3: Fix any failures, then expose via Tauri commands**

Add `#[tauri::command]` functions for:
- `append_event`, `query_events`, `replay_session`, `start_session`, `prune_events`

**Step 4: Commit**

```bash
git add src-tauri/
git commit -m "feat: append-only event log with replay and aggregation (Rust)"
```

---

### Task 10: Canvas Event Reducer (TypeScript)

**Files:**
- Create: `src/stores/canvas-event-reducer.ts`
- Test: `src/stores/__tests__/canvas-event-reducer.test.ts` (already written)

This is a **frontend-only** module — it takes events received from the Rust backend (via Tauri IPC) and applies them to the SolidJS canvas state.

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/canvas-event-reducer.test.ts`
Expected: FAIL

**Step 2: Implement CanvasEventReducer**

- `createCanvasEventReducer()` factory
- Internal state: nodes (Map), edges (Map), layoutOverride
- `apply(event)` — dispatches by event type (AddNode, RemoveNode, AddEdge, SurfaceMemory, ReplaceConnection, ReviseNode, ConnectionStrengthened, MorphLayout)
- `applyBatch(events[])` — atomic with rollback on error
- `getState()` → { nodes, edges, layoutOverride }
- Idempotency checks by ID

Note: The test imports event factories from `~/orchestrator/event-protocol`. Since the TS file was deleted, you must create a **thin TS re-export** at `src/orchestrator/event-protocol.ts` that defines the TypeScript types and factory functions matching the Rust event protocol. This is the TS-side type contract for events received over IPC.

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/canvas-event-reducer.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/canvas-event-reducer.ts src/orchestrator/event-protocol.ts
git commit -m "feat: canvas event reducer — bridge between Rust events and UI state"
```

---

### Task 11: Presentation Store (TypeScript)

**Files:**
- Create: `src/stores/presentation-store.ts`
- Test: `src/stores/__tests__/presentation-store.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/presentation-store.test.ts`
Expected: FAIL

**Step 2: Implement PresentationStore**

- `createPresentationStore(options?)` factory
- State: mode, chatPanelWidth, canvasMinimapVisible, transitionDurationMs, userOverride, lastAgentSuggestion
- `setMode(mode, source: 'agent'|'user')` with override logic
- `setChatPanelWidth(percent)` — clamped [20,80]
- `setEmotionState(emotion)` — adjusts transitionDurationMs
- Override decay: resets after configurable timeout (default 5min)
- Minimap: auto-set based on mode
- Immersive-canvas: agent can suggest, only user can set

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/presentation-store.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/presentation-store.ts
git commit -m "feat: adaptive presentation store with agent/user control and override decay"
```

---

### Task 12: User Preferences (TypeScript)

**Files:**
- Create: `src/stores/user-preferences.ts`
- Test: `src/stores/__tests__/user-preferences.test.ts` (already written)

**Step 1: Run test to verify it fails**

Run: `pnpm vitest run src/stores/__tests__/user-preferences.test.ts`
Expected: FAIL

**Step 2: Implement UserPreferences**

- `createUserPreferences()` factory
- `setFromSurvey({ name, thinkingStyle })` — initial weights based on thinking style
- `recordSignal(signal)` — implicit learning from behavior
- Temporal decay: exponential with 7-day halflife
- `setPreference(key, value)` — explicit override, immune to decay
- `toJSON()` / `fromJSON()` — serialization for persistence
- `getRecommendation(context)` → { diagram, chatTone, layout }
- `resetToDefaults()` — clears learned, keeps survey baseline

**Step 3: Run test to verify it passes**

Run: `pnpm vitest run src/stores/__tests__/user-preferences.test.ts`
Expected: PASS

**Step 4: Commit**

```bash
git add src/stores/user-preferences.ts
git commit -m "feat: user preference learning with temporal decay and explicit overrides"
```

---

## Parallelization Guide

**Tasks that can run in parallel (independent):**

Batch 1 (already done): Tasks 1, 3-7
Batch 2: Tasks 8, 9 (both Rust, different modules, no shared state)
Batch 3: Tasks 10, 11, 12 (all TypeScript, different files, no shared state)

Task 2 (Event Stream) is a dependency for Phase 2 integration but independent of Batch 2 and 3.

**Recommended parallel dispatch:**
- Agent A: Task 2 (Rust event stream)
- Agent B: Task 8 (Rust vault tree tests)
- Agent C: Task 9 (Rust event log tests)
- Agent D: Task 10 (TS canvas event reducer) — depends on event-protocol.ts type re-export
- Agent E: Task 11 (TS presentation store)
- Agent F: Task 12 (TS user preferences)

Tasks D, E, F have no Rust dependencies and can run immediately.

---

## Phase 2: Integration (Wire Everything Together)

### Task 13: Tauri Command Layer

**Files:**
- Modify: `src-tauri/src/lib.rs`

Expose all Rust modules as Tauri commands. The frontend calls these via `@tauri-apps/api invoke()`. Define the IPC contract:
- `invoke('decompose_input', { input, emotionState, canvasContext })` → TaskManifest
- `invoke('dispatch_agent', { agentName, input, context })` → CanvasEvent[]
- `invoke('route_to_vault', { text, signals })` → Vault
- `invoke('append_event', { event })` → void
- `invoke('replay_session', { sessionId })` → CanvasEvent[]
- `invoke('search_vault', { vaultId, query })` → SearchResult[]

### Task 14: Orchestration Pipeline (TypeScript bridge)

**Files:**
- Create: `src/orchestrator/pipeline.ts`
- Modify: `src/components/Workspace.tsx`
- Modify: `src/components/Canvas/BrainDumpInput.tsx`

Wire: BrainDumpInput → invoke('decompose_input') → invoke('dispatch_agent') per task → events arrive via Tauri event listener → CanvasEventReducer → SpatialCanvas. Replace direct `callClaude` calls.

### Task 15: Integrate Physics Engine with Canvas

**Files:**
- Modify: `src/components/Canvas/SpatialCanvas.tsx`
- Create: `src/physics/canvas-physics-bridge.ts`

Replace manual node positioning with the force-directed engine. Canvas render loop reads positions from physics engine. Events mutate the physics graph. requestAnimationFrame loop with sleep-when-stable.

### Task 16: Chat Overlay Component

**Files:**
- Create: `src/components/Chat/ChatPanel.tsx`
- Create: `src/components/Chat/ChatMessage.tsx`
- Modify: `src/components/Workspace.tsx`

Adaptive chat panel rendering ChatMessage and FollowUpQuestion events. Positioning controlled by PresentationStore.

### Task 17: Enhanced Airlock and Onboarding

**Files:**
- Modify: `src/components/Airlock.tsx`
- Create: `src/components/Onboarding/PreferenceSurvey.tsx`
- Create: `src/components/Onboarding/NamePrompt.tsx`

First-launch: name → preference survey → API key → first brain dump. Returning user: context-aware re-entry.

### Task 18: Vault UI

**Files:**
- Create: `src/components/Vault/VaultSidebar.tsx`
- Create: `src/components/Vault/VaultBreadcrumb.tsx`

Breadcrumb showing current vault path, sidebar for vault tree navigation.

### Task 19: Database Schema Migration

**Files:**
- Create: `src-tauri/migrations/003_v2_schema.sql`
- Modify: `src-tauri/src/lib.rs`

Add tables: `vaults`, `agent_contexts`, `event_log`, `user_preferences`. Wire migration v3 into Tauri builder.

---

## Phase 3: Polish and Launch Prep

### Task 20: Agent System Prompts

Write and tune system prompts for all 5 core agents (chat, diagrammer, memory, emotion, layout). Each prompt defines the agent's personality, output schema, and constraints.

### Task 21: Default Agent Registry Manifest

Create the default registry manifest (JSON/TOML) with all Phase 1 agents. Include trigger keywords, model configs, and cost tiers. Loaded by Rust on startup.

### Task 22: Stripe Integration ($1/month)

Integrate Stripe Checkout for the velvet rope payment. 5-day free window logic.

### Task 23: End-to-End Testing

Full integration tests: user types → Tauri invoke decompose → agents respond → events stream to frontend → physics settle → memory persists → reload shows past thoughts.
