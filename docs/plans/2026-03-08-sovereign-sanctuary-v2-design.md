# Sovereign Sanctuary v2 — Product Design

**Date:** 2026-03-08
**Status:** Approved
**Vision:** A multi-agent cognitive exoskeleton that journals with you, diagrams your thinking in real-time, retrieves your past thoughts, and adapts its entire presentation to your emotional state and preferences. Launches with a $1/month velvet rope, evolves into a data marketplace where users earn money from anonymized behavioral insights.

---

## Section 1: The Event Protocol

The foundation. Everything builds on a typed event stream between the backend agent layer and the frontend renderer.

### Core Idea

The backend emits typed `CanvasEvent`s over a Tauri event channel. The frontend is a pure reactive renderer — it never knows how many agents exist or which model produced what. It applies events to a shared canvas state.

### Event Categories

| Category | Examples | Timing |
|----------|----------|--------|
| **Immediate** | `AddNode`, `RemoveNode`, `AddEdge`, `UpdateTheme` | Applied on receipt |
| **Animated** | `SurfaceMemory(fade_in_ms)`, `MorphLayout(duration)`, `ConnectionStrengthened(from, to)` | Applied with choreographed transitions |
| **Superseding** | `ReplaceConnection(old_id, new_edge)`, `ReviseNode(id, new_content)` | Replaces a previous event's result |
| **Chat** | `ChatMessage(text, tone, anchor_node?)`, `FollowUpQuestion(text)` | May be anchored to a node or free-floating |
| **Meta** | `AgentThinking(agent_name)`, `AgentDone(agent_name)`, `Heartbeat` | Status/presence indicators |

### Protocol Properties

1. **Every event has a `source_agent` field** — the frontend can style or position things differently per agent (the "group of friends" feel).
2. **Events carry their own choreography** — `fade_in_ms`, `delay_after`, `appear_after_event_id`. Agents control their own timing.
3. **Superseding is explicit** — an agent can say "replace event X with this." Shallow memory connections upgrade to deeper ones over time.
4. **Events are ordered but not blocking** — multiplexed stream, applied in arrival order, multiple agents emit concurrently.
5. **The protocol is the API contract** — new agents only need to emit valid events. No frontend changes required.

**Transport:** Tauri `emit`/`listen` for desktop. SSE or WebSocket with the same event schema for browser fallback.

### Physics-Driven Layout

The canvas runs a continuous force-directed simulation on all visible nodes. Events tell the canvas *what* exists; the physics engine decides *where* it goes.

#### Force Model

| Force | Effect | Tuning |
|-------|--------|--------|
| **Repulsion** | All nodes repel each other (Coulomb-like) | Prevents overlap. Strength scales with node size. |
| **Attraction** | Connected nodes attract (spring force) | Spring constant proportional to `connection_strength` (0-1). Stronger = tighter. |
| **Damping** | Velocity drag on all nodes | Near critical damping (zeta ~ 0.8-1.0). Nodes settle fast without oscillating. |
| **Centering** | Weak pull toward viewport center | Prevents graph drift. |
| **User pinning** | Dragged nodes become fixed until released | User always overrides physics. |

#### Why Critical Damping

- Underdamped (zeta < 1) = nodes bounce and oscillate, eating GPU frames, feeling jittery
- Overdamped (zeta > 1) = nodes feel sluggish, like moving through mud
- Critical (zeta ~ 1) = nodes glide to new position in minimum time with no overshoot — *alive but calm*

#### Emotion Modulates Physics

| Emotion | Physics Adjustment |
|---------|-------------------|
| **Exhausted** | Higher damping (zeta ~ 1.2), slower settling. Gentle. |
| **Anxious** | Strict critical (zeta = 1.0), no overshoot. Predictable. |
| **Hyperfocused** | Slightly underdamped (zeta ~ 0.7), snappy. Nodes snap into place. |
| **Neutral** | Critical (zeta ~ 0.9), fluid and breathing. |

#### Simulation Lifecycle

Runs on `requestAnimationFrame` but **sleeps when stable** — once all node velocities drop below threshold (~0.1 px/frame), stop the loop. Wake on any event that mutates the graph. GPU usage near zero when the user is just reading.

---

## Section 2: The Agent Architecture

### The Judge

The only agent that sees raw user input. Produces a **task manifest** — a list of jobs dispatched to specialist agents.

```
User types: "I keep procrastinating on the migration project.
             I think I'm scared of breaking something."

Judge produces:
  -> Chat Agent: validate emotion, ask what specifically feels breakable
  -> Diagrammer: map "procrastination <- fear <- breaking something" as causal chain
  -> Memory Agent: search for past entries about migration, fear, procrastination
  -> Emotion Agent: classify from text + typing signals (likely: anxious)
  -> Layout Agent: user is journaling, use split view (chat + canvas)
```

