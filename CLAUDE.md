# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Sovereign Sanctuary is a neurodivergent-focused "cognitive exoskeleton" — a Tauri v2 desktop app where users brain-dump thoughts onto a spatial canvas. The app detects emotional state from typing patterns/text and adapts its entire visual theme in real-time. Claude API integration synthesizes connections between scattered thoughts.

## Tech Stack

- **Frontend:** SolidJS with TypeScript, Vite (port 1420)
- **Backend:** Tauri v2 (Rust), SQLite via `tauri-plugin-sql`, key-value store via `tauri-plugin-store`
- **Package manager:** pnpm
- **Fonts:** Playfair Display, Inter, JetBrains Mono (loaded from Google Fonts)

## Commands

```bash
pnpm install          # Install dependencies
pnpm tauri dev        # Full Tauri dev mode (Rust backend + frontend)
pnpm tauri build      # Build distributable desktop app
pnpm test:run         # Run frontend tests (vitest)
cd src-tauri && cargo test  # Run Rust tests
```

**No browser-only mode.** This is a native desktop app — always use `pnpm tauri dev`. The frontend assumes Tauri APIs are available.

## Architecture

### Data Flow

1. User types into `BrainDumpInput` → text is parsed into `SpatialNode`s by `engine/text-parser.ts`
2. `engine/typing-tracker.ts` monitors keystroke timing + backspace ratio
3. `engine/emotion-classifier.ts` calls Claude Haiku with the text + typing signals to classify into one of four `EmotionState`s: `neutral | exhausted | anxious | hyperfocused`. An active API key is required — the app does not work without an LLM connection.
4. `stores/emotion-store.ts` debounces emotion changes (5s) and triggers `design/theme-engine.ts` to update CSS custom properties from `design/emotion-matrix.json`
5. Nodes are rendered on `SpatialCanvas` with drag/pan/zoom; state lives in `stores/canvas-store.ts`
6. "Find threads" calls Claude API (`services/synthesis.ts`) to discover thematic connections between nodes

### Storage

SQLite via `tauri-plugin-sql`. Repositories in `db/repositories.ts` handle persistence; `db/auto-save.ts` handles periodic saves.

### Entry Flow

`App.tsx` → `Airlock` (transition screen, skipped if user was active <30 min ago) → `Workspace` (main canvas + controls)

### Rust Backend

`src-tauri/src/lib.rs` sets up Tauri plugins (SQL with migrations, Store) and registers custom commands. The v2 agent orchestration layer lives entirely in Rust:
- `src-tauri/src/orchestrator/` — event protocol, event stream, judge
- `src-tauri/src/agents/` — registry, context store, runner
- `src-tauri/src/vaults/` — nested vault tree
- `src-tauri/src/db/` — event log persistence

These are exposed to the frontend via `#[tauri::command]` and called with `invoke()`.

### API Key Storage

Claude API key stored via `@tauri-apps/plugin-store`. Managed by `services/api-key-store.ts`.

## Key Conventions

- Path alias: `~/*` maps to `./src/*` (configured in tsconfig)
- State management uses SolidJS `createStore`/`createSignal` (not a framework like Redux)
- Colors in emotion-matrix.json use HSB (not HSL); the theme engine converts to HSL for CSS
- All IDs use `crypto.randomUUID()`
- Undo/redo via command pattern in `engine/undo-manager.ts`
- The `DoodleTrail` component provides a background drawing layer for fidgeting/stimming
- **Failures must always raise** — never silently swallow errors. Surface all failures to the user via `showStatus()`, `console.error()`, or re-throwing. No silent catch blocks.
