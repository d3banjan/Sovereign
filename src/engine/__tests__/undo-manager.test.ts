import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { UndoCommand } from '~/types';

// We need to reset module state between tests
let executeCommand: typeof import('~/engine/undo-manager').executeCommand;
let undo: typeof import('~/engine/undo-manager').undo;
let redo: typeof import('~/engine/undo-manager').redo;
let canUndo: typeof import('~/engine/undo-manager').canUndo;
let canRedo: typeof import('~/engine/undo-manager').canRedo;

function makeCommand(desc: string): UndoCommand {
  return {
    execute: vi.fn(),
    undo: vi.fn(),
    description: desc,
  };
}

describe('undo-manager', () => {
  beforeEach(async () => {
    // Re-import module to reset stacks
    vi.resetModules();
    const mod = await import('~/engine/undo-manager');
    executeCommand = mod.executeCommand;
    undo = mod.undo;
    redo = mod.redo;
    canUndo = mod.canUndo;
    canRedo = mod.canRedo;
  });

  it('starts with empty stacks', () => {
    expect(canUndo()).toBe(false);
    expect(canRedo()).toBe(false);
  });

  it('executeCommand calls execute and enables undo', () => {
    const cmd = makeCommand('test');
    executeCommand(cmd);
    expect(cmd.execute).toHaveBeenCalledOnce();
    expect(canUndo()).toBe(true);
    expect(canRedo()).toBe(false);
  });

  it('undo calls undo on the command and enables redo', () => {
    const cmd = makeCommand('test');
    executeCommand(cmd);
    const result = undo();
    expect(cmd.undo).toHaveBeenCalledOnce();
    expect(result).toBe('Undid: test');
    expect(canUndo()).toBe(false);
    expect(canRedo()).toBe(true);
  });

  it('redo calls execute again and enables undo', () => {
    const cmd = makeCommand('test');
    executeCommand(cmd);
    undo();
    const result = redo();
    expect(cmd.execute).toHaveBeenCalledTimes(2);
    expect(result).toBe('Redid: test');
    expect(canUndo()).toBe(true);
    expect(canRedo()).toBe(false);
  });

  it('undo returns null when nothing to undo', () => {
    expect(undo()).toBeNull();
  });

  it('redo returns null when nothing to redo', () => {
    expect(redo()).toBeNull();
  });

  it('executeCommand clears redo stack', () => {
    const cmd1 = makeCommand('cmd1');
    const cmd2 = makeCommand('cmd2');
    executeCommand(cmd1);
    undo();
    expect(canRedo()).toBe(true);
    executeCommand(cmd2);
    expect(canRedo()).toBe(false);
  });

  it('enforces max stack size of 50', () => {
    // Push 55 commands
    for (let i = 0; i < 55; i++) {
      executeCommand(makeCommand(`cmd-${i}`));
    }

    // Should only be able to undo 50 times
    let undoCount = 0;
    while (canUndo()) {
      undo();
      undoCount++;
    }
    expect(undoCount).toBe(50);
  });

  it('multiple undo/redo round-trips work correctly', () => {
    const cmd1 = makeCommand('cmd1');
    const cmd2 = makeCommand('cmd2');
    executeCommand(cmd1);
    executeCommand(cmd2);

    undo(); // undo cmd2
    undo(); // undo cmd1
    expect(canUndo()).toBe(false);
    expect(canRedo()).toBe(true);

    redo(); // redo cmd1
    redo(); // redo cmd2
    expect(canUndo()).toBe(true);
    expect(canRedo()).toBe(false);
  });
});