**Judge triggers:**
- Submission (enter/send)
- Significant pauses (3-5s of no typing after substantial input)
- Explicit user actions (clicking "find threads", asking a question)

### Specialist Agents (Phase 1 — Launch Set)

| Agent | Model | Input | Output Events | Character |
|-------|-------|-------|---------------|-----------|
| **Chat** | Haiku | User text + emotion state + judge directive | `ChatMessage`, `FollowUpQuestion` | Warm, validating. One question at a time. Never lectures. |
| **Diagrammer** | Sonnet | User text + judge directive (diagram type) | `AddNode`, `AddEdge`, `MorphLayout` | Structured, precise. Chooses diagram type from content. |
| **Memory** | Haiku + embeddings | User text + vault context | `SurfaceMemory`, `ConnectionStrengthened`, `ReplaceConnection` | Quiet, arrives late. "Remember when you said..." |
| **Emotion** | Haiku | Text + typing signals (speed, backspace ratio, time of day) | `UpdateTheme`, physics parameter adjustments | Invisible. Never speaks. Only modulates the environment. |
| **Layout** | Haiku | Judge's intent assessment | `SetPresentation(split/canvas/chat-primary)` | Invisible. Decides the adaptive view mode. |

### Agent Module Structure

Each agent is a Rust module with:
- A system prompt (personality and output instructions)
- A model config (which model, temperature, max tokens)
- An output schema (typed events it can emit)
- A context window strategy (judge controls what each agent sees)

### Context Cost Control

The judge controls context to manage cost:
- Memory agent gets a summary + retrieved embeddings, not full conversation
- Diagrammer gets current text + structural directive, not chat history
- Only the chat agent gets conversational context (windowed)
- Agents don't talk to each other directly — cross-agent influence happens on the next judge cycle

### Lazy Agent Registry

The judge doesn't hold a fixed list of agents. It queries an **agent registry** — a catalog of available agents with metadata.

#### Registry Entry Format

```json
{
  "name": "diagrammer.causal",
  "description": "Builds causal chain diagrams (A causes B causes C)",
  "triggers": ["causation", "root-cause", "why", "because"],
  "model": "sonnet",
  "cost_tier": "medium"
}
```

#### Loading Behavior

1. **Judge reads registry metadata, not agent modules.** Matches task intent against triggers to select agents.
2. **Agents load on first dispatch.** Module (system prompt, model config, schema) loads when the judge first assigns a task.
3. **Warm agents stay loaded** with configurable TTL (e.g., 5 min idle before eviction).
4. **Core agents always warm:** Chat, Emotion, Memory. Specialists load on demand.
5. **Registry is extensible.** New agent = registry entry + module. No judge or frontend changes. Path to community-contributed agents and "thousands of modes."

#### Cost Routing

Judge uses `cost_tier` for tradeoffs. If monthly spend climbs, prefer `low`/`medium` agents over `high`, or surface a gentle notice: "I can dig deeper on this, but it'll use more of your API budget."

### Agent Context Persistence

Each agent gets a persistent context store in SQLite — survives eviction, restarts, and device migration.

#### What Gets Saved

| Data | Why |
|------|-----|
| **Last output summary** | Resume without replaying full history |
| **User preference signals** | "User expanded timeline diagram but collapsed causal chain" |
| **Tool state** | Cached tool results (web search, file read). No re-fetching. |
| **Accumulated knowledge** | Memory agent's cross-reference index, diagrammer's learned vocabulary, research agent's source credibility |

#### Lifecycle

1. On dispatch: judge loads agent module + injects last saved context from store.
2. Agent's system prompt includes `## Your previous context` section.
3. On eviction: agent writes compressed context snapshot back to store.
4. Snapshots are versioned — rollback if behavior drifts.
5. Context budget per agent (max tokens). When exceeded, agent self-summarizes via a lightweight LLM call.

---

## Section 3: Data & Memory Layer

Three tiers of memory.

### Tier 1: Hot Memory (In-Process)

What's happening right now. Lives in SolidJS stores and Rust state.

- Current canvas nodes and edges
- Active agent contexts (warm agents)
- Current emotion state and theme
- Typing signals buffer
- Undo/redo stack

Lost on crash. Tier 2 catches it.

### Tier 2: Warm Memory (SQLite)

Everything that persists across sessions. Source of truth.

