import type { UndoCommand } from '../types';

const MAX_STACK = 50;
let undoStack: UndoCommand[] = [];
let redoStack: UndoCommand[] = [];
let onStatusMessage: ((msg: string) => void) | null = null;

export function setStatusHandler(handler: (msg: string) => void): void {
  onStatusMessage = handler;
}

export function executeCommand(cmd: UndoCommand): void {
  cmd.execute();
  undoStack.push(cmd);
  if (undoStack.length > MAX_STACK) undoStack.shift();
  redoStack = [];
}

export function undo(): string | null {
  const cmd = undoStack.pop();
  if (!cmd) return null;
  cmd.undo();
  redoStack.push(cmd);
  const msg = `Undid: ${cmd.description}`;
  onStatusMessage?.(msg);
  return msg;
}

export function redo(): string | null {
  const cmd = redoStack.pop();
  if (!cmd) return null;
  cmd.execute();
  undoStack.push(cmd);
  const msg = `Redid: ${cmd.description}`;
  onStatusMessage?.(msg);
  return msg;
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}