| Table | Contents |
|-------|----------|
| `nodes` | Every thought node. Text, position, timestamps, vault_id. |
| `edges` | Connections. Source, target, strength, label, source_agent. |
| `brain_dumps` | Raw journal entries. Full text, timestamp, emotion at time of writing. |
| `agent_contexts` | Per-agent persistent state. |
| `embeddings` | Vector embeddings for every node and brain dump. |
| `vaults` | Nested namespaces (work, personal, user-defined). |
| `user_preferences` | Learned presentation preferences. |
| `event_log` | Append-only log of all CanvasEvents. Enables replay, undo, audit. |

### Tier 3: Deep Memory (Embeddings + Semantic Index)

The retrieval engine — the core "second brain" value.

#### Retrieval Flow

1. User submits text
2. Embedded locally (WASM transformer)
3. Vector similarity search returns top-K candidates
4. Filtered by vault (automatic, based on content classification)
5. Memory Agent ranks and narrates via LLM: "This connects to what you wrote on Feb 3..."
6. Results emit as `SurfaceMemory` events with relevance scores and fade-in timing

### Nested Vaults

Vaults are a tree, not a flat list.

```
sanctuary/
  work/
    migration-project/
      backend (django)/
      frontend/
    client-x/
      nextjs-app/
    sovereign/
  personal/
    journaling/
    health/
  learning/
    rust/
    physics/
```

#### Nesting Behavior

- Each vault has a `parent_id` (null for root). Adjacency list in SQLite.
- **Search cascades upward.** In `work/migration-project/backend`, search there first, then parent, then grandparent. Closer scopes rank higher.
- **Auto-routing resolves to deepest matching vault.** Django + migration → `work/migration-project/backend`. If ambiguous, routes to nearest confident parent.
- **New vaults create themselves.** New unmatched topic → judge creates child vault, tells user: "Started a new space: work/new-client." User can rename/reparent.
- **Cross-vault connections work.** Edges can link nodes across vaults. Memory Agent surfaces: "Your Rust learning notes had a pattern that applies to this Django migration."

### Event Log as Superpower

- **Full replay** — reconstruct any past session
- **Undo across sessions** — "what did my canvas look like last Thursday?"
- **Analytics for data marketplace** — anonymized event patterns (not content) are the product
- **Debugging** — replay event stream to diagnose issues

---

## Section 4: The Frontend

One job: reactively render the event stream. Never calls an LLM directly. Never decides layout. Applies events, draws.

### Three Rendering Layers

```
+-------------------------------------+
|  Layer 3: Chat Overlay              |  <- floating, adaptive position
|  (messages, follow-up questions)    |
+-----------+-------------------------+
|  Layer 2: Canvas                    |  <- nodes, edges, diagrams, memories
|  (force-directed physics sim)       |
+-----------+-------------------------+
|  Layer 1: Atmosphere                |  <- ambient glow, doodle trails,
|  (emotion-driven background)        |     theme gradients
+-------------------------------------+
```

### Layer 1: Atmosphere

- Emotion-driven background (exists today, extends)
- Ambient particle effects that breathe with physics damping
- Doodle trail fidget layer (already built)
- Grain/texture shifts per emotion (material drenching)
- Peripheral only. You feel it, don't look at it.

### Layer 2: Canvas

#### Node Types

| Node Type | Rendered As | Created By |
|-----------|-------------|------------|
| **Thought** | Text bubble | User brain dump |
| **Diagram node** | Shaped: rectangle (process), diamond (decision), oval (state) | Diagrammer agent |
| **Memory** | Ghost node — translucent, with timestamp | Memory agent |
| **Chat anchor** | Small dot tethering chat message to canvas | Chat agent |
| **Cluster** | Soft rounded rectangle grouping related nodes | Layout agent |

#### Edge Types

| Edge Type | Rendered As |
|-----------|-------------|
| **User-created** | Solid line |
| **Agent-inferred** | Dashed, fades in |
| **Causal** | Arrow (A -> B) |
| **Associative** | Dotted curve, no arrow |
| **Strengthening** | Thickness animates with connection_strength |
| **Cross-vault** | Subtle color shift indicating bridged contexts |

Diagrammer can emit `MorphLayout` to temporarily override physics with structured layout (flowchart grid, timeline axis). User can grab-and-drag to break out; physics resumes.

### Layer 3: Chat Overlay

Layout agent decides the presentation mode:

| Mode | When | Layout |
|------|------|--------|
| **Canvas-primary** | Exploring, reviewing past thoughts | Full canvas. Chat is a small floating bubble in corner. |
| **Split** | Journaling, active conversation | Chat left (40%), canvas right (60%). |
| **Chat-primary** | Deep Q&A, research | Chat fills screen. Canvas shrinks to minimap in corner. |
| **Immersive canvas** | Reviewing diagram, exploring memory map | Chat hidden. Canvas fills everything. Zen mode. |

Transitions are animated, duration modulated by emotion state. User never clicks a mode switcher — Layout agent handles it. User can always override (drag split handle, pin chat, force canvas-only). Overrides feed back into `user_preferences`.

### Input Adaptation

- Chat-primary: standard text input with send
- Canvas-primary: brain-dump input ("What are we untangling?")
- Split: input in chat panel, hotkey to switch to spatial node placement on canvas
- Voice input (future): transcribed, routed through judge pipeline

### Preference Survey (Onboarding)

First launch question:

> "How do you prefer to take in information?"
> - I think in pictures — show me diagrams
> - I think in words — keep it conversational
> - I think in structure — give me outlines and lists
> - Surprise me — adapt as you learn

Sets initial weights for Layout and Diagrammer agents. Refined over time by implicit signals (which diagrams get zoomed into, chat panel expand/collapse behavior, linger time on visual vs textual nodes).

---

## Section 5: Airlock & Onboarding

### First-Ever Launch

1. **Airlock fades in** — slow, breathing animation. No dashboard.
2. **"What name would you like me to call you?"** — not email signup. A name. This is a room.
3. **Preference survey** — 3-4 questions, one at a time. Each answer subtly shifts the theme in real-time.
4. **API key setup** — "To think alongside you, I need a connection to an AI service." Non-technical framing, link to get Claude API key.
5. **First brain dump** — "What's on your mind right now?" Full agent pipeline fires. Diagram builds. A memory is born. The wow moment.

### Returning User

- Last session < 30 min ago: skip airlock
- Hours ago: brief fade-in, canvas restores, "Welcome back. You were thinking about [last topic]."
- Days ago: longer airlock. Memory agent surfaces context: "It's been 4 days. Last time you were untangling the migration project."

### Velvet Rope ($1/month)

- First 5 days of each month: fully open
- Day 6: gentle prompt. "This space costs $1/month to keep the lights on. No tracking, no data harvesting."
- Native app + paid = verified human audience = moat for data marketplace

---

## Section 6: Data Marketplace & Monetization

Phase 2 — built after the sanctuary is sticky. Architecture supports it from day one.

### Data Products

| Product | Contents | Buyer |
|---------|----------|-------|
| **Attention patterns** | Engagement duration by topic, diagram exploration patterns | Advertisers |
| **Thinking patterns** | Aggregated topic associations and trend maps | Market researchers |
| **Survey responses** | Opt-in questionnaires via chat agent | Startups, product teams |
| **Sentiment correlation** | Anonymized emotion-topic correlations | Academic/UX researchers |

### User Experience

1. **Consent is granular, per vault.** Share `learning/` but never `personal/`.
2. **Data dividend is visible.** Persistent indicator: "You've earned $2.40 this month."
3. **Surveys appear as agent interactions.** Chat agent asks: "A startup is researching Django tools. Mind answering one question?" User can always decline.
4. **Sponsored bubble.** External content as a canvas node, styled to match emotion theme, positioned by physics based on semantic relevance. Earns its place by being relevant.

### Architecture Requirements (Build Now)

- **Event log** (Section 3) — raw material for aggregation
- **Consent flags on vaults** — `sharing_consent` column, default off
- **Anonymization pipeline** — strips identity, vault names, raw text before export. Only derived patterns leave the device.
- **Local-first computation** — aggregates computed on-device, only anonymized results uploaded

### Pricing Power

Small audience, extraordinary quality: 100% verified humans, deeply engaged, high-intent, calm state. Every data point is a real person with a real thought process. Opposite of bot-infested web analytics. Premium pricing justified by signal-to-noise ratio.

---

## Implementation Phases

### Phase 1: Agent Swarm + Journaling Wow

- Event protocol and typed event schema
- Rust orchestrator with judge + 5 core agents
- Force-directed physics engine with critical damping
- Chat overlay with adaptive split/canvas/chat modes
- Memory retrieval across sessions (embeddings + semantic search)
- Nested vault system with auto-routing
- Preference survey and learning loop
- Enhanced airlock for returning users

### Phase 2: Data Marketplace

- Consent management UI (per-vault)
- On-device anonymization pipeline
- Data dividend tracking
- Survey integration via chat agent
- Sponsored bubble node type
- Stripe integration for $1/month velvet rope

### Phase 3: Ecosystem

- Pluggable agent marketplace
- Community-contributed agents
- Voice input
- Mobile (iOS/Android via Tauri mobile or React Native)
- Cross-device sync (encrypted, local-first replication)
